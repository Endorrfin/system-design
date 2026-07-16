// SCENARIO 05 — the hold as a row with a TTL: expiry, reclaim, sweeper + a Redis read cache (guide M10).
//
// The hold is NOT a lock. It is a bookings row (status='held', expires_at) that reuses the SAME unique
// constraint from s02 — so holding a slot excludes everyone for free. Freeing is two cooperating
// mechanisms: (1) reclaim-on-conflict, so a new booking can steal an EXPIRED hold without waiting for a
// sweep; (2) a periodic sweeper that tidies leftover expired holds. Redis serves the ≤300ms free-slot list.
//
// Run: npm run s05     (needs: npm run up && npm run setup)

import { clearBookings, hotSlotId, log, main, pool, redis, sleep } from './db';

const TTL_SEC = 3; // a real hold is 5 min; 3s here so the demo actually finishes

/** Take OR reclaim a hold: fresh insert, or atomically steal a hold that is already expired. Never a live one. */
async function takeHold(slotId: number, buyerId: number, ttlSec: number): Promise<boolean> {
  const r = await pool.query(
    `INSERT INTO bookings (slot_id, buyer_id, status, expires_at)
     VALUES ($1, $2, 'held', now() + make_interval(secs => $3))
     ON CONFLICT (slot_id) WHERE status IN ('held','confirmed')
     DO UPDATE SET buyer_id = EXCLUDED.buyer_id, status = 'held', expires_at = EXCLUDED.expires_at
     WHERE bookings.status = 'held' AND bookings.expires_at < now()   -- only steal an EXPIRED hold
     RETURNING id`,
    [slotId, buyerId, ttlSec],
  );
  return r.rowCount === 1;
}

async function currentHolder(slotId: number): Promise<string | null> {
  const r = await pool.query<{ buyer_id: string; status: string }>(
    `SELECT buyer_id, status FROM bookings WHERE slot_id = $1 AND status IN ('held','confirmed')`,
    [slotId],
  );
  return r.rowCount ? `buyer ${r.rows[0].buyer_id} (${r.rows[0].status})` : null;
}

async function windowOf(slotId: number): Promise<number> {
  const r = await pool.query<{ window_id: string }>('SELECT window_id FROM slots WHERE id = $1', [slotId]);
  return Number(r.rows[0].window_id);
}

/** The ≤300ms free-slot list: Redis first, Postgres on a miss, short TTL, invalidate on write. */
async function freeSlots(windowId: number): Promise<{ ids: number[]; from: 'redis' | 'postgres'; ms: number }> {
  const key = `freeslots:w:${windowId}`;
  const t0 = Date.now();
  const cached = await redis.get(key);
  if (cached) return { ids: JSON.parse(cached) as number[], from: 'redis', ms: Date.now() - t0 };
  const r = await pool.query<{ id: string }>(
    `SELECT s.id FROM slots s
     WHERE s.window_id = $1
       AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.slot_id = s.id AND b.status IN ('held','confirmed'))
     ORDER BY s.starts_at`,
    [windowId],
  );
  const ids = r.rows.map((x) => Number(x.id));
  await redis.set(key, JSON.stringify(ids), 'EX', 5);
  return { ids, from: 'postgres', ms: Date.now() - t0 };
}

/** The sweeper: enforce the TTL a constraint can't (its predicate can't reference now()). */
async function sweep(): Promise<number> {
  const r = await pool.query(`UPDATE bookings SET status = 'expired' WHERE status = 'held' AND expires_at < now()`);
  return r.rowCount ?? 0;
}

main(async () => {
  const slot = await hotSlotId();
  const win = await windowOf(slot);
  await clearBookings(slot);
  await redis.del(`freeslots:w:${win}`);

  log(`A holds slot ${slot} for ${TTL_SEC}s …`);
  console.log(`  A got the hold: ${await takeHold(slot, 1, TTL_SEC)} · holder = ${await currentHolder(slot)}`);

  log('B tries to hold the SAME slot while A holds it …');
  console.log(`  B got the hold: ${await takeHold(slot, 2, TTL_SEC)}  ← rejected: a live hold occupies it`);

  // Redis free-slot list: the held slot must NOT appear as free.
  const miss = await freeSlots(win);
  const hit = await freeSlots(win);
  console.log(`\n  free-slot list: ${miss.from} ${miss.ms}ms (cold) then ${hit.from} ${hit.ms}ms (warm) — slot ${slot} present? ${hit.ids.includes(slot)}`);

  log(`waiting ${TTL_SEC + 1}s for A's hold to expire (sweeper NOT run) …`);
  await sleep((TTL_SEC + 1) * 1000);

  log('C books the slot — reclaim-on-conflict steals the expired hold, no sweeper needed …');
  const cWon = await takeHold(slot, 3, TTL_SEC);
  console.log(`  C got the hold: ${cWon} · holder = ${await currentHolder(slot)}`);
  await redis.del(`freeslots:w:${win}`); // invalidate the cache on the write

  log('C confirms within the window (held → confirmed) …');
  await pool.query(`UPDATE bookings SET status = 'confirmed', expires_at = NULL WHERE slot_id = $1 AND buyer_id = 3 AND status = 'held'`, [slot]);
  console.log(`  holder = ${await currentHolder(slot)}`);

  // Show the sweeper on a fresh abandoned hold (on a different slot so we don't disturb C's booking).
  const other = await pool.query<{ id: string }>('SELECT id FROM slots WHERE id <> $1 ORDER BY starts_at LIMIT 1', [slot]);
  const otherId = Number(other.rows[0].id);
  await clearBookings(otherId);
  await takeHold(otherId, 9, 0); // already expired (0s TTL) — an abandoned hold
  const swept = await sweep();
  console.log(`\n  sweeper flipped ${swept} abandoned hold(s) held → expired (tidies listings + analytics).`);

  console.log(`
Feel:
  · the hold is data, not a lock: A simply owns a row for ${TTL_SEC}s, and the SAME unique constraint
    that stops double-booking stops B from holding it. One rule, three jobs.
  · expiry is an ACTION, not a stored fact. Reclaim-on-conflict (C) frees the slot the instant a new
    buyer wants it, independent of sweep latency; the sweeper is the janitor that keeps listings clean.
  · the free-slot list is served from Redis and is allowed to be a little stale — the ON CONFLICT write
    is the backstop, so a stale "free" just becomes a clean "taken". Cache the read, never the decision.`);
});
