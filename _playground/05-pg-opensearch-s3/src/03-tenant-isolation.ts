// SCENARIO 03 — the tenant filter is a SECURITY boundary, injected server-side (guide M11 §3).
//
// In a shared index, "search my dialogs" and "search everyone's dialogs" differ by exactly one clause:
// a `filter: [{ term: { tenant_id } }]`. That clause is NOT a UI preference — it is authorization, and
// it must be stapled onto every query by the server from the caller's token, never sent by the client.
// We run the SAME text query scoped to two tenants (disjoint results), then drop the filter and watch
// results leak across tenants — the exact bug that turns a search box into a data breach.
//
// Run: npm run s03     (needs: npm run up && npm run setup && npm run s01 && npm run s02)

import { log, main, search } from './clients';

const QUERY = 'refund'; // an English full-text term seeded into every tenant
const SIZE = 500;

main(async () => {
  // Server-injected boundary: match on body, AND filter to the caller's tenant. Filters don't score,
  // they just include/exclude — perfect for an authorization predicate.
  const scoped = (tenant: string) =>
    search({ query: { bool: { must: [{ match: { body: QUERY } }], filter: [{ term: { tenant_id: tenant } }] } }, size: SIZE });

  log(`running the SAME query "${QUERY}" for two tenants, each with a server-injected tenant filter …`);
  const acme = await scoped('acme');
  const globex = await scoped('globex');
  const acmeTenants = new Set(acme.docs.map((d) => d.tenant_id));
  const globexTenants = new Set(globex.docs.map((d) => d.tenant_id));
  const acmeBuyers = new Set(acme.docs.map((d) => d.buyer_id));
  const overlap = [...globex.docs].filter((d) => acmeBuyers.has(d.buyer_id)).length;
  console.log(`  acme  → ${acme.total} hits, tenants seen: {${[...acmeTenants].join(', ')}}`);
  console.log(`  globex→ ${globex.total} hits, tenants seen: {${[...globexTenants].join(', ')}}`);
  console.log(`  buyer overlap between the two result sets: ${overlap}  ${overlap === 0 ? '← disjoint ✓' : '← LEAK ✗'}`);

  // The BUG: the same query with the tenant filter removed. This is what a naive endpoint ships.
  log('now the same query with NO tenant filter (the bug) …');
  const leak = await search({ query: { match: { body: QUERY } }, size: SIZE });
  const leakTenants = new Set(leak.docs.map((d) => d.tenant_id));
  console.log(`  unfiltered → ${leak.total} hits spanning tenants: {${[...leakTenants].join(', ')}}  ${leakTenants.size > 1 ? '← CROSS-TENANT LEAK ✗' : ''}`);

  // Facets = terms aggregations, and they must be scoped by the SAME tenant filter (an aggregation over
  // everyone's data leaks counts, not just rows). Here: channel breakdown for the acme whale only.
  log('faceting channels for acme only (aggregation scoped by the tenant filter) …');
  const facet = await search({
    query: { bool: { filter: [{ term: { tenant_id: 'acme' } }] } },
    size: 0,
    aggs: { by_channel: { terms: { field: 'channel' } } },
  });
  const channels = (facet.facets['by_channel'] ?? []).map((b) => `${b.key}:${b.doc_count}`).join('  ');
  console.log(`  acme channels → ${channels}`);

  console.log(`
Feel:
  · same query, two tenants, ZERO overlap — because the server pinned tenant_id as a filter clause.
    Whoever the caller is, they see only their tenant. The boundary is a query predicate, and it is the
    server's job (from the auth token), never a field the browser is trusted to send.
  · drop that clause and the SAME search returns {${[...leakTenants].join(', ')}} — every tenant at once.
    In a shared index, a missing filter is not a bug in ranking; it is a cross-tenant data breach.
  · the acme facet counts only acme's rows (${channels || 'no channels — did you run s01+s02?'}). acme is the
    40% whale: its terms dominate any global aggregation and its shard runs hot — a routing/capacity concern
    (custom routing, or a dedicated index for the whale), layered ON TOP of, not instead of, the isolation filter.`);
});
