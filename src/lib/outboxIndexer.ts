// Pure, deterministic engine for the `outbox-indexer` sim (M12 ★). No Date.now / Math.random — time is
// the integer `tick`, so every run is byte-identical (golden-testable, prefers-reduced-motion friendly).
// Mirrors playground stand 05 (pg-opensearch-s3): Postgres is the source of truth; a transactional
// outbox feeds an at-least-once, idempotent (id-keyed) indexer into an OpenSearch projection; the index
// is disposable — a rebuild reindexes from Postgres and swaps a read alias with search never going dark.

export type Config = {
  produceRate: number; // messages written to PG (+ an outbox row) per tick, steady state
  burstRate: number; // messages/tick during a broadcast wave (the Task 1 spike)
  indexRate: number; // outbox rows the indexer bulk-drains into the serving index per tick
  rebuildRate: number; // docs copied PG → new index per tick while a rebuild runs
};

export const DEFAULT_CONFIG: Config = { produceRate: 2, burstRate: 9, indexRate: 3, rebuildRate: 8 };

const LAG_HISTORY = 48;

export type State = {
  tick: number;
  pgCount: number; // messages in Postgres — the source of truth
  indexedCount: number; // docs in the serving OpenSearch index (filled via the outbox drain)
  aliasVersion: number; // read-alias generation; increments on each rebuild swap
  bursting: boolean; // is a broadcast wave on?
  rebuilding: boolean;
  rebuildDone: number; // docs copied into the new index so far
  rebuildTarget: number; // pgCount snapshot taken when the rebuild started
  overwrites: number; // idempotent re-indexes (id-keyed upserts that created 0 new docs) — a proof
  lagHistory: number[]; // recent lag values, for the sparkline
  lastEvent: string; // one-line English narration for the ARIA live region
};

/** Lag = messages in Postgres not yet in the serving index = the outbox backlog. */
export function lag(s: State): number {
  return s.pgCount - s.indexedCount;
}

function pushLag(hist: number[], value: number): number[] {
  const next = hist.concat(value);
  return next.length > LAG_HISTORY ? next.slice(next.length - LAG_HISTORY) : next;
}

export function createState(): State {
  return {
    tick: 0,
    pgCount: 0,
    indexedCount: 0,
    aliasVersion: 1,
    bursting: false,
    rebuilding: false,
    rebuildDone: 0,
    rebuildTarget: 0,
    overwrites: 0,
    lagHistory: [0],
    lastEvent: 'idle — Postgres is the source of truth; the outbox and index are empty',
  };
}

/** Toggle the broadcast wave: producers write far faster than the indexer can drain. */
export function toggleBurst(s: State): State {
  const bursting = !s.bursting;
  return {
    ...s,
    bursting,
    lastEvent: bursting
      ? 'broadcast wave: producers write far faster than the indexer drains — lag will build'
      : 'wave over: the fill rate drops; the indexer will drain the backlog',
  };
}

/** Kick off a rebuild: snapshot pgCount as the target; the current index keeps serving until the swap. */
export function startRebuild(s: State): State {
  if (s.rebuilding) return s;
  return {
    ...s,
    rebuilding: true,
    rebuildTarget: s.pgCount,
    rebuildDone: 0,
    lastEvent: `rebuild: reindexing ${s.pgCount} rows from Postgres into a fresh index; v${s.aliasVersion} keeps serving search`,
  };
}

/**
 * Re-send the last drained batch to the index. Because the OpenSearch `_id` is the message id, it
 * upserts in place: 0 new docs, indexedCount unchanged — at-least-once made safe by idempotency.
 */
export function replayLastBatch(s: State, cfg: Config): State {
  if (s.indexedCount === 0) return s;
  const n = Math.min(cfg.indexRate, s.indexedCount);
  return {
    ...s,
    overwrites: s.overwrites + n,
    lastEvent: `re-indexed ${n} rows by _id → 0 new docs (idempotent upsert); index still ${s.indexedCount}`,
  };
}

export function step(prev: State, cfg: Config): State {
  const tick = prev.tick + 1;
  const produced = prev.bursting ? cfg.burstRate : cfg.produceRate;
  const pgCount = prev.pgCount + produced;

  if (prev.rebuilding) {
    const rebuildDone = Math.min(prev.rebuildTarget, prev.rebuildDone + cfg.rebuildRate);
    if (rebuildDone >= prev.rebuildTarget) {
      // Swap the read alias atomically: the new index (built from the PG snapshot) starts serving.
      const aliasVersion = prev.aliasVersion + 1;
      const indexedCount = prev.rebuildTarget;
      const st: State = {
        ...prev,
        tick,
        pgCount,
        indexedCount,
        aliasVersion,
        rebuilding: false,
        rebuildDone: prev.rebuildTarget,
        lastEvent: `alias → v${aliasVersion}: rebuild complete (${indexedCount} docs); search cut over with no downtime`,
      };
      return { ...st, lagHistory: pushLag(prev.lagHistory, lag(st)) };
    }
    const st: State = {
      ...prev,
      tick,
      pgCount,
      rebuildDone,
      lastEvent: `rebuilding v${prev.aliasVersion + 1}: ${rebuildDone}/${prev.rebuildTarget} copied from Postgres; v${prev.aliasVersion} still serving`,
    };
    return { ...st, lagHistory: pushLag(prev.lagHistory, lag(st)) };
  }

  // Steady flow: the indexer bulk-drains the outbox into the serving index (id-keyed, idempotent).
  const drained = Math.min(cfg.indexRate, pgCount - prev.indexedCount);
  const indexedCount = prev.indexedCount + drained;
  const behind = pgCount - indexedCount;
  const st: State = {
    ...prev,
    tick,
    pgCount,
    indexedCount,
    lastEvent:
      behind === 0
        ? `caught up: the index matches Postgres at ${indexedCount} docs (lag 0)`
        : `drained ${drained} via _bulk; ${behind} rows still in the outbox (lag ${behind})`,
  };
  return { ...st, lagHistory: pushLag(prev.lagHistory, lag(st)) };
}

export function run(state: State, cfg: Config, ticks: number): State {
  let s = state;
  for (let i = 0; i < ticks; i += 1) s = step(s, cfg);
  return s;
}
