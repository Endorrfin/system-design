// SCENARIO 03 — SELECT … FOR UPDATE, the pessimistic row lock (guide M9 §3).
//
// Also exactly one winner — but by a different mechanism: lock the parent `slots` row, then check-and-
// insert inside the lock. Buyers now SERIALIZE on that row. We hold the lock for a short beat to make
// the queue visible: total time grows with the number of buyers, because each waits for the one ahead.
// Correct, but this is the trap M10 warns about — never hold such a lock across a slow/human step.
//
// Run: npm run s03     (needs: npm run up && npm run setup)

import { clearBookings, hotSlotId, log, main, occupyingCount, pool, range, sleep } from './db';

const BUYERS = 8;
const WORK_MS = 40; // pretend work done while holding the lock — this is what serializes the queue

async function bookForUpdate(slotId: number, buyerId: number): Promise<'won' | 'lost'> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM slots WHERE id = $1 FOR UPDATE', [slotId]); // ← the mutex
    const taken = await client.query(
      `SELECT 1 FROM bookings WHERE slot_id = $1 AND status IN ('held','confirmed')`,
      [slotId],
    );
    await sleep(WORK_MS); // holding the lock the whole time — everyone behind us waits
    let outcome: 'won' | 'lost' = 'lost';
    if (taken.rowCount === 0) {
      await client.query(`INSERT INTO bookings (slot_id, buyer_id, status) VALUES ($1, $2, 'held')`, [slotId, buyerId]);
      outcome = 'won';
    }
    await client.query('COMMIT');
    return outcome;
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }
}

main(async () => {
  const slot = await hotSlotId();
  await clearBookings(slot);
  log(`${BUYERS} buyers race SELECT … FOR UPDATE on slot ${slot} (lock held ${WORK_MS}ms each) …`);

  const t0 = Date.now();
  const results = await Promise.all(range(BUYERS).map((i) => bookForUpdate(slot, 300 + i)));
  const ms = Date.now() - t0;

  const won = results.filter((r) => r === 'won').length;
  const rows = await occupyingCount(slot);

  console.log(`\n  winners: ${won}   occupying rows: ${rows}`);
  console.log(`  all ${BUYERS} attempts resolved in ${ms}ms  (≈ ${BUYERS}×${WORK_MS}ms — they queued!)`);
  console.log(`
Feel:
  · one winner, one row — just as safe as the constraint. The row lock serialized the critical section.
  · but look at the wall-clock: ~${BUYERS}× the single-lock time, because buyers waited in line. The
    constraint (s02) did the same job in parallel. Under contention, pessimistic = a queue.
  · now imagine WORK_MS was the buyer's 5-minute confirm. One buyer would block the hot slot for five
    minutes. That is why the HOLD is a row with a TTL, not an open lock — see s05 and M10.`);
});
