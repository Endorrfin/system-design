/*
 * test-slot-race.ts — golden test for the pure slot-race engine (standard §4.5).
 * Auto-discovered by scripts/run-tests.ts. Assert / exit-nonzero style, no framework.
 *
 * The one thing this proves: the CHOICE OF STRATEGY, not luck, decides the outcome of the race.
 * Naive check-then-insert overbooks; a UNIQUE constraint (optimistic) and a lock (pessimistic) each
 * admit exactly one winner — deterministically, under every interleaving the model can produce.
 */
import {
  DEFAULT_CONFIG,
  STRATEGIES,
  allDone,
  counts,
  createState,
  isOverbooked,
  isPessimistic,
  runToEnd,
  step,
} from '../src/lib/slotRace';
import type { Config, State, Strategy } from '../src/lib/slotRace';

let failures = 0;
function ok(cond: boolean, msg: string): void {
  if (!cond) {
    failures += 1;
    console.error('  ✖ ' + msg);
  }
}

const cfg: Config = { ...DEFAULT_CONFIG };
const queuedCount = (s: State): number => s.bookers.filter((b) => b.phase === 'queued').length;

// ── 1 · Determinism: every strategy replays byte-identically ──────────────────────────────────────
for (const strat of STRATEGIES) {
  const a = runToEnd(createState(cfg, strat), cfg);
  const b = runToEnd(createState(cfg, strat), cfg);
  ok(JSON.stringify(a) === JSON.stringify(b), `${strat}: two runs are byte-identical`);
}

// ── 2 · naive check-then-insert OVERBOOKS: the TOCTOU bug is real and reproducible ────────────────
{
  const s = runToEnd(createState(cfg, 'naive'), cfg);
  const c = counts(s);
  ok(isOverbooked(s), 'naive: the slot ends OVERBOOKED (rows > 1)');
  ok(s.rows === cfg.bookers - 1, `naive: every buyer who read before the first commit wins a row (${cfg.bookers - 1})`);
  ok(c.won > 1, 'naive: more than one buyer believes they won (each got a confirmation)');
  ok(c.won + c.lost === cfg.bookers, 'naive: every buyer settled');
}

// ── 3 · Safe strategies admit EXACTLY ONE winner, one active row, never overbook ──────────────────
for (const strat of STRATEGIES.filter((s) => s !== 'naive')) {
  const s = runToEnd(createState(cfg, strat), cfg);
  const c = counts(s);
  ok(s.rows === 1, `${strat}: exactly one active booking row`);
  ok(!isOverbooked(s), `${strat}: never overbooked`);
  ok(c.won === 1, `${strat}: exactly one winner`);
  ok(c.lost === cfg.bookers - 1, `${strat}: the other ${cfg.bookers - 1} lose cleanly (offered neighbours)`);
  ok(s.ownerId === 0, `${strat}: the earliest buyer (B0) is the winner`);
}

// ── 4 · Optimistic vs pessimistic: the SAME outcome, a different mechanism ─────────────────────────
{
  // Optimistic (constraint): nobody ever blocks — the 'queued' phase never occurs; losers each do a
  // full confirm then hit the unique violation (wasted work, no waiting).
  let opt = createState(cfg, 'constraint');
  let everQueuedOpt = false;
  for (let i = 0; i < 60 && !allDone(opt); i++) {
    opt = step(opt, cfg);
    if (queuedCount(opt) > 0) everQueuedOpt = true;
  }
  ok(!everQueuedOpt, 'constraint (optimistic): no buyer ever sits blocked in a queue');

  // Pessimistic (for-update / advisory): buyers pile up behind one lock; the winner blocks them for the
  // whole hold window — the tail-latency trap M10's out-of-band hold exists to avoid.
  for (const strat of ['for-update', 'advisory'] as Strategy[]) {
    ok(isPessimistic(strat), `${strat}: classified pessimistic`);
    let s = createState(cfg, strat);
    let blockedWhileHolding = false;
    let maxQueued = 0;
    for (let i = 0; i < 60 && !allDone(s); i++) {
      s = step(s, cfg);
      maxQueued = Math.max(maxQueued, queuedCount(s));
      const holder = s.bookers.find((b) => b.id === s.lockHolder);
      if (queuedCount(s) > 0 && holder && holder.phase === 'holding') blockedWhileHolding = true;
    }
    ok(maxQueued > 0, `${strat}: buyers actually queue behind the lock (max queued ${maxQueued})`);
    ok(blockedWhileHolding, `${strat}: the winner blocks the queue while it holds the lock`);
  }
}

// ── 5 · Contention doesn't break safety: even a simultaneous stampede yields one winner ────────────
{
  const stampede: Config = { bookers: 8, arrivalGap: 0, holdTicks: 4 }; // all 8 arrive on the same tick
  const naive = runToEnd(createState(stampede, 'naive'), stampede);
  ok(naive.rows === stampede.bookers, 'stampede: naive overbooks ALL 8 (every read saw free at once)');
  for (const strat of STRATEGIES.filter((s) => s !== 'naive')) {
    const s = runToEnd(createState(stampede, strat), stampede);
    ok(s.rows === 1 && counts(s).won === 1, `stampede: ${strat} still admits exactly one winner`);
  }
}

// ── 6 · Conservation invariants across the whole run of every safe strategy ───────────────────────
for (const strat of STRATEGIES.filter((s) => s !== 'naive')) {
  let s = createState(cfg, strat);
  let prevOwner: number | null = null;
  for (let i = 0; i < 60 && !allDone(s); i++) {
    s = step(s, cfg);
    ok(s.rows <= 1, `${strat} tick ${s.tick}: active rows never exceed 1`);
    if (prevOwner !== null) ok(s.ownerId === prevOwner, `${strat} tick ${s.tick}: a decided winner never changes`);
    if (s.ownerId !== null) prevOwner = s.ownerId;
    if (isPessimistic(strat) && s.lockHolder !== null) {
      const activeHolders = s.bookers.filter((b) => b.id === s.lockHolder && (b.phase === 'reading' || b.phase === 'holding' || b.phase === 'committing'));
      ok(activeHolders.length === 1, `${strat} tick ${s.tick}: at most one buyer holds the lock`);
    }
  }
  ok(allDone(s), `${strat}: the run terminates (no buyer stuck)`);
}

if (failures > 0) {
  console.error(`\n✖ slot-race: ${failures} assertion(s) failed.`);
  process.exit(1);
}
console.log('✓ slot-race engine: naive overbooks; constraint/for-update/advisory each admit exactly one winner (optimistic vs blocking), conservation holds — all green.');
