// Golden test for the outbox-indexer engine (M12 ★). Proves the invariants the sim teaches:
// determinism, steady state stays caught up, a broadcast wave builds lag then drains, rebuild swaps
// the alias and serves the full Postgres snapshot, conservation holds, and re-indexing is idempotent.
// Run via `npm test` (auto-discovered by scripts/run-tests.ts).
import {
  DEFAULT_CONFIG,
  createState,
  lag,
  replayLastBatch,
  run,
  startRebuild,
  step,
  toggleBurst,
} from '../src/lib/outboxIndexer';
import type { Config } from '../src/lib/outboxIndexer';

let failures = 0;
function ok(cond: boolean, msg: string): void {
  if (!cond) {
    failures += 1;
    console.error('  ✖ ' + msg);
  }
}

const cfg: Config = DEFAULT_CONFIG;

// 1) Determinism: two independent runs are byte-identical.
{
  const a = run(createState(), cfg, 60);
  const b = run(createState(), cfg, 60);
  ok(JSON.stringify(a) === JSON.stringify(b), 'two 60-tick runs are byte-identical (deterministic)');
}

// 2) Steady state (produce < index): the indexer keeps up, lag stays 0.
{
  const s = run(createState(), cfg, 40);
  ok(lag(s) === 0, `steady state: lag stays 0 (got ${lag(s)})`);
  ok(s.indexedCount === s.pgCount, 'steady state: the index matches Postgres');
}

// 3) A broadcast wave builds lag; ending it drains lag back to 0.
{
  let s = toggleBurst(createState());
  s = run(s, cfg, 15);
  ok(lag(s) > 0, `burst: fill outruns drain, lag builds (got ${lag(s)})`);
  s = toggleBurst(s); // wave over
  s = run(s, cfg, 300);
  ok(lag(s) === 0, `post-burst: the backlog drains back to 0 (got ${lag(s)})`);
}

// 4) Conservation: 0 ≤ indexed ≤ pgCount and lag ≥ 0 at every tick of a mixed run.
{
  let s = createState();
  let bad = false;
  for (let i = 0; i < 120; i += 1) {
    if (i === 10) s = toggleBurst(s);
    if (i === 25) s = toggleBurst(s);
    if (i === 40) s = startRebuild(s);
    s = step(s, cfg);
    if (s.indexedCount > s.pgCount || s.indexedCount < 0 || lag(s) < 0) bad = true;
  }
  ok(!bad, 'conservation: 0 ≤ indexed ≤ pgCount and lag ≥ 0 at every tick');
}

// 5) Rebuild: reindex from Postgres, swap the alias, and serve MORE than the behind index had.
{
  let s = toggleBurst(createState());
  s = run(s, cfg, 12); // a wave leaves v1 behind Postgres
  s = toggleBurst(s);
  const beforeIndexed = s.indexedCount;
  const beforeAlias = s.aliasVersion;
  s = startRebuild(s);
  const target = s.rebuildTarget;
  ok(target > beforeIndexed, `precondition: v1 is behind Postgres at rebuild start (${beforeIndexed} < ${target})`);
  let guard = 0;
  while (s.rebuilding && guard < 500) {
    s = step(s, cfg);
    guard += 1;
  }
  ok(s.aliasVersion === beforeAlias + 1, 'rebuild: the alias swaps to the new generation');
  ok(s.indexedCount === target, `rebuild: the swapped index serves the full PG snapshot, catching up past v1 (${target})`);
  s = run(s, cfg, 400);
  ok(lag(s) === 0, 'rebuild: the during-rebuild backlog drains to 0 afterwards');
}

// 6) Idempotency: re-indexing the last batch creates 0 new docs (id-keyed upsert).
{
  const s = run(createState(), cfg, 20);
  const r = replayLastBatch(s, cfg);
  ok(r.indexedCount === s.indexedCount, 'idempotent: re-index leaves the doc count unchanged');
  ok(r.overwrites > 0, 'idempotent: the re-index counts as overwrites, not new docs');
}

if (failures > 0) {
  console.error(`\n✖ outbox-indexer: ${failures} assertion(s) failed.`);
  process.exit(1);
}
console.log(
  '✓ outbox-indexer engine: steady state stays caught up; a burst builds lag then drains; rebuild swaps the alias and serves the PG snapshot; re-indexing is idempotent.',
);
