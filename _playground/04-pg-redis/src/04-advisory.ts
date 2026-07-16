// SCENARIO 04 — pg_advisory_xact_lock, the pessimistic KEY lock (guide M9 §3).
//
// Same serialization as FOR UPDATE, but the lock is on an application-chosen key, not a table row —
// so it needs no existing row to lock, and it auto-releases at COMMIT. Reach for this when the thing
// you must serialize on does not have a natural row yet, or when locking the real row would block
// unrelated operations that also touch it.
//
// Run: npm run s04     (needs: npm run up && npm run setup)

import { clearBookings, hotSlotId, log, main, occupyingCount, pool, range, sleep } from './db';

const BUYERS = 8;
const WORK_MS = 40;

async function bookAdvisory(slotId: number, buyerId: number): Promise<'won' | 'lost'> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Transaction-scoped advisory lock on a hash of the slot key; released automatically at COMMIT.
    await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`slot:${slotId}`]);
    const taken = await client.query(
      `SELECT 1 FROM bookings WHERE slot_id = $1 AND status IN ('held','confirmed')`,
      [slotId],
    );
    await sleep(WORK_MS);
    let outcome: 'won' | 'lost' = 'lost';
    if (taken.rowCount === 0) {
      await client.query(`INSERT INTO bookings (slot_id, buyer_id, status) VALUES ($1, $2, 'held')`, [slotId, buyerId]);
      outcome = 'won';
    }
    await client.query('COMMIT'); // ← advisory lock released here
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
  log(`${BUYERS} buyers race pg_advisory_xact_lock('slot:${slot}') …`);

  const t0 = Date.now();
  const results = await Promise.all(range(BUYERS).map((i) => bookAdvisory(slot, 400 + i)));
  const ms = Date.now() - t0;

  const won = results.filter((r) => r === 'won').length;
  const rows = await occupyingCount(slot);

  console.log(`\n  winners: ${won}   occupying rows: ${rows}   time: ${ms}ms (serialized, like s03)`);
  console.log(`
Feel:
  · identical guarantee to FOR UPDATE — one winner — but the lock was on a KEY, not a row. No slots
    row had to exist or be touched; the lock lived purely in Postgres' lock table and vanished at COMMIT.
  · use advisory locks for a critical section spanning several statements/tables that no single
    constraint can express; for THIS one-row invariant, s02's constraint is still the better tool.
  · both s03 and s04 queue. The constraint (s02) does not. That is the whole optimistic-vs-pessimistic
    trade, made of milliseconds you can see.`);
});
