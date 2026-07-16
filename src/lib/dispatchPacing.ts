/*
 * dispatchPacing.ts — pure, deterministic engine behind the ★ dispatch-pacing sim (M4).
 *
 * Models one campaign being drained through three rate-limited channels while OTP traffic
 * shares the same budgets:
 *   · every tick = 1 second; each channel refills `limit` tokens;
 *   · OTP spends tokens FIRST (strict precedence), marketing gets the remainder;
 *   · marketing is claimed in batches (the pacer): the batch is split per channel at claim
 *     time, a finished batch checkpoints the cursor; un-checkpointed progress is the
 *     "uncertainty window" a worker crash exposes;
 *   · pause stops NEW batches immediately; the in-flight batch finishes (the ≤30 s contract);
 *   · killWorker() applies the delivery semantics:
 *       at-most-once  → the batch is NOT re-run: its already-sent part stays sent, its unsent
 *                       remainder is swept to `skipped` (lost, zero doubles);
 *       at-least-once → the batch IS fully re-run: its already-sent part goes out again and
 *                       is counted in `duplicates`.
 *     Completion invariants (golden-tested): AMO → sent + skipped = campaignSize;
 *     ALO → sent = campaignSize + duplicates, skipped = 0.
 *
 * No randomness anywhere: recipients' first channel follows a fixed cyclic pattern derived
 * from `mixPer10`, so every run with the same inputs is identical (golden-testable,
 * reduced-motion friendly).
 */

export type ChannelId = 'telegram' | 'viber' | 'sms';
export const CHANNELS: ChannelId[] = ['telegram', 'viber', 'sms'];

export type Semantics = 'at-most-once' | 'at-least-once';

export type EngineConfig = {
  campaignSize: number;
  batchSize: number;
  /** Tokens per tick (≈ msg/s) per channel. */
  limits: Record<ChannelId, number>;
  /** Recipients whose FIRST channel is X, out of every 10 (must sum to 10). */
  mixPer10: Record<ChannelId, number>;
  /** OTP arrivals per tick, per channel. */
  otpPerTick: Record<ChannelId, number>;
  semantics: Semantics;
  /** Ticks a dead worker stays dead before the stalled batch is handled. */
  recoveryTicks: number;
};

export const DEFAULT_CONFIG: EngineConfig = {
  campaignSize: 3000,
  batchSize: 100,
  limits: { telegram: 30, viber: 20, sms: 10 },
  mixPer10: { telegram: 6, viber: 3, sms: 1 },
  otpPerTick: { telegram: 2, viber: 1, sms: 3 },
  semantics: 'at-most-once',
  recoveryTicks: 3,
};

export type CampaignStatus = 'running' | 'paused' | 'canceled' | 'done';

export type ChannelTickStats = {
  otp: number; // OTP sends this tick
  mkt: number; // marketing sends this tick
  free: number; // unspent tokens this tick
};

export type Batch = {
  size: number;
  /** Per-channel split, fixed at claim time (the pacer routes by snapshot channel presence). */
  byChannel: Record<ChannelId, number>;
  doneByChannel: Record<ChannelId, number>;
};

export type EngineState = {
  tick: number;
  status: CampaignStatus;
  /** Recipients checkpointed as processed (cursor position in the snapshot). */
  cursor: number;
  /** Marketing messages actually sent (ground truth, includes re-sends under ALO). */
  sent: number;
  /** Lost to the at-most-once contract (unsent remainder of a crashed batch). */
  skipped: number;
  /** Doubles minted by the at-least-once contract (re-sent part of a crashed batch). */
  duplicates: number;
  /** Marketing messages sent AFTER pause was pressed (must stay ≤ one batch). */
  sentAfterPause: number;
  pausePressedAt: number | null;
  batch: Batch | null;
  /** Worker down for N more ticks (0 = alive). */
  workerDownFor: number;
  otpQueue: Record<ChannelId, number>;
  otpSent: number;
  /** Longest current OTP queue wait, in ticks (0 when the queue is empty). */
  otpOldestWait: Record<ChannelId, number>;
  perChannel: Record<ChannelId, ChannelTickStats>;
  /** One-line narration of the latest notable event (drives the ARIA live region). */
  lastEvent: string;
};

export function createState(cfg: EngineConfig): EngineState {
  return {
    tick: 0,
    status: 'running',
    cursor: 0,
    sent: 0,
    skipped: 0,
    duplicates: 0,
    sentAfterPause: 0,
    pausePressedAt: null,
    batch: null,
    workerDownFor: 0,
    otpQueue: { telegram: 0, viber: 0, sms: 0 },
    otpSent: 0,
    otpOldestWait: { telegram: 0, viber: 0, sms: 0 },
    perChannel: {
      telegram: { otp: 0, mkt: 0, free: cfg.limits.telegram },
      viber: { otp: 0, mkt: 0, free: cfg.limits.viber },
      sms: { otp: 0, mkt: 0, free: cfg.limits.sms },
    },
    lastEvent: 'campaign launched',
  };
}

/** Deterministic channel of the n-th snapshot recipient (0-based), from the cyclic mix pattern. */
export function channelOfRecipient(n: number, cfg: EngineConfig): ChannelId {
  const slot = n % 10;
  const tg = cfg.mixPer10.telegram;
  const vb = tg + cfg.mixPer10.viber;
  if (slot < tg) return 'telegram';
  if (slot < vb) return 'viber';
  return 'sms';
}

function splitBatch(cursor: number, size: number, cfg: EngineConfig): Record<ChannelId, number> {
  const by: Record<ChannelId, number> = { telegram: 0, viber: 0, sms: 0 };
  for (let i = 0; i < size; i++) by[channelOfRecipient(cursor + i, cfg)] += 1;
  return by;
}

function batchDone(b: Batch): number {
  return b.doneByChannel.telegram + b.doneByChannel.viber + b.doneByChannel.sms;
}

/** Recipients not yet claimed into any batch. */
function unclaimed(state: EngineState, cfg: EngineConfig): number {
  const claimed = state.batch ? state.batch.size : 0;
  return Math.max(0, cfg.campaignSize - state.cursor - claimed);
}

export function progressPct(state: EngineState, cfg: EngineConfig): number {
  const covered = state.cursor + (state.batch ? batchDone(state.batch) : 0);
  return Math.min(100, Math.round((covered / cfg.campaignSize) * 100));
}

export function pause(state: EngineState): EngineState {
  if (state.status !== 'running') return state;
  return {
    ...state,
    status: 'paused',
    pausePressedAt: state.tick,
    lastEvent: 'pause pressed — in-flight batch will finish, no new batches',
  };
}

export function resume(state: EngineState): EngineState {
  if (state.status !== 'paused') return state;
  return { ...state, status: 'running', pausePressedAt: null, sentAfterPause: 0, lastEvent: 'campaign resumed' };
}

export function cancel(state: EngineState): EngineState {
  if (state.status === 'done' || state.status === 'canceled') return state;
  return { ...state, status: 'canceled', batch: null, lastEvent: 'campaign canceled — queued batches drain as no-ops' };
}

/**
 * Kill the batch worker mid-batch. The delivery semantics decide what the crash costs:
 * at-most-once loses the unsent remainder (never doubles), at-least-once re-runs the whole
 * batch (doubles the already-sent part). See M5 §"The crash at message 200,000".
 */
export function killWorker(state: EngineState, cfg: EngineConfig): EngineState {
  if (!state.batch) {
    return {
      ...state,
      workerDownFor: Math.max(state.workerDownFor, cfg.recoveryTicks),
      lastEvent: 'worker killed — nothing in flight, clean recovery',
    };
  }
  const done = batchDone(state.batch);
  const unsent = state.batch.size - done;
  if (cfg.semantics === 'at-most-once') {
    // All claimed rows sit in 'sending' → the sweeper resolves them WITHOUT re-sending:
    // cursor passes the whole batch; the unsent remainder becomes `skipped`.
    return {
      ...state,
      workerDownFor: cfg.recoveryTicks,
      cursor: state.cursor + state.batch.size,
      skipped: state.skipped + unsent,
      batch: null,
      lastEvent: `worker killed at ${done}/${state.batch.size} — ${unsent} swept to skipped, 0 duplicates (at-most-once)`,
    };
  }
  // at-least-once: the stalled batch is re-delivered and re-runs in full → `done` doubles.
  return {
    ...state,
    workerDownFor: cfg.recoveryTicks,
    duplicates: state.duplicates + done,
    batch: {
      size: state.batch.size,
      byChannel: { ...state.batch.byChannel },
      doneByChannel: { telegram: 0, viber: 0, sms: 0 },
    },
    lastEvent: `worker killed at ${done}/${state.batch.size} — batch re-runs, ${done} duplicates minted (at-least-once)`,
  };
}

/** Advance one tick (1 second). Pure: returns the next state, never mutates the input. */
export function step(prev: EngineState, cfg: EngineConfig): EngineState {
  const s: EngineState = {
    ...prev,
    tick: prev.tick + 1,
    otpQueue: { ...prev.otpQueue },
    otpOldestWait: { ...prev.otpOldestWait },
    batch: prev.batch
      ? {
          size: prev.batch.size,
          byChannel: { ...prev.batch.byChannel },
          doneByChannel: { ...prev.batch.doneByChannel },
        }
      : null,
    perChannel: {
      telegram: { otp: 0, mkt: 0, free: 0 },
      viber: { otp: 0, mkt: 0, free: 0 },
      sms: { otp: 0, mkt: 0, free: 0 },
    },
  };

  // 1 · OTP arrivals join their per-channel queues.
  for (const ch of CHANNELS) {
    s.otpQueue[ch] += cfg.otpPerTick[ch];
    if (s.otpQueue[ch] > 0) s.otpOldestWait[ch] += 1;
  }

  // 2 · Worker recovery countdown.
  if (s.workerDownFor > 0) {
    s.workerDownFor -= 1;
    if (s.workerDownFor === 0 && s.batch) s.lastEvent = 'stalled batch re-claimed by another worker';
  }
  const canWork = s.workerDownFor === 0;

  // 3 · Pacer: claim the next batch — only when running, alive, nothing in flight.
  //     (This is the status re-read: pause/cancel are honored at this boundary.)
  if (s.status === 'running' && canWork && !s.batch && unclaimed(s, cfg) > 0) {
    const size = Math.min(cfg.batchSize, unclaimed(s, cfg));
    s.batch = {
      size,
      byChannel: splitBatch(s.cursor, size, cfg),
      doneByChannel: { telegram: 0, viber: 0, sms: 0 },
    };
  }

  // 4 · Spend each channel budget: OTP first (strict precedence), marketing gets the change.
  //     The in-flight batch keeps sending even when paused/canceled (never abort mid-send).
  for (const ch of CHANNELS) {
    let tokens = cfg.limits[ch];

    const otpNow = Math.min(s.otpQueue[ch], tokens);
    s.otpQueue[ch] -= otpNow;
    if (s.otpQueue[ch] === 0) s.otpOldestWait[ch] = 0;
    s.otpSent += otpNow;
    tokens -= otpNow;
    s.perChannel[ch].otp = otpNow;

    if (s.batch && canWork && tokens > 0) {
      const pending = s.batch.byChannel[ch] - s.batch.doneByChannel[ch];
      const mkt = Math.min(pending, tokens);
      s.batch.doneByChannel[ch] += mkt;
      s.sent += mkt;
      tokens -= mkt;
      s.perChannel[ch].mkt = mkt;
      if (s.pausePressedAt !== null) s.sentAfterPause += mkt;
    }
    s.perChannel[ch].free = tokens;
  }

  // 5 · Checkpoint a finished batch.
  if (s.batch && batchDone(s.batch) >= s.batch.size) {
    s.cursor += s.batch.size;
    s.batch = null;
    if (s.status === 'paused') s.lastEvent = 'in-flight batch finished — campaign is now fully paused';
  }

  // 6 · Done?
  if (s.status === 'running' && !s.batch && unclaimed(s, cfg) === 0) {
    s.status = 'done';
    s.lastEvent = 'campaign complete';
  }

  return s;
}

/** Convenience for tests: run n ticks. */
export function run(state: EngineState, cfg: EngineConfig, ticks: number): EngineState {
  let s = state;
  for (let i = 0; i < ticks; i++) s = step(s, cfg);
  return s;
}
