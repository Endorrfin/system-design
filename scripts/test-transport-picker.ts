/*
 * test-transport-picker.ts — golden test for the ★ M13 Transport Picker (standard §4.5).
 * // CHANGED (s7): rewritten against the shared compass engine (lib/transportCompass.ts) bound to the
 * core-4 candidate set (lib/transportPicker.ts). The s6 lessons this file keeps asserting, unchanged:
 * the four tasks resolve to the transports they actually chose, "a row" rules out every broker at the
 * very first question, "the full history" rules out both queues, ruled-out candidates sink below
 * in-the-running ones, replay is byte-identical, and every scenario has a strict winner.
 */
import {
  CORE_TRANSPORTS,
  QUESTION_ORDER,
  SCENARIOS,
  createState,
  evaluate,
  isComplete,
  runToEnd,
  step,
  topKey,
} from '../src/lib/transportPicker';
import type { Answers, CompassState, TransportKey } from '../src/lib/transportPicker';

let failures = 0;
function ok(cond: boolean, msg: string): void {
  if (!cond) {
    failures += 1;
    console.error('  ✖ ' + msg);
  }
}

const outIds = (s: CompassState): Set<TransportKey> =>
  new Set(s.ranked.filter((c) => c.outAt !== null).map((c) => c.key));

// ── 1 · Determinism: same answers replay byte-identically ─────────────────────────────────────────
for (const sc of SCENARIOS) {
  const a = runToEnd(createState(sc.answers));
  const b = runToEnd(createState(sc.answers));
  ok(JSON.stringify(a) === JSON.stringify(b), `${sc.id}: two runs are byte-identical`);
}

// ── 2 · Every question is applied exactly once, in order; step() terminates ───────────────────────
{
  let s = createState(SCENARIOS[0].answers);
  const seen: string[] = [];
  let guard = 0;
  while (!isComplete(s) && guard < 100) {
    s = step(s);
    if (s.lastQuestion) seen.push(s.lastQuestion);
    guard += 1;
  }
  ok(isComplete(s), 'step: reaches completion');
  ok(s.step === QUESTION_ORDER.length, `step: applied all ${QUESTION_ORDER.length} questions`);
  ok(JSON.stringify(seen) === JSON.stringify(QUESTION_ORDER), 'step: questions applied in the declared order, once each');
  ok(JSON.stringify(step(s)) === JSON.stringify(s), 'step: a completed state is a fixed point');
}

// ── 3 · The four tasks land on the transport they actually chose ──────────────────────────────────
for (const sc of SCENARIOS) {
  const got = topKey(sc.answers, CORE_TRANSPORTS);
  ok(got === sc.expectedTop, `${sc.id}: top pick is ${sc.expectedTop} (got ${got})`);
}

// ── 4 · Hard constraint — "the message is a row" rules out EVERY broker, PG+Redis wins ────────────
{
  const rowAnswers = SCENARIOS[2].answers; // task3-booking
  const s = runToEnd(createState(rowAnswers));
  const out = outIds(s);
  for (const b of ['bullmq', 'rabbitmq', 'kafka'] as TransportKey[]) {
    ok(out.has(b), `row: ${b} is ruled out`);
  }
  ok(!out.has('pg-redis'), 'row: pg-redis stays in the running');
  ok(topKey(rowAnswers, CORE_TRANSPORTS) === 'pg-redis', 'row: pg-redis is the pick');
  // ruled out at the very first question — the message's meaning decides before anything else
  for (const c of s.ranked) {
    if (c.key !== 'pg-redis') ok(c.outAt === 'message', `row: ${c.key} ruled out at the "message" question`);
  }
}

// ── 5 · Hard constraint — "the full history" rules out BOTH queues, never the log ─────────────────
{
  const replayAnswers = SCENARIOS[1].answers; // task2-qc-log
  const s = runToEnd(createState(replayAnswers));
  const out = outIds(s);
  ok(out.has('bullmq'), 'full history: bullmq is ruled out (a queue cannot replay)');
  ok(out.has('rabbitmq'), 'full history: rabbitmq is ruled out (delivers-and-forgets)');
  ok(!out.has('kafka'), 'full history: kafka stays in (retention is the replay window)');
  ok(topKey(replayAnswers, CORE_TRANSPORTS) === 'kafka', 'full history: kafka is the pick');
}

// ── 6 · Kafka is never #1 when heavy per-message control is required ──────────────────────────────
{
  const controlAnswers: Answers = {
    message: 'work',
    history: 'no',
    control: 'heavy',
    consumers: 'one-of-n',
    ordering: 'none',
    failure: 'duplicate',
    throughput: 'thousands',
    ops: 'minimal',
  };
  ok(topKey(controlAnswers, CORE_TRANSPORTS) !== 'kafka', 'heavy control: the log is not the pick');
  const kafka = evaluate(controlAnswers, CORE_TRANSPORTS).find((c) => c.key === 'kafka')!;
  ok(
    kafka.reasons.some((r) => r.question === 'control' && r.delta < 0),
    'heavy control: kafka is penalised for having no per-message delay/priority',
  );
}

// ── 7 · Ruled-out candidates ALWAYS rank below in-the-running ones; ranking is a permutation ──────
for (const sc of SCENARIOS) {
  const order = runToEnd(createState(sc.answers)).ranked;
  let sawOut = false;
  for (const c of order) {
    if (c.outAt !== null) sawOut = true;
    else ok(!sawOut, `${sc.id}: no in-running candidate appears below a ruled-out one (${c.key})`);
  }
  ok(order.length === CORE_TRANSPORTS.length, `${sc.id}: ranking includes every candidate`);
  ok(new Set(order.map((c) => c.key)).size === CORE_TRANSPORTS.length, `${sc.id}: no candidate duplicated/dropped`);
}

// ── 8 · Every scenario has a STRICT winner (no top tie) — the tool gives one answer ───────────────
for (const sc of SCENARIOS) {
  const [first, second] = runToEnd(createState(sc.answers)).ranked;
  ok(first.outAt === null, `${sc.id}: the winner is not itself ruled out`);
  ok(first.raw > second.raw || second.outAt !== null, `${sc.id}: a strict top pick (no tie at #1)`);
}

if (failures > 0) {
  console.error(`\n✖ transport-picker: ${failures} assertion(s) failed.`);
  process.exit(1);
}
console.log(
  '✓ transport-picker (M13, core 4 on the compass brain): four tasks resolve to BullMQ/Kafka/PG+Redis/RabbitMQ; a row rules out every broker, the full history rules out both queues; ruled-out sink last; strict winners — all green.',
);
