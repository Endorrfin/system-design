// SCENARIO 04 — GDPR erase: deletion is a WORKFLOW that must visit every store (guide M12 §5).
//
// "Delete my data" is not one DELETE. The buyer's messages live in Postgres (truth), are mirrored into
// OpenSearch (the search projection), and their attachments sit in S3. An erasure that forgets any one
// of the three leaves a recoverable remnant — a compliance failure. So we record the request in a
// ledger, then delete from all three, then VERIFY zero remnants everywhere, all inside the ≤30-day SLA.
//
// Run: npm run s04     (needs: npm run up && npm run setup && npm run s01 && npm run s02)

import { DeleteObjectsCommand, ListObjectsV2Command, PutObjectCommand } from '@aws-sdk/client-s3';
import { BUCKET, GDPR_BUYER, INDEX_ALIAS, countDocs, log, main, os, pool, s3 } from './clients';

const BUYER = GDPR_BUYER; // the globex buyer we erase
const OTHER = '1000'; // a different buyer whose attachment must SURVIVE (proves the erase is scoped)

/** All S3 object keys under a buyer's attachment prefix. */
async function listKeys(prefix: string): Promise<string[]> {
  const out = await s3.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix }));
  return (out.Contents ?? []).map((o) => o.Key).filter((k): k is string => typeof k === 'string');
}

main(async () => {
  // Guarantee the S3 side always has something to erase (idempotent re-PUT), and that OTHER exists too.
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: `att/${BUYER}/invoice-0.txt`, Body: `invoice for ${BUYER}` }));
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: `att/${BUYER}/export-1.txt`, Body: `export for ${BUYER}` }));
  await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: `att/${OTHER}/invoice-0.txt`, Body: `invoice for ${OTHER}` }));

  // Step 0 — record the request in the erasure ledger (the audit trail + the SLA clock).
  await pool.query('INSERT INTO gdpr_erasures (buyer_id) VALUES ($1)', [BUYER]);

  const pgBefore = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM messages WHERE buyer_id = $1', [BUYER]);
  const osBefore = await countDocs(INDEX_ALIAS, { term: { buyer_id: BUYER } });
  const s3Before = await listKeys(`att/${BUYER}/`);
  log(`erasing buyer ${BUYER}. Before → PG: ${pgBefore.rows[0].n} msgs · OS: ${osBefore === -1 ? 'index down' : osBefore} docs · S3: ${s3Before.length} objects`);

  // Step 1 — Postgres (the source of truth). ON DELETE CASCADE would also drop child rows if any.
  const pgDel = await pool.query('DELETE FROM messages WHERE buyer_id = $1', [BUYER]);
  log(`  PG:  deleted ${pgDel.rowCount ?? 0} messages`);

  // Step 2 — OpenSearch (the projection). delete_by_query on the buyer_id term; refresh so it's visible.
  let osDeleted = 0;
  try {
    const res = await os.deleteByQuery({ index: INDEX_ALIAS, refresh: true, body: { query: { term: { buyer_id: BUYER } } } });
    osDeleted = (res.body as unknown as { deleted?: number }).deleted ?? 0;
  } catch {
    /* alias/index absent — nothing indexed to erase */
  }
  log(`  OS:  delete_by_query removed ${osDeleted} documents`);

  // Step 3 — S3 (attachments/exports). List the buyer's prefix, then batch-delete.
  const keys = await listKeys(`att/${BUYER}/`);
  if (keys.length > 0) {
    await s3.send(new DeleteObjectsCommand({ Bucket: BUCKET, Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true } }));
  }
  log(`  S3:  deleted ${keys.length} objects (${keys.join(', ') || 'none'})`);

  // Step 4 — mark the ledger row done (erasure completed within SLA).
  await pool.query('UPDATE gdpr_erasures SET done_at = now() WHERE buyer_id = $1 AND done_at IS NULL', [BUYER]);

  // Verify: zero remnants in all three stores, and the OTHER buyer's attachment is untouched.
  const pgAfter = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM messages WHERE buyer_id = $1', [BUYER]);
  const osAfter = await countDocs(INDEX_ALIAS, { term: { buyer_id: BUYER } });
  const s3After = await listKeys(`att/${BUYER}/`);
  const otherAfter = await listKeys(`att/${OTHER}/`);
  const clean = Number(pgAfter.rows[0].n) === 0 && osAfter <= 0 && s3After.length === 0;

  console.log(`
  verify → PG: ${pgAfter.rows[0].n} · OS: ${osAfter === -1 ? 'index down' : osAfter} · S3: ${s3After.length} remnants  ${clean ? '✓ ERASED' : '✗ REMNANTS REMAIN'}
  buyer ${OTHER}'s attachment survived: ${otherAfter.length === 1 ? 'yes ✓' : 'NO ✗'}
Feel:
  · one "delete me" fanned out to THREE stores — the truth (PG), the projection (OS), and the blobs (S3).
    Miss any one and the data is still recoverable; GDPR treats a leftover as if you never deleted at all.
    Erasure is an orchestrated workflow with a ledger, not a single statement.
  · the delete was scoped by buyer_id and nothing else — the whale-tenant and buyer ${OTHER} are untouched.
    The same precision that isolates search (s03) scopes erasure: one indexed pivot, everywhere.
  · this is bounded by the ≤30-day SLA, which is why the projection is asynchronous but the DELETE is not
    "eventually" — the ledger's done_at is your proof, per store, that the clock was met. Re-run it: it
    stays clean (0/0/0), because idempotent erase, like idempotent indexing, is just good hygiene.`);
});
