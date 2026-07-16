# _playground — touch what the guide teaches

> Runnable stands (docker-compose + NestJS/TypeScript) that accompany the guide's tasks. The goal
> of this folder is the owner's requirement: *"побачити, відчути, помацати, як працюють BullMQ,
> RabbitMQ, Kafka, PG + Redis без NoSQL — і з окремим NoSQL — і коли що доцільно"*.
>
> **Status: skeleton (s1).** The stands are built in sessions s2+ per `../CURRICULUM.md` §F.
> This folder is outside the SPA toolchain (eslint/tsc ignore it); each stand is self-contained.

## Planned stands

| # | Stand | Infra (compose) | What you feel | Feeds guide module |
|---|---|---|---|---|
| 01 | `01-bullmq` | Redis 8 | Rate limiter (30/s), priorities, delayed jobs, pause/resume, `kill -9` a worker mid-batch → stalled-job recovery; Bull Board UI | M4, M5 |
| 02 | `02-rabbitmq` | RabbitMQ 4.3 (management UI) | Exchanges/bindings, ack/nack, prefetch, DLX poison flow, quorum-queue priorities | M5, M13 |
| 03 | `03-kafka` | Apache Kafka (KRaft, single broker) + kafka-ui | Partitions & ordering by key, consumer groups, lag, offset rewind = 30-day replay, retention | M6–M8 |
| 04 | `04-pg-redis` | PostgreSQL 16 + Redis 8 | The booking race: N concurrent buyers vs one slot — naive check-then-insert vs unique constraint vs `SELECT … FOR UPDATE`; hold with TTL auto-expire | M9–M10 |
| 05 | `05-pg-opensearch-s3` | PostgreSQL 16 + OpenSearch + MinIO | Outbox → indexer lag, rebuild-from-zero, tenant-filtered search, GDPR-delete across PG/index/S3 | M11–M12 |

## Conventions (for s2+)
- One folder per stand: `docker-compose.yml` + `package.json` + `src/*.ts` scenarios + `README.md`
  with a **"What to feel"** checklist (the experiment script: run this, kill that, watch this number).
- Node 22, TypeScript, NestJS where a real app shape helps (workers/producers), plain ts scripts where not.
- All images must run on Apple Silicon (arm64). No cloud dependencies — everything local.
- Stands never import from `../src` (the guide) and vice versa.
