/*
 * test-consumer-groups.ts — golden test for the pure consumer-groups engine (standard §4.5).
 * Auto-discovered by scripts/run-tests.ts. Assert / exit-nonzero style, no framework.
 */
import {
  DEFAULT_CONFIG,
  addQcMember,
  assign,
  createState,
  groupCommittedTotal,
  groupLag,
  idleMembers,
  partitionOfKey,
  run,
  startReplay,
  step,
} from '../src/lib/consumerGroups';
import type { Config, Group, State } from '../src/lib/consumerGroups';

let failures = 0;
function ok(cond: boolean, msg: string): void {
  if (!cond) {
    failures += 1;
    console.error('  ✖ ' + msg);
  }
}

const cfg: Config = { ...DEFAULT_CONFIG };
const qc = (s: State): Group => s.groups.find((g) => g.id === 'qc-live')!;
const archive = (s: State): Group => s.groups.find((g) => g.id === 'archive')!;
const replay = (s: State): Group | undefined => s.groups.find((g) => g.id === 'qc-replay');

// ── 1 · Determinism: same inputs → identical trajectory ──────────────────────────────────────────
{
  const a = run(createState(cfg), cfg, 20);
  const b = run(createState(cfg), cfg, 20);
  ok(JSON.stringify(a) === JSON.stringify(b), 'two runs of 20 ticks are byte-identical');
}

// ── 2 · key → partition → order: the mapping and the append invariant ────────────────────────────
{
  for (let k = 0; k < 9; k++) ok(partitionOfKey(k, cfg) === k % cfg.partitions, `key ${k} → partition ${k % cfg.partitions}`);
  const s = run(createState(cfg), cfg, 10);
  ok(s.produced === s.end.reduce((a, b) => a + b, 0), 'produced == Σ end (every event landed in exactly one partition)');
  ok(s.end.every((e) => e === s.end[0]), 'balanced keys → every partition has the same log length');
  ok(s.produced === cfg.producePerTick * 10, 'producer appended producePerTick × ticks events');
}

// ── 3 · Fan-out ACROSS groups: qc-live and archive each see the same log independently ───────────
{
  const s = run(createState(cfg), cfg, 12);
  ok(groupCommittedTotal(qc(s)) === groupCommittedTotal(archive(s)), 'two live groups (same shape) commit identically — each sees 100%');
  ok(groupCommittedTotal(qc(s)) <= s.produced, 'a group never commits past what was produced');
  ok(groupLag(qc(s), s) === groupLag(archive(s), s), 'independent offsets, equal lag under equal config');
}

// ── 4 · assign(): round-robin ownership, extra members idle ──────────────────────────────────────
{
  ok(JSON.stringify(assign(1, 3)) === JSON.stringify([0, 0, 0]), '1 member owns all 3 partitions');
  ok(JSON.stringify(assign(2, 3)) === JSON.stringify([0, 1, 0]), '2 members split 3 partitions 2:1');
  ok(JSON.stringify(assign(3, 3)) === JSON.stringify([0, 1, 2]), '3 members own one partition each');
  ok(JSON.stringify(assign(4, 3)) === JSON.stringify([0, 1, 2]), '4th member owns nothing (idle)');
}

// ── 5 · Competition WITHIN a group: throughput scales with members up to the partition ceiling ───
{
  // Build a backlog with a single (under-provisioned) member so every partition has work to share.
  let s = run(createState(cfg), cfg, 8);
  const delta = (before: State, after: State): number => groupCommittedTotal(qc(after)) - groupCommittedTotal(qc(before));

  const s1 = step(s, cfg);
  ok(delta(s, s1) === cfg.memberRate, `1 member drains memberRate (${cfg.memberRate})/tick`);

  s = addQcMember(s1, cfg); // → 2 members
  const s2 = step(s, cfg);
  ok(delta(s, s2) === 2 * cfg.memberRate, `2 members drain 2×memberRate (${2 * cfg.memberRate})/tick`);

  s = addQcMember(s2, cfg); // → 3 members
  const s3 = step(s, cfg);
  ok(delta(s, s3) === 3 * cfg.memberRate, `3 members drain 3×memberRate (${3 * cfg.memberRate})/tick`);

  s = addQcMember(s3, cfg); // → 4 members (one more than partitions)
  ok(qc(s).members === 4 && idleMembers(qc(s), cfg) === 1, '4th member is idle (only 3 partitions)');
  const s4 = step(s, cfg);
  ok(delta(s, s4) === cfg.partitions * cfg.memberRate, `throughput ceilings at partitions×memberRate (${cfg.partitions * cfg.memberRate}) — the 4th member adds nothing`);
  ok(qc(s4).processed[3] === 0, 'the idle 4th member processes zero');
}

// ── 6 · Replay: a NEW group drains a huge backlog to zero while live stays behind, untouched ──────
{
  let s = run(createState(cfg), cfg, 8); // qc-live (1 member) is falling behind: memberRate < producePerTick
  const liveLagBefore = groupLag(qc(s), s);
  ok(liveLagBefore > 0, 'under-provisioned live group has positive lag');

  s = startReplay(s, cfg);
  ok(replay(s) !== undefined, 'startReplay adds a qc-replay group');
  ok(groupLag(replay(s)!, s) === s.produced, 'replay begins at earliest — its lag = the whole history');

  s = run(s, cfg, 25);
  ok(groupLag(replay(s)!, s) === 0, 'replay (full-speed) catches up to the head — lag drains to 0');
  ok(groupCommittedTotal(replay(s)!) === s.end.reduce((a, b) => a + b, 0), 'replay has now read every event');
  ok(groupLag(qc(s), s) > 0, 'meanwhile the live group is untouched by replay and still behind');
}

// ── 7 · Conservation: committed never passes end; lag is never negative ──────────────────────────
{
  let s = createState(cfg);
  for (let i = 0; i < 30; i++) {
    s = step(s, cfg);
    for (const g of s.groups) {
      for (let p = 0; p < cfg.partitions; p++) ok(g.committed[p] <= s.end[p], `tick ${s.tick} ${g.id} p${p}: committed ≤ end`);
      ok(groupLag(g, s) >= 0, `tick ${s.tick} ${g.id}: lag ≥ 0`);
    }
  }
}

if (failures > 0) {
  console.error(`\n✖ consumer-groups: ${failures} assertion(s) failed.`);
  process.exit(1);
}
console.log('✓ consumer-groups engine: key→partition, fan-out, competition/ceiling, replay drain, conservation — all green.');
