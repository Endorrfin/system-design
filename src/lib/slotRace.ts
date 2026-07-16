/*
 * slotRace.ts — pure, deterministic engine behind the ★ slot-race sim (M9).
 *
 * One HOT slot (Saturday 12:00), several buyers pressing it at once — Task 3's core difficulty.
 * The engine makes one idea physical: under contention, *where* you decide "is it free?" is the whole
 * design. Four strategies read the exact same race and end very differently:
 *
 *   · naive  (check-then-insert): every buyer SELECTs "no active booking?" (all see free, because a
 *     row only appears at COMMIT), waits out the confirm window, then INSERTs. Nothing serializes the
 *     gap between check and insert (TOCTOU), so N buyers write N rows → the slot is OVERBOOKED. The bug.
 *   · constraint (optimistic): a UNIQUE index on the active booking is the single place that can say
 *     "no" atomically. Buyers race their INSERT … ON CONFLICT in parallel; the first to commit wins,
 *     the rest get a unique-violation → "slot just taken, here are neighbours". Exactly one row. Never
 *     blocks. This is the RECOMMENDED answer (consistency > availability, confirm ≤ 1 s).
 *   · for-update / advisory (pessimistic): serialize the critical section with a lock (a row lock via
 *     SELECT … FOR UPDATE, or an app-chosen key via pg_advisory_xact_lock). Also exactly one winner —
 *     but buyers queue, and if the confirm/hold runs INSIDE the lock the winner blocks everyone for the
 *     whole window. That tail-latency trap is exactly what M10's out-of-band hold (TTL, not a DB lock)
 *     exists to avoid.
 *
 * No randomness: buyers arrive on a fixed cadence (arrival = 1 + i·arrivalGap) and every phase is
 * tick-driven, so each run is byte-identical (golden-testable, reduced-motion friendly). The knob that
 * makes the race real is holdTicks > arrivalGap: buyers overlap inside each other's confirm window.
 */

export type Strategy = 'naive' | 'constraint' | 'for-update' | 'advisory';

export const STRATEGIES: Strategy[] = ['naive', 'constraint', 'for-update', 'advisory'];

/** Optimistic strategies race in parallel and resolve at commit; pessimistic ones serialize on a lock. */
export function isPessimistic(s: Strategy): boolean {
  return s === 'for-update' || s === 'advisory';
}

/** The lock a pessimistic strategy takes — a real, teachable distinction (row that must exist vs any key). */
export function lockLabel(s: Strategy): string {
  if (s === 'for-update') return 'SELECT … FOR UPDATE (row lock)';
  if (s === 'advisory') return 'pg_advisory_xact_lock(slot) (key lock)';
  return '';
}

export type Phase =
  | 'incoming' // arrived on the page, not yet acting (tick < arrival)
  | 'queued' // pessimistic only: waiting to enter the locked critical section
  | 'reading' // in the DB: "is this slot free?" (the check)
  | 'holding' // confirming details — the window a duplicate sneaks through / the hold
  | 'committing' // attempting the INSERT
  | 'won' // holds the confirmed booking
  | 'lost'; // slot was taken → offered neighbouring slots

export type Booker = {
  id: number;
  arrival: number; // tick this buyer starts
  phase: Phase;
  /** What the buyer's SELECT observed (`true` = looked free). Naive commits on this stale read. */
  sawFree: boolean;
  /** Ticks left in the timed hold/confirm window. */
  timer: number;
  /** Tick this buyer reached a terminal phase (won/lost) — used for the latency read-out. */
  finishedAt: number | null;
};

export type Config = {
  /** Concurrent buyers on the ONE hot slot. */
  bookers: number;
  /** Ticks between arrivals. Race exists because holdTicks > arrivalGap (buyers overlap). */
  arrivalGap: number;
  /** The confirm/hold window in ticks — the TOCTOU gap for naive, the lock-hold for pessimistic. */
  holdTicks: number;
};

export const DEFAULT_CONFIG: Config = { bookers: 6, arrivalGap: 1, holdTicks: 3 };

export type State = {
  tick: number;
  strategy: Strategy;
  /** The authoritative winner id — what the UNIQUE constraint / lock decided. `null` until someone wins. */
  ownerId: number | null;
  /** Committed ACTIVE booking rows on the slot. 1 = correct; > 1 = OVERBOOK (only naive can do this). */
  rows: number;
  /** Pessimistic critical-section holder (id), or `null` when the lock is free. */
  lockHolder: number | null;
  bookers: Booker[];
  /** One-line narration for the ARIA live region. */
  lastEvent: string;
};

function makeBookers(cfg: Config): Booker[] {
  const out: Booker[] = [];
  for (let i = 0; i < cfg.bookers; i++) {
    out.push({ id: i, arrival: 1 + i * cfg.arrivalGap, phase: 'incoming', sawFree: false, timer: 0, finishedAt: null });
  }
  return out;
}

export function createState(cfg: Config, strategy: Strategy): State {
  return {
    tick: 0,
    strategy,
    ownerId: null,
    rows: 0,
    lockHolder: null,
    bookers: makeBookers(cfg),
    lastEvent:
      strategy === 'naive'
        ? 'naive check-then-insert · nothing guards the gap between SELECT and INSERT'
        : strategy === 'constraint'
          ? 'UNIQUE(active booking) · optimistic — first commit wins, the rest get a conflict'
          : `${lockLabel(strategy)} · pessimistic — buyers serialize through one lock`,
  };
}

function cloneBooker(b: Booker): Booker {
  return { ...b };
}

const label = (id: number): string => `B${id}`;

/** Buyers still able to act (not yet won/lost). */
export function activeBookers(s: State): Booker[] {
  return s.bookers.filter((b) => b.phase !== 'won' && b.phase !== 'lost');
}

export function counts(s: State): { won: number; lost: number; inflight: number } {
  let won = 0;
  let lost = 0;
  for (const b of s.bookers) {
    if (b.phase === 'won') won += 1;
    else if (b.phase === 'lost') lost += 1;
  }
  return { won, lost, inflight: s.bookers.length - won - lost };
}

export function isOverbooked(s: State): boolean {
  return s.rows > 1;
}

export function allDone(s: State): boolean {
  return s.bookers.every((b) => b.phase === 'won' || b.phase === 'lost');
}

/**
 * Advance one tick. Pure: the next state depends only on `prev` and its embedded config-derived arrivals.
 * Buyers are processed in id order (a deterministic tie-break), which is the only ordering the model needs.
 */
export function step(prev: State, cfg: Config): State {
  const tick = prev.tick + 1;
  const bookers = prev.bookers.map(cloneBooker);
  let { ownerId, rows, lockHolder } = prev;
  let lastEvent = prev.lastEvent;

  const pessimistic = isPessimistic(prev.strategy);

  // 1 · Arrivals: incoming → (queued | reading). Optimistic buyers start reading immediately; pessimistic
  //     buyers join the lock queue and only read once they hold the lock (step 2).
  for (const b of bookers) {
    if (b.phase === 'incoming' && tick >= b.arrival) {
      if (pessimistic) {
        b.phase = 'queued';
      } else {
        b.phase = 'reading';
        b.sawFree = rows === 0; // the SELECT: no active booking row is visible yet → looks free to everyone
      }
    }
  }

  // 2 · Pessimistic lock hand-off: if the lock is free, the lowest-id queued buyer enters the section.
  if (pessimistic && lockHolder === null) {
    const next = bookers.filter((b) => b.phase === 'queued').sort((a, b) => a.id - b.id)[0];
    if (next) {
      lockHolder = next.id;
      next.phase = 'reading';
      next.sawFree = rows === 0;
    }
  }

  // 3 · Drive each acting buyer one phase forward.
  for (const b of bookers) {
    if (pessimistic && b.phase !== 'incoming' && b.phase !== 'queued' && b.id !== lockHolder) {
      continue; // only the lock holder may progress in a pessimistic run
    }

    if (b.phase === 'reading') {
      if (pessimistic && ownerId !== null) {
        // Holding the lock, the buyer sees the slot is already taken — lose instantly, release the lock.
        b.phase = 'lost';
        b.finishedAt = tick;
        lockHolder = null;
        lastEvent = `${label(b.id)} took the lock, saw the slot already booked → offered neighbours`;
      } else {
        b.phase = 'holding';
        b.timer = cfg.holdTicks;
      }
    } else if (b.phase === 'holding') {
      b.timer -= 1;
      if (b.timer <= 0) b.phase = 'committing';
    } else if (b.phase === 'committing') {
      if (prev.strategy === 'naive') {
        // No constraint stands in the way: the stale "it was free" read becomes a row. Duplicates pile up.
        if (b.sawFree) {
          rows += 1;
          b.phase = 'won';
          b.finishedAt = tick;
          if (ownerId === null) ownerId = b.id;
          lastEvent =
            rows > 1
              ? `${label(b.id)} INSERTed on a stale read — slot now holds ${rows} bookings (OVERBOOKED)`
              : `${label(b.id)} INSERTed the booking`;
        } else {
          b.phase = 'lost';
          b.finishedAt = tick;
        }
      } else if (ownerId === null) {
        // First writer through the gate: the constraint/lock admits exactly one active row.
        ownerId = b.id;
        rows = 1;
        b.phase = 'won';
        b.finishedAt = tick;
        if (pessimistic) lockHolder = null;
        lastEvent = `${label(b.id)} won the slot — exactly one active row committed`;
      } else {
        // Someone already holds it → unique violation (optimistic) or taken-row (pessimistic): lose cleanly.
        b.phase = 'lost';
        b.finishedAt = tick;
        if (pessimistic) lockHolder = null;
        lastEvent = `${label(b.id)} hit the unique constraint → "slot just taken, here are neighbours"`;
      }
    }
  }

  return { tick, strategy: prev.strategy, ownerId, rows, lockHolder, bookers, lastEvent };
}

/** Run n ticks (tests/autoplay). */
export function run(state: State, cfg: Config, ticks: number): State {
  let s = state;
  for (let i = 0; i < ticks; i++) s = step(s, cfg);
  return s;
}

/** Run until every buyer is settled (bounded, so a bug can never hang the caller). */
export function runToEnd(state: State, cfg: Config, maxTicks = 500): State {
  let s = state;
  let i = 0;
  while (!allDone(s) && i < maxTicks) {
    s = step(s, cfg);
    i += 1;
  }
  return s;
}
