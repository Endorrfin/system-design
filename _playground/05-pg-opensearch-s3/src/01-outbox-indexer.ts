// SCENARIO 01 — the transactional OUTBOX closes the dual-write gap; the indexer is idempotent (guide M12 §1).
//
// The trap: write the message to Postgres, THEN call OpenSearch. If the process dies between the two,
// the search index silently drifts from the truth forever. The fix: in ONE Postgres transaction write
// the message AND an `outbox` row describing it. A separate indexer polls unpublished outbox rows and
// mirrors them into OpenSearch, using message id as the document `_id` — so re-delivering the same row
// (at-least-once) overwrites in place instead of duplicating. Truth and projection can never diverge.
//
// Run: npm run s01     (needs: npm run up && npm run setup)

import {
  INDEX_ALIAS,
  LIVE_DEMO_BUYER,
  type MessageDoc,
  bulkIndex,
  countDocs,
  docFromRow,
  log,
  main,
  os,
  pool,
  range,
} from './clients';

const BATCH = 24; // new messages to write in one transaction
const POLL = 8; // indexer page size — proves the loop drains in several small, ordered pages
const BASE_TS = Date.UTC(2026, 6, 16, 12, 0, 0); // fixed → deterministic doc timestamps across re-runs
const BATCH_BODIES = ['refund requested, order #', 'where is my delivery for #', 'повернення коштів за #', 'thanks, resolved #'];

/** Unpublished outbox rows for the live-demo dialog = the visible "index lag". */
async function lag(dialogId: string): Promise<number> {
  const r = await pool.query<{ n: string }>(
    `SELECT count(*)::int AS n FROM outbox WHERE published_at IS NULL AND aggregate_id = $1`,
    [dialogId],
  );
  return Number(r.rows[0].n);
}

/** One indexer step: poll a page of unpublished rows, bulk-index them, mark them published. */
async function indexOnce(limit: number): Promise<number> {
  const { rows } = await pool.query<{ id: string; payload: MessageDoc }>(
    `SELECT id, payload FROM outbox WHERE published_at IS NULL ORDER BY id LIMIT $1`, // ORDER BY id = FIFO
    [limit],
  );
  if (rows.length === 0) return 0;
  const { errors } = await bulkIndex(INDEX_ALIAS, rows.map((r) => r.payload)); // _id = message id ⇒ upsert
  if (errors > 0) throw new Error(`indexer: ${errors} bulk item(s) failed`);
  await pool.query(`UPDATE outbox SET published_at = now() WHERE id = ANY($1::bigint[])`, [rows.map((r) => r.id)]);
  return rows.length;
}

main(async () => {
  const dg = await pool.query<{ id: string }>('SELECT id FROM dialogs WHERE buyer_id = $1 ORDER BY id LIMIT 1', [LIVE_DEMO_BUYER]);
  if (dg.rowCount === 0) throw new Error('live-demo dialog missing — run `npm run setup` first');
  const dialogId = dg.rows[0].id;

  // Re-runnable: wipe the previous batch from BOTH stores (Postgres rows + their OpenSearch docs).
  await pool.query('DELETE FROM outbox WHERE aggregate_id = $1', [dialogId]);
  await pool.query('DELETE FROM messages WHERE dialog_id = $1', [dialogId]);
  try {
    await os.deleteByQuery({ index: INDEX_ALIAS, refresh: true, body: { query: { term: { dialog_id: dialogId } } } });
  } catch {
    /* alias/index absent — fine, nothing to clear */
  }

  log(`writing ${BATCH} messages + ${BATCH} matching outbox rows in ONE transaction (dual-write closed) …`);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const i of range(BATCH)) {
      const sender = i % 2 === 0 ? 'buyer' : 'operator';
      const body = `${BATCH_BODIES[i % BATCH_BODIES.length]}${1000 + i}`;
      const tags = ['live'];
      const qc = (i * 13) % 101;
      const createdAt = new Date(BASE_TS + i * 1000).toISOString();
      const mr = await client.query<{ id: string }>(
        `INSERT INTO messages (dialog_id, tenant_id, buyer_id, sender, body, tags, qc_score, created_at)
         VALUES ($1, 'acme', $2, $3, $4, $5, $6, $7) RETURNING id`,
        [dialogId, LIVE_DEMO_BUYER, sender, body, tags, qc, createdAt],
      );
      // Build the search document and stash it in the outbox payload — self-contained, no re-read needed.
      const doc = docFromRow({
        id: mr.rows[0].id,
        dialog_id: dialogId,
        tenant_id: 'acme',
        buyer_id: LIVE_DEMO_BUYER,
        channel: 'telegram',
        operator_id: '10',
        sender,
        body,
        tags,
        qc_score: qc,
        created_at: new Date(createdAt),
      });
      await client.query(`INSERT INTO outbox (aggregate_id, event_type, payload) VALUES ($1, 'MessageCreated', $2)`, [
        dialogId,
        JSON.stringify(doc),
      ]);
    }
    await client.query('COMMIT'); // ← both the messages AND the outbox rows commit together, or neither does
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }

  log(`index lag right after commit: ${await lag(dialogId)} unpublished rows. Draining in pages of ${POLL} …`);
  let drained = 0;
  for (let n = await indexOnce(POLL); n > 0; n = await indexOnce(POLL)) {
    drained += n;
    log(`  indexed ${n} (running total ${drained}); lag now ${await lag(dialogId)}`);
  }
  const afterFirst = await countDocs(INDEX_ALIAS, { term: { dialog_id: dialogId } });

  log('simulating an at-least-once REDELIVERY: reset the batch to unpublished, run the indexer again …');
  await pool.query('UPDATE outbox SET published_at = NULL WHERE aggregate_id = $1', [dialogId]);
  let redelivered = 0;
  for (let n = await indexOnce(POLL); n > 0; n = await indexOnce(POLL)) redelivered += n;
  const afterSecond = await countDocs(INDEX_ALIAS, { term: { dialog_id: dialogId } });

  console.log(`
Feel:
  · the message and its outbox row committed in ONE transaction — there is no window where Postgres has
    the message but the outbox doesn't. That is the dual-write gap, closed by making the "please index
    me" note part of the same ACID write.
  · the indexer drained ${drained} rows to lag 0, then RE-indexed all ${redelivered} again on redelivery —
    yet the document count held at ${afterFirst} → ${afterSecond}. Using message id as _id makes indexing
    an idempotent upsert, so at-least-once delivery is safe: replays overwrite, they never duplicate.
  · the projection now trails the truth by exactly the outbox lag — a number you can put on a dashboard
    and alert on. Re-run this scenario: it wipes its batch first, so the counts stay ${afterFirst}, every time.`);
});
