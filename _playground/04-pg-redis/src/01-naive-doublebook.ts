// SCENARIO 01 — naive check-then-insert OVERBOOKS (guide M9 §2).
//
// The bug everyone writes first: SELECT "is it free?", then INSERT. Between the check and the write,
// the world changes (TOCTOU). We widen that window with a small sleep so the race is reproducible, but
// it is a REAL race — N buyers on N pooled connections, READ COMMITTED, no constraint standing guard.
//
// Run: npm run s01     (needs: npm run up && npm run setup)

import { clearBookings, hotSlotId, log, main, occupyingCount, pool, range, sleep } from './db';

const BUYERS = 8;
const TOCTOU_MS = 60; // the check-to-insert gap; make it 0 and the race gets rarer, not safer

async function bookNaive(slotId: number, buyerId: number): Promise<'inserted' | 'saw-taken'> {
  const client = await pool.connect();
  try {
    const taken = await client.query(
      `SELECT 1 FROM bookings WHERE slot_id = $1 AND status IN ('held','confirmed')`,
      [slotId],
    );
    await sleep(TOCTOU_MS); // ← every racer parks here having seen "free"; then all of them INSERT
    if (taken.rowCount === 0) {
      await client.query(`INSERT INTO bookings (slot_id, buyer_id, status) VALUES ($1, $2, 'held')`, [slotId, buyerId]);
      return 'inserted';
    }
    return 'saw-taken';
  } finally {
    client.release();
  }
}

main(async () => {
  const slot = await hotSlotId();
  await clearBookings(slot);
  log(`${BUYERS} buyers hit slot ${slot} at once with check-then-insert (TOCTOU gap ${TOCTOU_MS}ms) …`);

  const results = await Promise.all(range(BUYERS).map((i) => bookNaive(slot, 100 + i)));
  const inserted = results.filter((r) => r === 'inserted').length;
  const rows = await occupyingCount(slot);

  console.log(`\n  buyers who INSERTed: ${inserted} / ${BUYERS}`);
  console.log(`  OCCUPYING rows now on the slot: ${rows}  ${rows > 1 ? '← OVERBOOKED ✗' : ''}`);
  console.log(`
Feel:
  · every buyer's SELECT saw an empty slot (nobody had committed yet), so every buyer INSERTed —
    the slot now holds ${rows} bookings. ${rows} people, one 15-minute window.
  · a transaction would NOT save you: at READ COMMITTED the SELECT locks nothing; at REPEATABLE READ
    the two inserts touch different rows and never conflict. Only SERIALIZABLE aborts one (+ retries).
  · the fix is not "lock harder in Node" — it is to move the decision into the database. See s02.`);
});
