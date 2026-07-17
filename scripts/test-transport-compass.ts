/*
 * test-transport-compass.ts — golden test for the Transport Compass engine (standard §4.5).
 * // CHANGED (s7): new — TRANSPORT-COMPASS-SPEC §10, the full plan:
 * determinism · archetype→winner table · hard-veto correctness · coverage (no dead candidate) ·
 * data integrity · flip accuracy · clamp/sink properties · deep-link round-trip · step-prefix identity ·
 * modifiers. Auto-discovered by scripts/run-tests.ts. Assert / exit-nonzero style, no framework.
 */
import {
  ALL_TRANSPORTS,
  ARCHETYPES,
  CAP_AXES,
  CLOSE_GAP,
  DISQUALIFIERS,
  QUESTIONS,
  QUESTION_ORDER,
  answeredCount,
  createState,
  decodeAnswers,
  encodeAnswers,
  evaluate,
  findFlip,
  isComplete,
  runToEnd,
  step,
  topKey,
  verdictOf,
} from '../src/lib/transportCompass';
import type { Answers, TransportKey } from '../src/lib/transportCompass';
import { PROFILES, getProfile } from '../src/data/transportProfiles';

let failures = 0;
function ok(cond: boolean, msg: string): void {
  if (!cond) {
    failures += 1;
    console.error('  ✖ ' + msg);
  }
}

// ── 1 · Determinism: same answers → byte-identical evaluation and step-replay ─────────────────────
for (const a of ARCHETYPES) {
  const x = evaluate(a.answers);
  const y = evaluate(a.answers);
  ok(JSON.stringify(x) === JSON.stringify(y), `${a.id}: two evaluations are byte-identical`);
  const s1 = runToEnd(createState(a.answers));
  const s2 = runToEnd(createState(a.answers));
  ok(JSON.stringify(s1) === JSON.stringify(s2), `${a.id}: two step-replays are byte-identical`);
}

// ── 2 · Step machine: prefix identity, order, fixed point ─────────────────────────────────────────
{
  const a = ARCHETYPES[0].answers;
  let s = createState(a);
  const seen: string[] = [];
  let guard = 0;
  while (!isComplete(s) && guard < 100) {
    s = step(s);
    if (s.lastQuestion) seen.push(s.lastQuestion);
    // the reveal is literally prefix evaluation — assert the identity at every step
    ok(
      JSON.stringify(s.ranked) === JSON.stringify(evaluate(a, ALL_TRANSPORTS, s.step)),
      `step ${s.step}: ranked == evaluate(prefix ${s.step})`,
    );
    guard += 1;
  }
  ok(isComplete(s) && s.step === QUESTION_ORDER.length, 'step: reaches completion in 8 steps');
  ok(JSON.stringify(seen) === JSON.stringify(QUESTION_ORDER), 'step: questions applied in declared order, once each');
  ok(JSON.stringify(step(s)) === JSON.stringify(s), 'step: a completed state is a fixed point');
}

// ── 3 · Archetype → expected winner (the SPEC §10 table, extended to cover all 8 candidates) ──────
for (const a of ARCHETYPES) {
  const got = topKey(a.answers);
  ok(got === a.expectedTop, `${a.id}: top pick is ${a.expectedTop} (got ${got})`);
}

// ── 4 · Coverage — no dead candidate: every one of the 8 wins at least one archetype ──────────────
{
  const winners = new Set(ARCHETYPES.map((a) => topKey(a.answers)));
  for (const k of ALL_TRANSPORTS) ok(winners.has(k), `coverage: ${k} wins at least one archetype`);
}

// ── 5 · Hard vetoes ────────────────────────────────────────────────────────────────────────────────
{
  // "a row that must not conflict" rules out every non-database shape, at the FIRST question
  const rowAnswers = ARCHETYPES.find((a) => a.id === 'reservation')!.answers;
  const ranked = evaluate(rowAnswers);
  for (const c of ranked) {
    if (c.profile.shape === 'database') {
      ok(c.outAt === null, `row: ${c.key} (database) stays in the running`);
    } else {
      ok(c.outAt === 'message', `row: ${c.key} is ruled out at the first question`);
    }
  }
  ok(topKey(rowAnswers) === 'pg-redis', 'row: pg-redis is the pick');

  // "the full history" rules out both queues (consumed = gone) — never the log
  const fullAnswers = ARCHETYPES.find((a) => a.id === 'audit-stream')!.answers;
  const out = new Set(evaluate(fullAnswers).filter((c) => c.outAt !== null).map((c) => c.key));
  ok(out.has('bullmq'), 'full history: bullmq is ruled out (a queue cannot replay)');
  ok(out.has('rabbitmq'), 'full history: rabbitmq is ruled out (delivers-and-forgets)');
  for (const k of ['kafka', 'nats-jetstream', 'redis-streams', 'pg-redis'] as TransportKey[]) {
    ok(!out.has(k), `full history: ${k} stays in the running`);
  }
  // no work-queue-shaped candidate may WIN a full-history workload
  const winner = getProfile(topKey(fullAnswers));
  ok(winner.shape !== 'work-queue', 'full history: no work-queue shape wins');

  // "a long-running process" — the workflow shape is present, favored and penalizes raw transports
  const lr = ARCHETYPES.find((a) => a.id === 'long-running')!.answers;
  const lrRanked = evaluate(lr);
  ok(lrRanked[0].key === 'temporal', 'long-running: temporal is the pick');
  const kafkaLr = lrRanked.find((c) => c.key === 'kafka')!;
  ok(
    kafkaLr.reasons.some((r) => r.question === 'message' && r.delta < 0),
    'long-running: a raw log is explicitly penalised with a reason',
  );
}

// ── 6 · Kafka is never #1 when heavy per-message control is required (and carries the reason) ─────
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
  ok(topKey(controlAnswers) !== 'kafka', 'heavy control: the log is not the pick');
  const kafka = evaluate(controlAnswers).find((c) => c.key === 'kafka')!;
  ok(
    kafka.reasons.some((r) => r.question === 'control' && r.delta < 0),
    'heavy control: kafka is penalised for having no per-message delay/priority',
  );
}

// ── 7 · Data integrity: profiles, questions, archetypes, disqualifiers ────────────────────────────
{
  ok(PROFILES.length === 8, `exactly 8 candidates (got ${PROFILES.length})`);
  ok(QUESTIONS.length === 8, `exactly 8 questions (got ${QUESTIONS.length})`);
  ok(CAP_AXES.length === 8, `exactly 8 axes (got ${CAP_AXES.length})`);

  const keySet = new Set<string>();
  for (const p of PROFILES) {
    ok(!keySet.has(p.key), `profile key ${p.key} unique`);
    keySet.add(p.key);
    for (const axis of CAP_AXES) {
      const v = p.axes[axis];
      ok(typeof v === 'number' && v >= 0 && v <= 1, `${p.key}.axes.${axis} ∈ [0,1]`);
      ok(!!p.cells[axis]?.en?.trim() && !!p.cells[axis]?.uk?.trim(), `${p.key}.cells.${axis} bilingual`);
    }
    ok(!!p.whenNot.en.trim() && !!p.whenNot.uk.trim(), `${p.key}.whenNot bilingual`);
    ok(!!p.identity.en.trim() && !!p.identity.uk.trim(), `${p.key}.identity bilingual`);
    ok(p.links.length > 0, `${p.key} has at least one guide deep-link`);
  }

  for (const q of QUESTIONS) {
    const optIds = new Set<string>();
    for (const o of q.options) {
      ok(!optIds.has(o.id), `${q.id}/${o.id} option id unique`);
      optIds.add(o.id);
      for (const [axis, v] of Object.entries(o.targets ?? {})) {
        ok((CAP_AXES as string[]).includes(axis), `${q.id}/${o.id} targets a real axis (${axis})`);
        ok(typeof v === 'number' && v >= 0 && v <= 1, `${q.id}/${o.id} target ${axis} ∈ [0,1]`);
      }
      for (const adj of o.adjust ?? []) {
        ok(keySet.has(adj.key), `${q.id}/${o.id} adjustment key exists (${adj.key})`);
        ok(!!adj.text.en.trim() && !!adj.text.uk.trim(), `${q.id}/${o.id}→${adj.key} reason bilingual`);
        ok(adj.delta !== 0, `${q.id}/${o.id}→${adj.key} delta is not 0 (a reason must move the score)`);
      }
    }
  }

  for (const a of ARCHETYPES) {
    ok(answeredCount(a.answers) === QUESTION_ORDER.length, `${a.id}: answers all 8 questions`);
    for (const [qid, oid] of Object.entries(a.answers)) {
      const q = QUESTIONS.find((x) => x.id === qid);
      ok(!!q?.options.some((o) => o.id === oid), `${a.id}: ${qid}=${oid} is a real option`);
    }
  }

  for (const d of DISQUALIFIERS) {
    const q = QUESTIONS.find((x) => x.id === d.question);
    ok(!!q?.options.some((o) => o.id === d.option), `disqualifier anchors to a real option (${d.question}/${d.option})`);
  }
}

// ── 8 · Flip accuracy: the reported "what would flip this" actually changes the #1 ────────────────
for (const a of ARCHETYPES) {
  const flip = findFlip(a.answers);
  const before = topKey(a.answers);
  if (flip) {
    const after = topKey({ ...a.answers, [flip.question]: flip.toOption });
    ok(after !== before, `${a.id}: applying the flip changes the winner`);
    ok(after === flip.newWinner, `${a.id}: flip reports the true new winner (${flip.newWinner} vs ${after})`);
  } else {
    // robust verdict — verify by exhaustion that no single change flips it
    let flips = false;
    for (const q of QUESTIONS) {
      for (const o of q.options) {
        if (a.answers[q.id] === o.id) continue;
        if (topKey({ ...a.answers, [q.id]: o.id }) !== before) flips = true;
      }
    }
    ok(!flips, `${a.id}: null flip really means no single change flips the winner`);
  }
}

// ── 9 · Ranking properties: clamp, permutation, disqualified sink last, strict winners ────────────
for (const a of ARCHETYPES) {
  const ranked = evaluate(a.answers);
  ok(ranked.length === ALL_TRANSPORTS.length, `${a.id}: ranking includes every candidate`);
  ok(new Set(ranked.map((c) => c.key)).size === ALL_TRANSPORTS.length, `${a.id}: no candidate duplicated/dropped`);
  let sawOut = false;
  for (const c of ranked) {
    ok(c.score >= 0 && c.score <= 100, `${a.id}/${c.key}: clamped score ∈ [0,100]`);
    if (c.outAt !== null) sawOut = true;
    else ok(!sawOut, `${a.id}: in-running ${c.key} never ranks below a ruled-out candidate`);
  }
  const [first, second] = ranked;
  ok(first.outAt === null, `${a.id}: the winner is not itself ruled out`);
  ok(first.raw > second.raw || second.outAt !== null, `${a.id}: a strict top pick (no tie at #1)`);
}

// ── 10 · Verdict: runner-up + when-NOT + confidence + close-call consistency ──────────────────────
for (const a of ARCHETYPES) {
  const v = verdictOf(a.answers)!;
  ok(v !== null, `${a.id}: verdict exists`);
  ok(v.top.key === a.expectedTop, `${a.id}: verdict.top matches the ranking`);
  ok(v.runnerUp.key !== v.top.key, `${a.id}: runner-up differs from the top`);
  ok(!!v.whenNot.en.trim() && !!v.whenNot.uk.trim(), `${a.id}: when-NOT ships with the verdict`);
  ok(!!v.whyRunnerUpLost.en.trim() && !!v.whyRunnerUpLost.uk.trim(), `${a.id}: runner-up carries a "lost because"`);
  const expectClose = v.runnerUp.outAt === null && v.top.raw - v.runnerUp.raw < CLOSE_GAP;
  ok(v.closeCall === expectClose, `${a.id}: closeCall consistent with the raw gap`);
  ok(v.confidence === (v.closeCall ? 'close' : 'clear'), `${a.id}: confidence follows the gap (all 8 answered)`);
}
{
  ok(verdictOf({}) === null, 'neutral state: no verdict while nothing is answered');
  const neutral = evaluate({});
  ok(neutral.every((c) => c.fit === 100 && c.outAt === null), 'neutral state: every candidate fits 100');
  ok(
    JSON.stringify(neutral.map((c) => c.key)) === JSON.stringify(ALL_TRANSPORTS),
    'neutral state: canonical order preserved',
  );
  const v = verdictOf({ message: 'work' })!;
  ok(v.confidence === 'tentative', 'one answer → tentative confidence');
}

// ── 11 · Modifiers: outbox on derived-sync, exactly-once note, global-order smell ─────────────────
{
  const derived = verdictOf(ARCHETYPES.find((a) => a.id === 'derived-sync')!.answers)!;
  ok(derived.modifiers.some((m) => m.en.includes('outbox')), 'derived-sync: the outbox modifier ships');
  const reservation = verdictOf(ARCHETYPES.find((a) => a.id === 'reservation')!.answers)!;
  ok(reservation.modifiers.some((m) => m.en.includes('idempotent')), 'reservation: the exactly-once note ships');
  const global = verdictOf({ message: 'event', ordering: 'strict-global' })!;
  ok(global.modifiers.some((m) => m.en.includes('global order')), 'strict-global: the challenge-the-requirement note ships');
}

// ── 12 · Deep-link round-trip: encode→decode identity; garbage never throws, never leaks ──────────
{
  for (const a of ARCHETYPES) {
    const back = decodeAnswers(encodeAnswers(a.answers));
    ok(JSON.stringify(back) === JSON.stringify(a.answers), `${a.id}: deep-link round-trips`);
  }
  const partial: Answers = { message: 'event', history: 'window' };
  ok(JSON.stringify(decodeAnswers(encodeAnswers(partial))) === JSON.stringify(partial), 'partial answers round-trip');
  ok(encodeAnswers({}) === '', 'empty answers → empty query');
  for (const garbage of ['', 'msg', 'msg=', 'msg=nope', 'lol=42&msg=work&msg=row', '&&&', '%%%=%%%']) {
    const d = decodeAnswers(garbage);
    for (const [qid, oid] of Object.entries(d)) {
      const q = QUESTIONS.find((x) => x.id === qid);
      ok(!!q?.options.some((o) => o.id === oid), `garbage "${garbage}": only valid answers survive`);
    }
  }
  ok(decodeAnswers('lol=42&msg=work')['message'] === 'work', 'valid pairs survive amid garbage');
  ok(decodeAnswers(undefined) !== null, 'undefined query tolerated');
}

if (failures > 0) {
  console.error(`\n✖ transport-compass: ${failures} assertion(s) failed.`);
  process.exit(1);
}
console.log(
  '✓ transport-compass engine: 10 archetypes resolve (all 8 candidates covered); a row disqualifies every non-database, full history kills both queues; flips verified by exhaustion; deep-links round-trip; deterministic replay — all green.',
);
