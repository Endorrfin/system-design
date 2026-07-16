// Shared clients + helpers for the pg · opensearch · s3 dialog-history stand.
//
// Client choice (verified 2026-07-16): node-postgres (`pg`) is the standard pure-JS Postgres driver;
// `@opensearch-project/opensearch` is the official OpenSearch client; `@aws-sdk/client-s3` speaks the
// S3 API (pointed at MinIO locally). No ORM, no NestJS on purpose — the whole stand exists to SEE the
// RAW SQL, the RAW OpenSearch bulk/query, and the RAW S3 calls that a framework would hide.
//
// The mental model this file encodes: Postgres is the SOURCE OF TRUTH; OpenSearch is a REBUILDABLE
// PROJECTION (an index behind an alias); S3/MinIO holds attachments. Truth is durable; projections
// are disposable — a fact every scenario leans on.

import pg from 'pg';
import { Client } from '@opensearch-project/opensearch';
import type { API } from '@opensearch-project/opensearch';
import { S3Client } from '@aws-sdk/client-s3';

export const PG_URL = process.env.PG_URL ?? 'postgres://history:history@localhost:5432/history';
export const OS_URL = process.env.OS_URL ?? 'http://localhost:9200';
export const S3_URL = process.env.S3_URL ?? 'http://localhost:9000';

/** One pool for the whole stand. The indexer + demos check out their own connections → real work. */
export const pool = new pg.Pool({ connectionString: PG_URL, max: 10 });

/** Plain HTTP (security plugin disabled in the compose file — demo only, never production). */
export const os = new Client({ node: OS_URL });

/** MinIO speaks S3. forcePathStyle is mandatory for MinIO (no virtual-host buckets locally). */
export const s3 = new S3Client({
  endpoint: S3_URL,
  region: 'us-east-1',
  forcePathStyle: true,
  credentials: { accessKeyId: 'minioadmin', secretAccessKey: 'minioadmin' },
});

/** The S3 bucket for dialog attachments + async exports. */
export const BUCKET = 'dialog-attachments';
/** The search alias the app ALWAYS queries. It points at one concrete index (messages_v1 / messages_v2). */
export const INDEX_ALIAS = 'messages';

// Two seeded buyer ids the scenarios coordinate on (both created by 00-setup):
/** A `globex` buyer we erase across Postgres + OpenSearch + S3 in 04-gdpr-delete. */
export const GDPR_BUYER = '2001';
/** The `acme` dialog that 01-outbox-indexer writes its live batch into (kept separate so s01 re-runs cleanly). */
export const LIVE_DEMO_BUYER = '1999';

// ── tiny generic helpers (mirrors the sibling stands) ────────────────────────────────────────────
export const now = (): string => new Date().toISOString().slice(11, 23);
export const log = (msg: string): void => console.log(`[${now()}] ${msg}`);
export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

// ── domain shapes ────────────────────────────────────────────────────────────────────────────────
// A `type` (not an `interface`) on purpose: a type alias gets an implicit index signature, so a
// MessageDoc is assignable to Record<string, unknown> — which lets us push it straight into an
// os.bulk body (an array of raw NDJSON lines) with no `any`.
export type MessageDoc = {
  message_id: string;
  dialog_id: string;
  tenant_id: string;
  buyer_id: string;
  channel: string;
  operator_id: string;
  sender: string;
  body: string;
  tags: string[];
  qc_score: number;
  created_at: string;
};

/** A row as it comes back from `SELECT … FROM messages` (bigint/timestamptz arrive as strings/Date). */
export type MessageRow = {
  id: string;
  dialog_id: string;
  tenant_id: string;
  buyer_id: string;
  channel: string;
  operator_id: string;
  sender: string;
  body: string;
  tags: string[];
  qc_score: number;
  created_at: Date;
};

/** Map a Postgres message row → the OpenSearch document. `_id` = message id makes indexing idempotent. */
export const docFromRow = (r: MessageRow): MessageDoc => ({
  message_id: String(r.id),
  dialog_id: String(r.dialog_id),
  tenant_id: r.tenant_id,
  buyer_id: String(r.buyer_id),
  channel: r.channel,
  operator_id: String(r.operator_id),
  sender: r.sender,
  body: r.body,
  tags: r.tags ?? [],
  qc_score: r.qc_score,
  created_at: r.created_at instanceof Date ? r.created_at.toISOString() : String(r.created_at),
});

// ── OpenSearch domain helpers ──────────────────────────────────────────────────────────────────
// The generated client response types are intentionally loose (aggregations are a very wide union,
// `_source` is untyped). Where we CONSUME a response we cast `res.body` to a shape WE own, via
// `as unknown as`. Where we SEND a request we build the DSL inline so it type-checks natively.

/** Minimal, locally-owned view of the search hits + facets this stand reads. */
export type SearchOutcome = {
  total: number;
  docs: MessageDoc[];
  ids: string[];
  facets: Record<string, Array<{ key: string; doc_count: number }>>;
};
type RawSearchBody = {
  hits: { total: { value: number } | number; hits: Array<{ _id: string; _source: MessageDoc }> };
  aggregations?: Record<string, { buckets: Array<{ key: string; doc_count: number }> }>;
};

/**
 * The index mapping for Task 4's messages. `tenant_id`/`channel`/`operator_id`/`tags`/`sender` are
 * keyword (exact-match + terms facets); `qc_score` integer; `created_at` date; `body` full-text.
 * NOTE: body uses the `standard` analyzer for the demo — production would add per-language analyzers
 * (a Ukrainian + an English sub-field) so stemming works for both "refund" and "повернення коштів".
 * Defined once here so 00-setup and 02-rebuild create BYTE-IDENTICAL indexes (that is the point of a
 * rebuildable projection: the recipe is code, the data is re-derivable from Postgres).
 */
export async function createMessagesIndex(index: string): Promise<void> {
  await os.indices.create({
    index,
    body: {
      settings: { number_of_shards: 1, number_of_replicas: 0 }, // single-node dev; RF=0 avoids a yellow cluster
      mappings: {
        properties: {
          message_id: { type: 'keyword' },
          dialog_id: { type: 'keyword' },
          tenant_id: { type: 'keyword' }, // ← the tenant boundary lives here (a server-injected filter)
          buyer_id: { type: 'keyword' }, // ← GDPR-delete pivots on this
          channel: { type: 'keyword' },
          operator_id: { type: 'keyword' },
          sender: { type: 'keyword' },
          tags: { type: 'keyword' },
          qc_score: { type: 'integer' },
          created_at: { type: 'date' },
          body: { type: 'text', analyzer: 'standard' }, // full-text; see the note above re: languages
        },
      },
    },
  });
}

/** Which concrete index does the alias point at right now? null if the alias (or its index) is gone. */
export async function resolveAliasIndex(alias: string): Promise<string | null> {
  try {
    const res = await os.indices.getAlias({ name: alias });
    const names = Object.keys(res.body);
    return names.length > 0 ? names[0] : null;
  } catch {
    return null; // alias absent (e.g. its backing index was just deleted)
  }
}

/**
 * Bulk-index docs with `_id` = message id → an idempotent UPSERT. Re-indexing the same messages
 * overwrites in place (doc count never grows) — the backbone of at-least-once delivery and of a
 * disposable, re-buildable projection. Returns the number of items the cluster reported as errored.
 */
export async function bulkIndex(index: string, docs: MessageDoc[]): Promise<{ indexed: number; errors: number }> {
  if (docs.length === 0) return { indexed: 0, errors: 0 };
  const body: Array<Record<string, unknown>> = [];
  for (const doc of docs) {
    body.push({ index: { _index: index, _id: doc.message_id } }); // action line: _id = message id ⇒ upsert
    body.push(doc); // source line
  }
  const res = await os.bulk({ refresh: true, body });
  const items = res.body.items as unknown as Array<Record<string, { error?: unknown }>>;
  const errors = res.body.errors ? items.filter((it) => Object.values(it)[0]?.error).length : 0;
  return { indexed: docs.length - errors, errors };
}

/** Raw search → a clean, locally-typed outcome (total + docs + ids + terms-agg facets). */
export async function search(body: NonNullable<API.Search_Request['body']>, index: string = INDEX_ALIAS): Promise<SearchOutcome> {
  const res = await os.search({ index, body });
  const parsed = res.body as unknown as RawSearchBody;
  const total = typeof parsed.hits.total === 'number' ? parsed.hits.total : parsed.hits.total.value;
  const facets: SearchOutcome['facets'] = {};
  for (const [name, agg] of Object.entries(parsed.aggregations ?? {})) facets[name] = agg.buckets;
  return { total, docs: parsed.hits.hits.map((h) => h._source), ids: parsed.hits.hits.map((h) => h._id), facets };
}

/** Count docs (optionally matching a query) in an index/alias. */
export async function countDocs(index: string = INDEX_ALIAS, query?: NonNullable<API.Count_Request['body']>['query']): Promise<number> {
  try {
    const res = await os.count({ index, body: query ? { query } : undefined });
    return res.body.count;
  } catch {
    return -1; // index/alias missing → signal "search is down", distinct from a real zero
  }
}

// ── lifecycle ────────────────────────────────────────────────────────────────────────────────────
async function closeAll(): Promise<void> {
  await pool.end();
  await os.close();
  s3.destroy();
}

/** Wrap a scenario body so every script tears down its clients and surfaces errors identically. */
export function main(body: () => Promise<void>): void {
  body()
    .then(closeAll)
    .catch(async (err) => {
      console.error(err);
      await closeAll().catch(() => {});
      process.exit(1);
    });
}
