// SETUP — the whole shape of Task 4 in one file: source of truth + two projections (guide M11 §1).
//
// Postgres is the SOURCE OF TRUTH (dialogs · messages · outbox · gdpr_erasures). OpenSearch starts as
// an EMPTY index behind the `messages` alias — the projection has to be BUILT (s01) and can be
// REBUILT (s02). S3/MinIO holds attachments. This file is deterministic (seed by index, no randomness)
// and idempotent (re-runnable): it drops + recreates everything.
//
// Run: npm run setup     (needs: npm run up)

import { CreateBucketCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import {
  BUCKET,
  GDPR_BUYER,
  INDEX_ALIAS,
  LIVE_DEMO_BUYER,
  createMessagesIndex,
  log,
  main,
  os,
  pool,
  s3,
} from './clients';

// ── deterministic seed knobs ─────────────────────────────────────────────────────────────────────
// acme is the 40% "whale" tenant (8 of 20 dialogs → 80 of 200 messages). Same body pool for everyone,
// so both English "refund" and Ukrainian "повернення коштів" land in EVERY tenant (s03 needs that).
const TENANTS: Array<{ name: string; dialogs: number; buyerBase: number }> = [
  { name: 'acme', dialogs: 8, buyerBase: 1000 }, // ← the whale: 40% of traffic, a hot-shard concern
  { name: 'globex', dialogs: 7, buyerBase: 2000 },
  { name: 'initech', dialogs: 5, buyerBase: 3000 },
];
const CHANNELS = ['web', 'telegram', 'viber', 'email'];
const OPERATORS = [10, 11, 12, 13];
const MSGS_PER_DIALOG = 10;
const BODIES = [
  'hi, I need help with my order status',
  'refund requested for the damaged item', // ← EN full-text target
  'дякую, все вирішено',
  'повернення коштів за скасоване замовлення', // ← UA full-text target
  'can you confirm delivery for tomorrow?',
  'the coupon code did not apply at checkout',
];

// Two years of history end on a FIXED date so every run seeds byte-identical timestamps.
const SEED_END = Date.UTC(2026, 5, 30); // 2026-06-30
const TWO_YEARS_MS = 730 * 24 * 60 * 60 * 1000;

type SeedMessage = {
  dialogId: string;
  tenant: string;
  buyerId: number;
  sender: string;
  body: string;
  tags: string[];
  qcScore: number;
  createdAt: string;
};

main(async () => {
  log('creating schema (dialogs · messages · outbox · gdpr_erasures) …');
  await pool.query(`
    DROP TABLE IF EXISTS outbox, messages, dialogs, gdpr_erasures CASCADE;

    -- A conversation between one buyer and one operator, on one channel, inside one tenant.
    CREATE TABLE dialogs (
      id          bigserial   PRIMARY KEY,
      tenant_id   text        NOT NULL,
      channel     text        NOT NULL,
      buyer_id    bigint      NOT NULL,
      operator_id bigint      NOT NULL,
      created_at  timestamptz NOT NULL DEFAULT now()
    );

    -- THE source of truth. tenant_id is denormalized onto every message so the search projection
    -- carries the tenant boundary without a join. body is the full-text column.
    CREATE TABLE messages (
      id         bigserial   PRIMARY KEY,
      dialog_id  bigint      NOT NULL REFERENCES dialogs(id) ON DELETE CASCADE,
      tenant_id  text        NOT NULL,
      buyer_id   bigint      NOT NULL,
      sender     text        NOT NULL,            -- 'buyer' | 'operator'
      body       text        NOT NULL,
      tags       text[]      NOT NULL DEFAULT '{}',
      qc_score   int         NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX messages_tenant_created ON messages (tenant_id, created_at);
    CREATE INDEX messages_buyer          ON messages (buyer_id);

    -- The transactional OUTBOX: rows written IN THE SAME TX as the messages they describe (s01).
    -- The indexer polls published_at IS NULL; a partial index keeps that poll cheap as the table grows.
    CREATE TABLE outbox (
      id           bigserial   PRIMARY KEY,
      aggregate_id bigint      NOT NULL,           -- the dialog id this event belongs to
      event_type   text        NOT NULL,           -- 'MessageCreated'
      payload      jsonb       NOT NULL,           -- the full message document to index (self-contained)
      created_at   timestamptz NOT NULL DEFAULT now(),
      published_at timestamptz                     -- NULL = not yet mirrored into OpenSearch
    );
    CREATE INDEX outbox_unpublished ON outbox (id) WHERE published_at IS NULL;

    -- The GDPR erasure ledger: one row per "erase this buyer everywhere" request (s04). The SLA is ≤30d.
    CREATE TABLE gdpr_erasures (
      buyer_id     bigint      NOT NULL,
      requested_at timestamptz NOT NULL DEFAULT now(),
      done_at      timestamptz                     -- NULL until every store has been visited
    );
  `);

  log('seeding 20 dialogs + ~200 messages (deterministic; acme = 40% whale) …');
  const messages: SeedMessage[] = [];
  let gi = 0; // global message index → drives body/tags/qc/time deterministically
  const total = TENANTS.reduce((n, t) => n + t.dialogs, 0) * MSGS_PER_DIALOG;
  const step = TWO_YEARS_MS / total;

  for (let ti = 0; ti < TENANTS.length; ti++) {
    const t = TENANTS[ti];
    for (let d = 0; d < t.dialogs; d++) {
      const buyerId = t.buyerBase + d;
      const channel = CHANNELS[(ti + d) % CHANNELS.length];
      const operator = OPERATORS[d % OPERATORS.length];
      const dr = await pool.query<{ id: string }>(
        `INSERT INTO dialogs (tenant_id, channel, buyer_id, operator_id) VALUES ($1, $2, $3, $4) RETURNING id`,
        [t.name, channel, buyerId, operator],
      );
      const dialogId = dr.rows[0].id;
      for (let k = 0; k < MSGS_PER_DIALOG; k++) {
        messages.push({
          dialogId,
          tenant: t.name,
          buyerId,
          sender: k % 2 === 0 ? 'buyer' : 'operator',
          body: BODIES[gi % BODIES.length],
          tags: [gi % 3 === 0 ? 'refund' : gi % 3 === 1 ? 'delivery' : 'general'],
          qcScore: (gi * 7) % 101,
          createdAt: new Date(SEED_END - TWO_YEARS_MS + gi * step).toISOString(),
        });
        gi++;
      }
    }
  }

  // A dedicated dialog for the live outbox demo (s01 writes its batch here; no seed messages).
  await pool.query(`INSERT INTO dialogs (tenant_id, channel, buyer_id, operator_id) VALUES ('acme', 'telegram', $1, 10)`, [
    LIVE_DEMO_BUYER,
  ]);

  // One batched INSERT for all messages (8 params/row; well under Postgres' parameter cap).
  const tuples: string[] = [];
  const params: unknown[] = [];
  messages.forEach((m, i) => {
    const b = i * 8;
    tuples.push(`($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}, $${b + 7}, $${b + 8})`);
    params.push(m.dialogId, m.tenant, m.buyerId, m.sender, m.body, m.tags, m.qcScore, m.createdAt);
  });
  await pool.query(
    `INSERT INTO messages (dialog_id, tenant_id, buyer_id, sender, body, tags, qc_score, created_at) VALUES ${tuples.join(', ')}`,
    params,
  );
  const pgCount = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM messages');

  log('creating OpenSearch index messages_v1 + alias messages → messages_v1 (starts EMPTY) …');
  for (const idx of ['messages_v1', 'messages_v2']) {
    const ex = await os.indices.exists({ index: idx });
    if (ex.body) await os.indices.delete({ index: idx });
  }
  await createMessagesIndex('messages_v1');
  await os.indices.putAlias({ index: 'messages_v1', name: INDEX_ALIAS }); // the app only ever queries the alias

  log(`creating S3 bucket "${BUCKET}" + seeding a few attachment objects …`);
  try {
    await s3.send(new CreateBucketCommand({ Bucket: BUCKET }));
  } catch (e) {
    const name = (e as { name?: string }).name;
    if (name !== 'BucketAlreadyOwnedByYou' && name !== 'BucketAlreadyExists') throw e; // ignore "already mine"
  }
  // Keys are buyer-first (att/<buyer_id>/…) so a GDPR erase is a clean prefix delete (s04).
  const attachments = [
    { key: `att/${GDPR_BUYER}/invoice-0.txt`, body: `invoice attachment for buyer ${GDPR_BUYER}` },
    { key: `att/${GDPR_BUYER}/export-1.txt`, body: `chat export for buyer ${GDPR_BUYER}` },
    { key: `att/1000/invoice-0.txt`, body: 'invoice for buyer 1000 — a DIFFERENT buyer, must survive s04' },
  ];
  for (const a of attachments) {
    await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: a.key, Body: a.body, ContentType: 'text/plain' }));
  }

  console.log(`
Feel:
  · three stores now exist, but they are NOT peers: Postgres holds ${pgCount.rows[0].n} messages (the
    truth); OpenSearch has the index + alias but ZERO documents (a projection is built, not born); S3
    holds ${attachments.length} attachment objects.
  · the alias "messages" → messages_v1 is the only name the app will ever query — the concrete index
    behind it is swappable (s02). That indirection is what makes a zero-downtime rebuild possible.
  · nothing has synced yet. Run s01 to watch the outbox → indexer relay fill the projection.

Next: npm run s01 (outbox → indexer) · s02 (rebuild) · s03 (tenant isolation) · s04 (GDPR delete).`);
});
