// SETUP — the whole schema of Task 3 in one file (guide M9 §1).
//
// The invariant "one slot, one buyer" is NOT enforced in code anywhere in this stand — it lives in
// exactly one line of DDL: a PARTIAL UNIQUE INDEX over occupying bookings. Everything else (holds,
// cancellations, no-shows, the free-slot list) is defined relative to that one rule.
//
// Run: npm run setup     (needs: npm run up)

import { HOT_SLOT_TIME, log, main, pool } from './db';

main(async () => {
  log('creating schema (stores · windows · slots · bookings) …');
  await pool.query(`
    DROP TABLE IF EXISTS bookings, slots, windows, stores CASCADE;

    CREATE TABLE stores  (id bigserial PRIMARY KEY, name text NOT NULL);
    CREATE TABLE windows (id bigserial PRIMARY KEY, store_id bigint NOT NULL REFERENCES stores(id), name text NOT NULL);

    -- Availability rows the store admin generates. Immutable; a booking points at one.
    CREATE TABLE slots (
      id         bigserial PRIMARY KEY,
      window_id  bigint      NOT NULL REFERENCES windows(id),
      starts_at  timestamptz NOT NULL,
      UNIQUE (window_id, starts_at)
    );
    CREATE INDEX slots_window_starts ON slots (window_id, starts_at);

    CREATE TABLE bookings (
      id         bigserial PRIMARY KEY,
      slot_id    bigint      NOT NULL REFERENCES slots(id),
      buyer_id   bigint      NOT NULL,
      status     text        NOT NULL DEFAULT 'held',   -- held → confirmed | cancelled | expired | no_show | completed
      expires_at timestamptz,                            -- set while status='held'
      created_at timestamptz NOT NULL DEFAULT now()
    );

    -- ★ THE invariant, in one line: at most one OCCUPYING (held/confirmed) booking per slot.
    -- Partial, so cancelled / expired / no_show rows do NOT keep the slot occupied.
    CREATE UNIQUE INDEX one_occupying_booking_per_slot
      ON bookings (slot_id)
      WHERE status IN ('held','confirmed');
  `);

  log('seeding one store, one window, a handful of 15-min slots incl. the hot Saturday 12:00 …');
  await pool.query(
    `
    WITH s AS (INSERT INTO stores (name) VALUES ('Central') RETURNING id),
         w AS (INSERT INTO windows (store_id, name) SELECT id, 'Pickup #1' FROM s RETURNING id)
    INSERT INTO slots (window_id, starts_at)
    SELECT w.id, ts
    FROM w, generate_series($1::timestamptz - interval '30 min', $1::timestamptz + interval '30 min', interval '15 min') AS ts;
  `,
    [HOT_SLOT_TIME],
  );

  const r = await pool.query<{ n: string }>('SELECT count(*)::int AS n FROM slots');
  log(`done — ${r.rows[0].n} slots created; hot slot = ${HOT_SLOT_TIME}.`);
  console.log('\nNext: npm run s01 (naive → overbook) · s02 (constraint) · s03 (for-update) · s04 (advisory) · s05 (hold TTL).');
});
