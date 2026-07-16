# 01-bullmq — the queue as a channel budget

> Feeds guide modules **M4** (dispatch pipeline) and **M5** (failures & the price of a duplicate).
> Infra: **only Redis** — BullMQ is a library inside your Node process, not a server.
> That's the first thing to feel: compare with `02-rabbitmq` (a broker server) and `03-kafka` (a cluster).

## Run

```bash
npm install
npm run up            # redis:8-alpine, waits for healthcheck
npm run worker        # Terminal A — the "channel sender" (keep running, note its PID)
npm run board         # Terminal C (optional) — Bull Board UI on http://localhost:3010
npm run s01           # Terminal B — scenarios 01…05
```

`npm run down` removes the container and its data.

## The cast

| Piece | File | What it plays |
|---|---|---|
| Worker (NestJS standalone) | `src/worker/*` | The Telegram sender: `limiter {max:30, duration:1000}` = the per-bot budget, `concurrency: 4`, demo-tempo stall settings (`lockDuration 10s`, `stalledInterval 5s`; prod defaults are 30s/30s) |
| Producer scripts | `src/scenarios/*` | Plain BullMQ clients — enqueue, watch `QueueEvents`, print |
| Bull Board | `src/board.ts` | The states as columns: waiting / prioritized / delayed / active / completed / failed |

Why NestJS only for the worker: `@nestjs/bullmq` is the production shape of this stack
(processor = `WorkerHost` class, queue registered in a module). Producers stay plain scripts so
the mechanics — `add`, `addBulk`, `priority`, `delay` — stay visible, not wrapped.

## What to feel (the checklist)

Run each scenario **after predicting the outcome** — the feel comes from the diff between
your prediction and the console.

- [ ] **s01 · rate limit.** 240 jobs enqueued in one burst drain at a flat 30/s (~8s).
      The limiter is **global per queue**: start a second `npm run worker` mid-run — throughput
      stays 30/s (two workers share one budget; that's the per-bot semantics from M4).
- [ ] **s02 · priorities.** 5 OTP (priority 1) enqueued 2s into 200 marketing (priority 10)
      complete within ~seconds, not after all marketing. Gotcha to remember: in BullMQ **lower
      number = higher priority**, and jobs **without** priority beat all prioritized jobs.
- [ ] **s03 · delayed.** Reminders fire at t+3/6/9s; watch `delayed → waiting → active` in the
      poller lines (or Bull Board). The clock lives in Redis, not in your process.
- [ ] **s04 · pause/resume.** `queue.pause()` stops pickup ≤ one in-flight batch; resume
      continues **from where it stopped**. Pause is a flag in Redis — that's why it works with
      any number of workers (the ≤30s control SLA from the task brief).
- [ ] **s05 · kill -9.** The main event. Kill the worker at ~40/120, restart it:
      1. `⚠ stalled` — locks of mid-flight jobs expire; jobs return to waiting;
      2. `🔁 DUPLICATE side effect` in Terminal A — the recovered job runs **again**: at-least-once;
      3. the run finishes at 120/120 — continuation, not restart.
      Then read the processor's `SADD` idempotency ledger — that's the dedupe M5 demands.

## Try to break it

- Run **two workers** during s01 — budget still 30/s (limiter is queue-global, M4's key claim).
- In s05, kill the worker **twice** on the same batch: `maxStalledCount: 1` means a job that
  stalls a second time goes to **failed** — inspect it in Bull Board.
- Remove `priority` from the OTP jobs in s02 — they'll finish even faster (no-priority beats
  prioritized). Now imagine a teammate "just adds" unprioritized jobs to this queue in prod.

## Facts & sources (verified 2026-07-16)

- BullMQ v5 (5.80.x): [rate limiting](https://docs.bullmq.io/guide/rate-limiting) (limiter is per-queue),
  [prioritized jobs](https://docs.bullmq.io/guide/jobs/prioritized) (1…2 097 152, lower = higher, no-priority first),
  [stalled jobs](https://docs.bullmq.io/guide/workers/stalled-jobs) (stall → waiting; too many stalls → failed).
- [`@nestjs/bullmq`](https://docs.nestjs.com/techniques/queues) 11.x (peers: Nest 10/11, BullMQ 3/4/5).
- [Bull Board 8.x](https://github.com/felixmosh/bull-board) (`@bull-board/express`, peer express ^5.2).
- Redis 8 (`redis:8-alpine`), arm64 OK. BullMQ requires Redis ≥ 6.2.
