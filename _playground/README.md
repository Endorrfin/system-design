# _playground — touch what the guide teaches

> Runnable stands (docker-compose + NestJS/TypeScript) that accompany the guide's tasks. The goal
> of this folder is the owner's requirement: *"побачити, відчути, помацати, як працюють BullMQ,
> RabbitMQ, Kafka, PG + Redis без NoSQL — і з окремим NoSQL — і коли що доцільно"*.
>
> **Status: stands 01–04 live (04 added s4); 05 arrives with Section V (s5).**
> This folder is outside the SPA toolchain (eslint/tsc ignore it); each stand is self-contained.
> The guide-side handbook is **module M14** (`#/m/m14-playground`).

## The stands

| # | Stand | Infra (compose) | What you feel | Feeds | Status |
|---|---|---|---|---|---|
| 01 | [`01-bullmq`](./01-bullmq/) | Redis 8 (Bull Board 3010) | Rate limiter 30/s = channel budget (global per queue), priorities (OTP jumps, lower number wins), delayed jobs, pause/resume, `kill -9` mid-batch → stalled recovery → 🔁 duplicate → idempotency ledger | M4, M5 | ✅ s2 |
| 02 | [`02-rabbitmq`](./02-rabbitmq/) | RabbitMQ 4.3 (UI 15672) | Exchanges/bindings (direct/topic/fanout), ack/prefetch/`redelivered=true`, quorum `x-delivery-limit` → DLX poison flow, 32 strict priorities (4.3, higher number wins) | M5, M13 | ✅ s2 |
| 03 | [`03-kafka`](./03-kafka/) | Kafka 4.3 KRaft single node + kafbat UI (8080) | Key → partition → per-dialog order, consumer groups (fan-out across / competition within), lag as a dashboard, replay via a new group without stopping live, retention deletes by age | M6–M8 | ✅ s2 |
| 04 | [`04-pg-redis`](./04-pg-redis/) | PostgreSQL 18 + Redis 8 (5432 · 6379) | The booking race: N concurrent buyers vs one hot slot — naive check-then-insert overbooks vs unique constraint vs `SELECT … FOR UPDATE` vs `pg_advisory_xact_lock`; hold as a row with TTL + sweeper + reclaim-on-conflict; Redis as the ≤300 ms slot-list cache | M9–M10 | ✅ s4 |
| 05 | `05-pg-opensearch-s3` | PostgreSQL 16 + OpenSearch + MinIO | Outbox → indexer lag, rebuild-from-zero, tenant-filtered search, GDPR-delete across PG/index/S3 | M11–M12 | 🔜 s5 |

## Quick start (any live stand)

```bash
cd 01-bullmq        # or 02-rabbitmq / 03-kafka / 04-pg-redis
npm install
npm run up          # docker compose up -d --wait (health-checked)
npm run setup       # 03-kafka + 04-pg-redis create their topics/schema first
npm run s01         # scenarios; 01-bullmq also needs `npm run worker` in a second terminal
```

Each stand's README has a **"What to feel"** checklist — predict the outcome, run, explain the diff.
Port map: Redis 6379 · Bull Board 3010 · AMQP 5672 · RabbitMQ UI 15672 · Kafka 9092 · kafbat UI 8080 · Postgres 5432.

## Conventions
- One folder per stand: `docker-compose.yml` + `package.json` + `src/*.ts` scenarios + `README.md`
  with a **"What to feel"** checklist (the experiment script: run this, kill that, watch this number).
- Node 22, TypeScript strict (`npm run typecheck` per stand). NestJS where a real app shape helps —
  in practice: the BullMQ **worker** (`@nestjs/bullmq` is the production shape); plain tsx scripts
  everywhere else, because `@nestjs/microservices` would hide exactly the mechanics these stands exist
  to expose (ack, prefetch, offsets). tsx note: esbuild emits no decorator metadata → Nest DI uses
  explicit tokens only (`@InjectQueue`, `@Inject('REDIS')`).
- All images run on Apple Silicon (arm64) — verified: `redis:8-alpine`, `rabbitmq:4.3-management`,
  `apache/kafka:4.3.0`, `ghcr.io/kafbat/kafka-ui`, `postgres:18-alpine`. No cloud dependencies — everything local.
- Stands never import from `../src` (the guide) and vice versa.
- **Not production templates:** single nodes, RF=1, default users, demo-tempo timeouts — deliberately
  minimal so the mechanics stay visible (see M14's warning callout).
