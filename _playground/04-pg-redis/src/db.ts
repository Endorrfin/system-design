// Shared clients + helpers for the pg-redis booking stand.
//
// Client choice (verified 2026-07-16): node-postgres (`pg`) 8.22.x is the standard, pure-JS Postgres
// driver; `ioredis` 5.11.x is the standard Redis client. Both are dependency-light and arm64-agnostic.
// No ORM on purpose — the entire stand is about SEEING the raw SQL (ON CONFLICT, FOR UPDATE, advisory
// locks) that a query builder would hide. Postgres is the source of truth; Redis is only a cache here.

import pg from 'pg';
import Redis from 'ioredis';

export const PG_URL = process.env.PG_URL ?? 'postgres://booking:booking@localhost:5432/booking';
export const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379';

/** One pool for the whole stand. Concurrent bookers each check out their own connection → real races. */
export const pool = new pg.Pool({ connectionString: PG_URL, max: 20 });
export const redis = new Redis(REDIS_URL, { maxRetriesPerRequest: null, lazyConnect: false });

export const HOT_SLOT_TIME = '2026-07-18T12:00:00Z'; // "Saturday 12:00" — the one everyone wants

export const now = (): string => new Date().toISOString().slice(11, 23);
export const log = (msg: string): void => console.log(`[${now()}] ${msg}`);
export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
export const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);

/** The id of the hot slot (Saturday 12:00), created by 00-setup. */
export async function hotSlotId(): Promise<number> {
  const r = await pool.query<{ id: string }>('SELECT id FROM slots WHERE starts_at = $1', [HOT_SLOT_TIME]);
  if (r.rowCount === 0) throw new Error('hot slot missing — run `npm run setup` first');
  return Number(r.rows[0].id);
}

/** Reset the hot slot between scenarios so each run starts from a clean, comparable state. */
export async function clearBookings(slotId: number): Promise<void> {
  await pool.query('DELETE FROM bookings WHERE slot_id = $1', [slotId]);
}

/** How many OCCUPYING bookings (held or confirmed) sit on a slot right now. >1 means overbooked. */
export async function occupyingCount(slotId: number): Promise<number> {
  const r = await pool.query<{ n: string }>(
    `SELECT count(*)::int AS n FROM bookings WHERE slot_id = $1 AND status IN ('held','confirmed')`,
    [slotId],
  );
  return Number(r.rows[0].n);
}

export async function closeAll(): Promise<void> {
  await pool.end();
  redis.disconnect();
}

/** Wrap a scenario body so every script tears down its clients and surfaces errors identically. */
export function main(body: () => Promise<void>): void {
  body()
    .then(closeAll)
    .catch(async (err) => {
      console.error(err);
      await closeAll().catch(() => {});
      process.exit(1);
    });
}
