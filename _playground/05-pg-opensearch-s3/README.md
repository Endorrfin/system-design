# 05-pg-opensearch-s3 — a search index is a projection you can throw away

> Feeds guide modules **M11–M12** (Task 4: 2 years of dialog history & full-text search).
> Infra: one **PostgreSQL 18** (the source of truth) · one **OpenSearch 3.7** (a rebuildable search
> projection) · one **MinIO** (the S3 API locally, for attachments/exports).
> The core tension of the whole task, in one sentence: **a search index is a disposable, rebuildable
> projection — never the source of truth.** Every scenario here is a way to feel that asymmetry in your hands.

## Run

```bash
npm install
npm run up            # opensearch:3.7.0 + postgres:18-alpine + minio, waits for healthchecks
npm run setup         # PG schema + seed · empty OpenSearch index+alias · S3 bucket + attachments
npm run s01           # outbox → indexer relay (fills the projection)
npm run s02           # delete the index, rebuild from Postgres, atomic alias swap
npm run s03           # tenant isolation: the server-injected filter as a security boundary
npm run s04           # GDPR erase one buyer across PG + OpenSearch + S3
```

`npm run down` wipes every volume. PostgreSQL on `5432` (history/history), OpenSearch on `9200` (plain
HTTP, security disabled), MinIO on `9000` (S3 API) + `9001` (console; minioadmin/minioadmin).
Run the scenarios in order the first time — s02 needs s01's data; s03/s04 read the rebuilt index.

## The one line that does all the work

```ts
// s01: the write and its "please index me" note commit in ONE transaction — the dual-write gap, closed.
INSERT INTO messages (…) VALUES (…);
INSERT INTO outbox   (aggregate_id, event_type, payload) VALUES ($dialog, 'MessageCreated', $doc);
// …then the indexer mirrors it with the message id as the document _id → an idempotent upsert:
os.bulk([{ index: { _index: 'messages', _id: doc.message_id } }, doc]);
```

The transaction makes truth and "to-be-indexed" atomic; the `_id = message_id` makes redelivery a
no-op. Together they are why the projection can lag, crash, and rebuild without ever diverging or duplicating.

## What to feel (the checklist)

- [ ] **s01 · the outbox closes the dual-write gap, and the indexer is idempotent.** Message + outbox row
      commit together (no window where one exists without the other). The indexer drains the lag to zero;
      replay the *same* rows and the doc count does not move — because `_id = message_id` upserts.
      **At-least-once delivery is only safe because indexing is idempotent.**
- [ ] **s02 · the projection is disposable; Postgres is not.** Delete the live index and search goes
      *down* — while Postgres holds every message, untouched. Rebuild from `SELECT … FROM messages`, then
      swap the alias in one atomic call. **Losing the index is downtime, never data loss.**
- [ ] **s03 · the tenant filter is authorization, injected server-side.** The same query for two tenants
      returns disjoint results because the server staples on `filter: [{ term: { tenant_id } }]`. Drop that
      clause and the *same* search leaks across every tenant. **A missing filter is a data breach, not a bug.**
- [ ] **s04 · erasure is a workflow that visits every store.** One "delete me" fans out to Postgres (truth),
      OpenSearch (`delete_by_query` on `buyer_id`), and S3 (list + delete). Verify zero remnants in all three;
      a different buyer's attachment survives. **A leftover in any one store means you never deleted at all.**

## Try to break it

- **s01:** re-run it. It wipes its own batch first, so the doc count stays flat — proof the indexer is
  idempotent, not just "run once." Then comment out the redelivery reset and watch the second pass index 0.
- **s02:** run it twice. The alias ping-pongs `v1 → v2 → v1`, rebuilding each time. Between the delete and
  the swap, `curl localhost:9200/messages/_count` 404s — that is the outage window a *planned* rebuild avoids
  by not deleting first (the same atomic `updateAliases` moves the alias with no gap).
- **s03:** delete the `filter` clause from `scoped()` and re-run — acme's and globex's result sets stop being
  disjoint. That one line is the whole security boundary.
- **s04:** comment out the OpenSearch `delete_by_query` (or the S3 delete) and watch the verify line report a
  remnant. Then re-run the full erase — it is idempotent, so it always converges to 0/0/0.

## Why this stack, and not more

Postgres is *already* the source of truth and already does full-text search — so OpenSearch has to **earn**
its place, and here it does: two languages (uk + en) with proper analyzers, faceted navigation (terms
aggregations), and relevance ranking over billions of rows are exactly where Postgres `tsvector` hits its
ceiling (see the M11 "pg-fulltext-ceiling" topic). But it earns only a **projection** — a store you can
delete and rebuild — never ownership of the data. MinIO is not "another database"; it is the S3 API on your
laptop, so the attachment/export code you write here is byte-for-byte the code you run against real S3.
Everything heavier than this (a second OLTP store, CDC pipelines, a data warehouse) is a later problem, not
Task 4's.

## Facts & sources (verified 2026-07-16)

- **OpenSearch** image [`opensearchproject/opensearch:3.7.0`](https://docs.opensearch.org/latest/install-and-configure/install-opensearch/docker/)
  (current 3.x). Single-node dev: `discovery.type=single-node`, `DISABLE_SECURITY_PLUGIN=true` (plain HTTP,
  no TLS/auth — since 2.12 the security plugin requires `OPENSEARCH_INITIAL_ADMIN_PASSWORD`; disabling it
  sidesteps that for a demo), `bootstrap.memory_lock=true`, heap `-Xms1g -Xmx1g`, `memlock` ulimit unlimited.
  Node client [`@opensearch-project/opensearch`](https://www.npmjs.com/package/@opensearch-project/opensearch) `^3.5.1`.
- Zero-downtime rebuild = reindex into a new index + swap an **alias**
  ([reindex API](https://docs.opensearch.org/latest/api-reference/document-apis/reindex/); here we re-derive
  from Postgres rather than `_reindex`, because Postgres *is* the source). Lifecycle/tiering would use
  [ISM](https://docs.opensearch.org/latest/im-plugin/ism/index/).
- **PostgreSQL** [`postgres:18-alpine`](https://hub.docker.com/_/postgres); client [`pg`](https://www.npmjs.com/package/pg) `^8.13` + `@types/pg` `^8.11`.
  The [full-text controls](https://www.postgresql.org/docs/18/textsearch-controls.html) are the ceiling
  OpenSearch is brought in to exceed.
- **MinIO** [`minio/minio:RELEASE.2025-10-15T17-29-55Z`](https://github.com/minio/minio) (`server /data`),
  creds minioadmin/minioadmin, ports 9000/9001. Accessed via [`@aws-sdk/client-s3`](https://www.npmjs.com/package/@aws-sdk/client-s3)
  `^3.700.0` with `endpoint`, `region:'us-east-1'`, `forcePathStyle:true`. NOTE: `curl` was removed from the
  MinIO image ([minio/minio#18371](https://github.com/minio/minio/issues/18371)), so the healthcheck uses the
  bundled `mc ready local`.

> **Not a production template.** Single nodes, OpenSearch security disabled (plain HTTP), replication
> factor 0, trivial credentials, demo-tempo batches. This exists to make the *mechanics* visible — outbox
> lag, alias swaps, tenant filters, cross-store erasure — not to be deployed (see M14's warning).
