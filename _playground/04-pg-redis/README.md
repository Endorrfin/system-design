# 04-pg-redis — pure ACID, the smallest stand

> Feeds guide modules **M9–M10** (Task 3: slot booking).
> Infra: one **PostgreSQL 18** + one **Redis 8** — deliberately the lightest of the five stands.
> The hard problem here is not scale (tens of req/s); it is **one hot row** under contention. Compare
> this compose file with `03-kafka`'s: Task 3's honest answer is the small one.

## Run

```bash
npm install
npm run up            # postgres:18-alpine + redis:8-alpine, waits for healthchecks
npm run setup         # schema + the partial UNIQUE index + a hot "Saturday 12:00" slot
npm run s01           # scenarios are self-contained; re-runnable (each clears the hot slot first)
```

`npm run down` wipes everything. Postgres on `5432` (booking/booking), Redis on `6379`.

## The one line that does all the work

```sql
CREATE UNIQUE INDEX one_occupying_booking_per_slot
  ON bookings (slot_id) WHERE status IN ('held','confirmed');
```

Every scenario below is defined relative to this index. It is the *only* place "one slot, one buyer"
is enforced — not in any Node code.

## What to feel (the checklist)

- [ ] **s01 · naive check-then-insert OVERBOOKS.** 8 buyers, real concurrent connections, READ
      COMMITTED. Every `SELECT` sees "free" (nobody committed yet), so every `INSERT` lands → the slot
      holds 8 bookings. A transaction does not save you; only SERIALIZABLE would, and then only with
      retries. **The check and the insert are two decisions, and the world changes between them.**
- [ ] **s02 · UNIQUE + ON CONFLICT admits exactly one (the recommended answer).** No `SELECT`, no lock —
      the write *is* the decision. One winner, 7 clean "taken" (empty `RETURNING`), all in parallel,
      well under the ≤1 s SLA. Consistency > availability, in one statement.
- [ ] **s03 · SELECT … FOR UPDATE — safe, but a queue.** One winner too, but buyers serialize on the
      slot row; wall-clock ≈ `buyers × lock-hold`. Imagine the hold were the 5-minute confirm: one buyer
      blocks the slot for everyone. That is why the hold is a row with a TTL (s05), not an open lock.
- [ ] **s04 · pg_advisory_xact_lock — the same, on a key.** Serializes like `FOR UPDATE` but locks an
      app-chosen key, needs no existing row, auto-releases at `COMMIT`. For a one-row invariant, s02 is
      still better; reach for this when the critical section spans several statements.
- [ ] **s05 · the hold as a row + Redis cache.** A hold is `status='held', expires_at` reusing the s02
      constraint (holding excludes everyone for free). Watch **reclaim-on-conflict** steal an *expired*
      hold with no sweeper, the **sweeper** tidy leftovers, and the **Redis** free-slot list serve a
      (safely) slightly-stale read — the constraint is the backstop. **Cache the read, never the decision.**

## Try to break it

- **s01:** set `TOCTOU_MS = 0`. The overbooking gets *rarer*, not gone — proof the bug is structural,
  not a timing accident you can tune away.
- **s02:** run it twice without `npm run setup` in between. The second run finds the slot already booked
  and every buyer loses — the constraint is durable, not per-process state.
- **s03:** raise `BUYERS` to 30 and watch the wall-clock grow linearly — the queue is real. Then do the
  same to **s02** and watch it stay flat: optimistic writers don't wait on each other.
- **s05:** comment out the `WHERE bookings.status='held' AND bookings.expires_at < now()` on the
  `DO UPDATE` and re-run — now a booking can stomp a *live* hold. That predicate is the safety.

## Why this stack, and not more

Kafka can't enforce "one slot, one buyer" (no cross-partition uniqueness); a separate NoSQL store
forfeits the constraint that is the whole solution; microservices distribute a local invariant into a
distributed transaction. At tens of requests per second, one Postgres + one Redis is not a compromise —
it is the honest tool. The senior move in Task 3 is subtraction (guide M10 §4).

## Facts & sources (verified 2026-07-16)

- Image [`postgres:18-alpine`](https://hub.docker.com/_/postgres) (PostgreSQL 18, current stable 2026, arm64 ✓);
  [`redis:8-alpine`](https://hub.docker.com/_/redis) (arm64 ✓).
- Clients: [`pg`](https://www.npmjs.com/package/pg) 8.22.x (node-postgres) + [`ioredis`](https://www.npmjs.com/package/ioredis) 5.11.x — both pure-JS.
- SQL mechanics — [INSERT … ON CONFLICT](https://www.postgresql.org/docs/18/sql-insert.html),
  [row & advisory locks](https://www.postgresql.org/docs/18/explicit-locking.html),
  [FOR UPDATE / NOWAIT / SKIP LOCKED](https://www.postgresql.org/docs/18/sql-select.html),
  [transaction isolation (SSI)](https://www.postgresql.org/docs/18/transaction-iso.html),
  [partial indexes](https://www.postgresql.org/docs/18/indexes-partial.html).

> **Not a production template:** single nodes, trivial credentials, demo-tempo TTLs (3 s, not 5 min).
> Deliberately minimal so the mechanics stay visible (see M14's warning).
