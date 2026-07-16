// SCENARIO 02 — the projection is DISPOSABLE: lose the index, rebuild it from Postgres (guide M12 §2).
//
// A search index is never the source of truth — it is a cache of one. To prove it, we DELETE the live
// index outright (search goes dark) and watch that Postgres still holds every message (zero data loss).
// Then we rebuild a fresh index straight from `SELECT … FROM messages` and cut the `messages` alias over
// to it in one atomic updateAliases call — the zero-downtime swap that also makes blue/green reindexing
// (mapping changes, analyzer changes, shard-count changes) a non-event.
//
// Run: npm run s02     (needs: npm run up && npm run setup && npm run s01)

import {
  INDEX_ALIAS,
  type MessageRow,
  bulkIndex,
  countDocs,
  createMessagesIndex,
  docFromRow,
  log,
  main,
  os,
  pool,
  resolveAliasIndex,
  search,
} from './clients';

const PAGE = 100; // bulk-index page size

main(async () => {
  const pg = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM messages');
  const pgCount = Number(pg.rows[0].n);

  const current = await resolveAliasIndex(INDEX_ALIAS); // messages_v1 | messages_v2 | null
  const before = await countDocs(INDEX_ALIAS);
  const hitBefore = await search({ query: { match: { body: 'refund' } }, size: 1 });
  log(`alias "${INDEX_ALIAS}" → ${current ?? '(none)'} · ${before} docs · a 'refund' search returns ${hitBefore.total} hits`);

  // ── Beat 1: lose the projection ────────────────────────────────────────────────────────────────
  if (current) {
    log(`DELETING the live index ${current} — simulating catastrophic loss of the search projection …`);
    await os.indices.delete({ index: current });
  }
  const down = await countDocs(INDEX_ALIAS); // -1 ⇒ the alias/index is gone; search is DOWN
  log(`search after delete: ${down === -1 ? 'DOWN (alias has no index)' : `${down} docs`} · Postgres still holds ${pgCount} messages`);

  // ── Beat 2: rebuild from the source of truth ───────────────────────────────────────────────────
  const next = current === 'messages_v1' ? 'messages_v2' : 'messages_v1';
  const leftover = await os.indices.exists({ index: next });
  if (leftover.body) await os.indices.delete({ index: next }); // idempotent: clear a stale target
  log(`rebuilding into a fresh index ${next} from SELECT … FROM messages …`);
  await createMessagesIndex(next);

  const rows = await pool.query<MessageRow>(`
    SELECT m.id, m.dialog_id, m.tenant_id, m.buyer_id, d.channel, d.operator_id,
           m.sender, m.body, m.tags, m.qc_score, m.created_at
    FROM messages m JOIN dialogs d ON d.id = m.dialog_id
    ORDER BY m.id
  `);
  let indexed = 0;
  for (let off = 0; off < rows.rows.length; off += PAGE) {
    const page = rows.rows.slice(off, off + PAGE).map(docFromRow);
    const res = await bulkIndex(next, page);
    if (res.errors > 0) throw new Error(`rebuild: ${res.errors} bulk item(s) failed`);
    indexed += res.indexed;
  }
  log(`bulk-indexed ${indexed} documents into ${next}`);

  // ── Beat 3: atomic cutover ─────────────────────────────────────────────────────────────────────
  // ONE updateAliases call. remove-old + add-new apply in a single cluster-state update, so a searcher
  // never sees the alias pointing at nothing (that is the "zero-downtime" in zero-downtime reindex).
  // Here the old index is already gone, so the remove is a guarded no-op; in a PLANNED rebuild you skip
  // the delete above and this same call moves the alias with no gap at all.
  await os.indices.updateAliases({
    body: {
      actions: [
        { remove: { alias: INDEX_ALIAS, index: '*', must_exist: false } },
        { add: { alias: INDEX_ALIAS, index: next } },
      ],
    },
  });

  const after = await countDocs(INDEX_ALIAS);
  const nowLive = await resolveAliasIndex(INDEX_ALIAS);
  const hitAfter = await search({ query: { match: { body: 'refund' } }, size: 1 });

  console.log(`
Feel:
  · deleting the live index took search from ${before} docs to ${down === -1 ? 'DOWN' : down} — an OUTAGE. But
    Postgres never flinched (${pgCount} messages the whole time). Losing a projection is a latency/availability
    event, never a data-loss event; that asymmetry is the entire reason it may be rebuilt at will.
  · the rebuild re-derived all ${indexed} documents from the source of truth and the alias now points at
    ${nowLive} with ${after} docs (== ${pgCount} in Postgres). 'refund' search is back: ${hitAfter.total} hits.
  · the app queried "${INDEX_ALIAS}" throughout and never learned the index name changed. The alias is the
    seam that lets you re-shard, re-map, re-analyze, or restore from scratch — swapping ${current ?? 'v?'} → ${next}
    with one atomic call. Re-run s02 and watch it ping-pong the alias back the other way.`);
});
