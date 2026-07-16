/*
 * test-dispatch-pacing.ts — golden test for the pure dispatch-pacing engine (standard §4.5).
 * Auto-discovered by scripts/run-tests.ts. Assert / exit-nonzero style, no framework.
 */
import {
  CHANNELS,
  DEFAULT_CONFIG,
  cancel,
  createState,
  killWorker,
  pause,
  progressPct,
  resume,
  run,
  step,
} from '../src/lib/dispatchPacing';
import type { EngineConfig, EngineState } from '../src/lib/dispatchPacing';

let failures = 0;
function ok(cond: boolean, msg: string): void {
  if (!cond) {
    failures += 1;
    console.error('  ✖ ' + msg);
  }
}

const cfg: EngineConfig = { ...DEFAULT_CONFIG, campaignSize: 600, batchSize: 100 };

// ── 1 · Budgets are never exceeded; OTP is served before marketing ───────────────────────────────
{
  let s = createState(cfg);
  for (let i = 0; i < 30; i++) {
    s = step(s, cfg);
    for (const ch of CHANNELS) {
      const { otp, mkt, free } = s.perChannel[ch];
      ok(otp + mkt <= cfg.limits[ch], `tick ${s.tick} ${ch}: sends ${otp + mkt} ≤ limit ${cfg.limits[ch]}`);
      ok(otp + mkt + free === cfg.limits[ch], `tick ${s.tick} ${ch}: tokens conserved`);
      // OTP demand below capacity must be fully served every tick (no queue growth).
      ok(s.otpQueue[ch] === 0, `tick ${s.tick} ${ch}: OTP queue drained (demand < capacity)`);
    }
  }
  ok(s.sent > 0, 'marketing progresses alongside OTP');
}

// ── 2 · Determinism: same inputs → identical trajectory ──────────────────────────────────────────
{
  const a = run(createState(cfg), cfg, 25);
  const b = run(createState(cfg), cfg, 25);
  ok(JSON.stringify(a) === JSON.stringify(b), 'two runs of 25 ticks are byte-identical');
}

// ── 3 · Completion invariant (clean run, at-most-once): sent + skipped = campaignSize ────────────
{
  const s = run(createState(cfg), cfg, 120);
  ok(s.status === 'done', `clean AMO run completes (status=${s.status})`);
  ok(s.sent + s.skipped === cfg.campaignSize, `AMO invariant: sent ${s.sent} + skipped ${s.skipped} = ${cfg.campaignSize}`);
  ok(s.duplicates === 0, 'clean run mints no duplicates');
  ok(progressPct(s, cfg) === 100, 'progress reaches 100%');
}

// ── 4 · Pause honors the batch contract; OTP keeps flowing ───────────────────────────────────────
{
  let s: EngineState = run(createState(cfg), cfg, 3);
  const otpBefore = s.otpSent;
  s = pause(s);
  s = run(s, cfg, 20);
  ok(s.sentAfterPause <= cfg.batchSize, `sends after pause (${s.sentAfterPause}) ≤ one batch (${cfg.batchSize})`);
  ok(s.batch === null, 'in-flight batch finished after pause, nothing new claimed');
  ok(s.otpSent > otpBefore, 'OTP keeps flowing while the campaign is paused');
  const frozen = s.sent;
  s = run(s, cfg, 5);
  ok(s.sent === frozen, 'no marketing sends while fully paused');
  s = resume(s);
  s = run(s, cfg, 5);
  ok(s.sent > frozen, 'resume continues from the checkpoint');
}

// ── 5 · Crash semantics: at-most-once → zero duplicates; at-least-once → zero losses ─────────────
{
  // at-most-once
  let s = run(createState(cfg), cfg, 2); // mid-batch
  ok(s.batch !== null && s.batch.size > 0, 'a batch is in flight before the kill');
  const doneAtKill =
    s.batch!.doneByChannel.telegram + s.batch!.doneByChannel.viber + s.batch!.doneByChannel.sms;
  ok(doneAtKill > 0 && doneAtKill < s.batch!.size, `kill happens mid-batch (${doneAtKill}/${s.batch!.size})`);
  s = killWorker(s, cfg);
  const sAfter = run(s, cfg, 150);
  ok(sAfter.duplicates === 0, 'AMO crash: zero duplicates');
  ok(sAfter.skipped > 0, 'AMO crash: the unsent remainder is skipped (lost)');
  ok(sAfter.sent + sAfter.skipped === cfg.campaignSize, `AMO invariant holds after crash: ${sAfter.sent} + ${sAfter.skipped} = ${cfg.campaignSize}`);

  // at-least-once
  const cfgALO: EngineConfig = { ...cfg, semantics: 'at-least-once' };
  let a = run(createState(cfgALO), cfgALO, 2);
  const doneA =
    a.batch!.doneByChannel.telegram + a.batch!.doneByChannel.viber + a.batch!.doneByChannel.sms;
  a = killWorker(a, cfgALO);
  const aAfter = run(a, cfgALO, 150);
  ok(aAfter.skipped === 0, 'ALO crash: zero losses');
  ok(aAfter.duplicates === doneA, `ALO crash: duplicates (${aAfter.duplicates}) = sends before kill (${doneA})`);
  ok(aAfter.sent === cfgALO.campaignSize + aAfter.duplicates, `ALO invariant: sent ${aAfter.sent} = size + duplicates`);
}

// ── 6 · Worker downtime freezes marketing but not OTP ────────────────────────────────────────────
{
  let s = run(createState(cfg), cfg, 2);
  s = killWorker(s, cfg);
  const sentAtKill = s.sent;
  const otpAtKill = s.otpSent;
  s = step(s, cfg); // workerDownFor 3 → 2
  s = step(s, cfg); // 2 → 1
  ok(s.sent === sentAtKill, 'marketing frozen while the worker is down');
  ok(s.otpSent > otpAtKill, 'OTP unaffected by the marketing worker crash');
  s = run(s, cfg, 150);
  ok(s.status === 'done', 'campaign completes after recovery');
}

// ── 7 · Cancel drains as no-op ───────────────────────────────────────────────────────────────────
{
  let s = run(createState(cfg), cfg, 3);
  s = cancel(s);
  const sentAtCancel = s.sent;
  s = run(s, cfg, 10);
  ok(s.status === 'canceled', 'cancel is terminal');
  ok(s.sent === sentAtCancel, 'no marketing sends after cancel');
}

// ── 8 · OTP overload surfaces as queue wait (the sim's overload scenario) ────────────────────────
{
  const hot: EngineConfig = { ...cfg, otpPerTick: { telegram: 40, viber: 1, sms: 3 } }; // > 30/s cap
  const s = run(createState(hot), hot, 10);
  ok(s.otpQueue.telegram > 0, 'OTP beyond capacity queues up');
  ok(s.otpOldestWait.telegram > 0, 'and its oldest wait grows');
  ok(s.perChannel.telegram.mkt === 0, 'marketing is fully preempted on the saturated channel');
}

if (failures > 0) {
  console.error(`\n✖ dispatch-pacing: ${failures} assertion(s) failed.`);
  process.exit(1);
}
console.log('✓ dispatch-pacing engine: budgets, determinism, pause, crash semantics, overload — all green.');
