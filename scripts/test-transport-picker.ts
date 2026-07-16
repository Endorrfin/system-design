/*
 * test-transport-picker.ts — golden test for the pure transport-picker engine (standard §4.5).
 * Auto-discovered by scripts/run-tests.ts. Assert / exit-nonzero style, no framework.
 *
 * The one thing this proves: the RANKING follows the meaning of the message, deterministically — the
 * four canonical task-scenarios each resolve to the transport that task actually chose, hard
 * constraints DISQUALIFY (a row rules out every broker; a replay clause rules out both queues), and
 * ruled-out candidates always sink below the ones still in the running.
 */
import {
  AXES,
  SCENARIOS,
  TRANSPORTS,
  createState,
  isComplete,
  ranked,
  runToEnd,
  step,
  topPick,
} from '../src/lib/transportPicker';
import type { PickState, Requirements, Transport } from '../src/lib/transportPicker';

let failures = 0;
function ok(cond: boolean, msg: string): void {
  if (!cond) {
    failures += 1;
    console.error('  ✖ ' + msg);
  }
}

const outIds = (s: PickState): Set<Transport> =>
  new Set(s.candidates.filter((c) => c.outAt !== null).map((c) => c.id));

// ── 1 · Determinism: same requirements replay byte-identically ────────────────────────────────────
for (const sc of SCENARIOS) {
  const a = runToEnd(createState(sc.reqs));
  const b = runToEnd(createState(sc.reqs));
  ok(JSON.stringify(a) === JSON.stringify(b), `${sc.id}: two runs are byte-identical`);
}

// ── 2 · Every axis is applied exactly once, in order; step() terminates ───────────────────────────
{
  let s = createState(SCENARIOS[0].reqs);
  const seen: string[] = [];
  let guard = 0;
  while (!isComplete(s) && guard < 100) {
    s = step(s);
    if (s.lastAxis) seen.push(s.lastAxis);
    guard += 1;
  }
  ok(isComplete(s), 'step: reaches completion');
  ok(s.step === AXES.length, `step: applied all ${AXES.length} axes`);
  ok(JSON.stringify(seen) === JSON.stringify(AXES), 'step: axes applied in the declared order, once each');
  ok(JSON.stringify(step(s)) === JSON.stringify(s), 'step: a completed state is a fixed point');
}

// ── 3 · The four tasks land on the transport they actually chose ──────────────────────────────────
for (const sc of SCENARIOS) {
  const s = runToEnd(createState(sc.reqs));
  ok(topPick(s) === sc.expectedTop, `${sc.id}: top pick is ${sc.expectedTop} (got ${topPick(s)})`);
}

// ── 4 · Hard constraint — "the message is a row" rules out EVERY broker, PG+Redis wins ────────────
{
  const rowReqs: Requirements = { ...SCENARIOS[2].reqs, messageIs: 'row' };
  const s = runToEnd(createState(rowReqs));
  const out = outIds(s);
  for (const b of ['bullmq', 'rabbitmq', 'kafka'] as Transport[]) {
    ok(out.has(b), `row: ${b} is ruled out`);
  }
  ok(!out.has('pg-redis'), 'row: pg-redis stays in the running');
  ok(topPick(s) === 'pg-redis', 'row: pg-redis is the pick');
  // and it is ruled out at the very first axis — the message's meaning decides before anything else
  for (const c of s.candidates) {
    if (c.id !== 'pg-redis') ok(c.outAt === 'message-is', `row: ${c.id} ruled out at message-is`);
  }
}

// ── 5 · Hard constraint — "must replay" rules out BOTH queues, never the log ──────────────────────
{
  const replayReqs: Requirements = { ...SCENARIOS[1].reqs, messageIs: 'event', replay: true };
  const s = runToEnd(createState(replayReqs));
  const out = outIds(s);
  ok(out.has('bullmq'), 'replay: bullmq is ruled out (a queue cannot replay)');
  ok(out.has('rabbitmq'), 'replay: rabbitmq is ruled out (delivers-and-forgets)');
  ok(!out.has('kafka'), 'replay: kafka stays in (retention is the replay window)');
  ok(topPick(s) === 'kafka', 'replay: kafka is the pick');
}

// ── 6 · Kafka is never #1 when per-message delay/priority is required (unless everything else is out)
{
  // A work queue that needs per-message control, no replay → Kafka must lose to a queue.
  const controlReqs: Requirements = {
    messageIs: 'work',
    replay: false,
    perMessageControl: true,
    consumers: 'one-of-n',
    ordering: 'none',
    worseError: 'duplicate',
    scale: 'high',
    stack: 'node-redis',
  };
  const s = runToEnd(createState(controlReqs));
  ok(topPick(s) !== 'kafka', 'per-message control: the log is not the pick');
  const kafka = s.candidates.find((c) => c.id === 'kafka')!;
  ok(
    kafka.reasons.some((r) => r.axis === 'per-message-control' && r.delta < 0),
    'per-message control: kafka is penalised for having no per-message delay/priority',
  );
}

// ── 7 · Ruled-out candidates ALWAYS rank below in-the-running ones ─────────────────────────────────
for (const sc of SCENARIOS) {
  const order = ranked(runToEnd(createState(sc.reqs)));
  let sawOut = false;
  for (const c of order) {
    if (c.outAt !== null) sawOut = true;
    else ok(!sawOut, `${sc.id}: no in-running candidate appears below a ruled-out one (${c.id})`);
  }
  // ranking is a permutation of all four transports
  ok(order.length === TRANSPORTS.length, `${sc.id}: ranking includes every candidate`);
  ok(new Set(order.map((c) => c.id)).size === TRANSPORTS.length, `${sc.id}: no candidate duplicated/dropped`);
}

// ── 8 · Every scenario has a STRICT winner (no top tie) — the tool gives one answer ───────────────
for (const sc of SCENARIOS) {
  const order = ranked(runToEnd(createState(sc.reqs)));
  const [first, second] = order;
  const firstEliminated = first.outAt !== null;
  ok(!firstEliminated, `${sc.id}: the winner is not itself ruled out`);
  ok(first.score > second.score || second.outAt !== null, `${sc.id}: a strict top pick (no tie at #1)`);
}

if (failures > 0) {
  console.error(`\n✖ transport-picker: ${failures} assertion(s) failed.`);
  process.exit(1);
}
console.log(
  '✓ transport-picker engine: four tasks resolve to BullMQ/Kafka/PG+Redis/RabbitMQ; a row rules out every broker, a replay clause rules out both queues; ruled-out sink last; strict winners — all green.',
);
