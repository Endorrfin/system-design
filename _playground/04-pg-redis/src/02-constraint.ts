// SCENARIO 02 — the UNIQUE constraint admits exactly ONE (guide M9 §3, the recommended answer).
//
// Same 8 buyers, same instant. But now there is no SELECT and no lock: the write ITSELF is the
// decision. INSERT … ON CONFLICT DO NOTHING RETURNING id — the partial unique index lets exactly one
// occupying row exist, so the first commit wins and the rest get an empty result (a clean "taken").
// Optimistic, non-blocking, one round-trip. This is what a booking endpoint should do.
//
// Run: npm run s02     (needs: npm run up && npm run setup)

import { clearBookings, hotSlotId, log, main, occupyingCount, pool, range } from './db';

const BUYERS = 8;

async function bookConstraint(slotId: number, buyerId: number): Promise<'won' | 'lost'> {
  const r = await pool.query(
    `INSERT INTO bookings (slot_id, buyer_id, status)
     VALUES ($1, $2, 'held')
     ON CONFLICT (slot_id) WHERE status IN ('held','confirmed')
     DO NOTHING
     RETURNING id`,
    [slotId, buyerId],
  );
  return r.rowCount === 1 ? 'won' : 'lost';
}

main(async () => {
  const slot = await hotSlotId();
  await clearBookings(slot);
  log(`${BUYERS} buyers race INSERT … ON CONFLICT on slot ${slot} (no SELECT, no lock) …`);

  const t0 = Date.now();
  const results = await Promise.all(range(BUYERS).map((i) => bookConstraint(slot, 200 + i)));
  const ms = Date.now() - t0;

  const won = results.filter((r) => r === 'won').length;
  const rows = await occupyingCount(slot);
  const winner = await pool.query<{ buyer_id: string }>(
    `SELECT buyer_id FROM bookings WHERE slot_id = $1 AND status IN ('held','confirmed')`,
    [slot],
  );

  console.log(`\n  winners: ${won}   occupying rows: ${rows}   winning buyer: ${winner.rows[0]?.buyer_id}`);
  console.log(`  all ${BUYERS} attempts resolved in ${ms}ms (in parallel — nobody blocked)`);
  console.log(`
Feel:
  · exactly ${won} winner, exactly ${rows} row — the constraint made overbooking impossible, at
    READ COMMITTED, with no SELECT and no retry loop.
  · the ${BUYERS - won} losers got an empty RETURNING → your endpoint answers "just taken, here are
    neighbours" in well under the ≤1s SLA. That is "consistency > availability" in one statement.
  · compare the wall-clock with s03/s04: optimistic writers ran concurrently; the pessimistic locks
    will serialize them into a queue.`);
});
