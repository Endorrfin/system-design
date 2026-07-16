/*
 * consumerGroups.ts — pure, deterministic engine behind the ★ consumer-groups sim (M7).
 *
 * Models one keyed topic (`dialog.events`, 3 partitions) read by several consumer groups, to make
 * four ideas physical (mirrors playground stand 03 · s02/s03):
 *   · key → partition → order: each event's key (a dialogId) maps to ONE partition by key % partitions,
 *     so a dialog's events always append to the same partition, in order. No key, no contract.
 *   · fan-out ACROSS groups: every group keeps its own committed offset per partition, so each group
 *     independently sees 100% of the log (qc-live + archive both drain the same events).
 *   · competition WITHIN a group: a partition is owned by exactly one member at a time (owner = p % members),
 *     so adding members splits partitions and adds throughput — until members > partitions and the extra
 *     member sits IDLE (the day-one partition count is the parallelism ceiling).
 *   · lag & replay: lag = Σ(log-end − committed). A replay group starts at earliest (committed 0) and
 *     drains a huge lag while the live group stays at ~0 — two bookmarks in one book, live untouched.
 *
 * No randomness: events are keyed by a fixed cursor (key = cursor % keys), so every run is identical
 * (golden-testable, reduced-motion friendly). Per-member drain is capped by `memberRate`, which is what
 * makes extra members help only up to the partition count.
 */

export type GroupKind = 'live' | 'replay';

export type Config = {
  /** Partition count — the parallelism ceiling of every group (day-one decision, M6). */
  partitions: number;
  /** Distinct dialog keys cycled through (keys % partitions decides the partition). */
  keys: number;
  /** Events appended to the log per tick (the producer). */
  producePerTick: number;
  /** Events a SINGLE live member can drain per tick across all partitions it owns (the bottleneck). */
  memberRate: number;
  /** Per-member drain for a replay group — faster than live: replay has no latency SLA (M8), so it
   *  reads at full speed and can outrun production to drain a huge backlog to zero. */
  replayRate: number;
  /** Upper bound on qc-live members the UI allows (partitions + 1, to expose the idle member). */
  maxQcMembers: number;
};

export const DEFAULT_CONFIG: Config = {
  partitions: 3,
  keys: 6,
  producePerTick: 6,
  memberRate: 3,
  replayRate: 12,
  maxQcMembers: 4,
};

export type Group = {
  id: string;
  kind: GroupKind;
  /** Active members (a group of one owns every partition). */
  members: number;
  /** partition index → member index that owns it (owner[p] = p % members). */
  owner: number[];
  /** partition index → committed offset (how far this group has read). */
  committed: number[];
  /** member index → events processed (competition/idle are read off this). */
  processed: number[];
};

export type State = {
  tick: number;
  /** partition index → log-end offset (how many events the producer has appended). */
  end: number[];
  /** Total events produced (= Σ end). */
  produced: number;
  /** Deterministic key cursor: the next event's key is cursor % cfg.keys. */
  keyCursor: number;
  groups: Group[];
  /** One-line narration for the ARIA live region. */
  lastEvent: string;
};

/** The partition a key lands in — the whole ordering contract in one line. */
export function partitionOfKey(key: number, cfg: Config): number {
  return ((key % cfg.partitions) + cfg.partitions) % cfg.partitions;
}

/** Round-robin ownership: owner[p] = p % members. With members > partitions the extra members idle. */
export function assign(members: number, partitions: number): number[] {
  const owner: number[] = [];
  for (let p = 0; p < partitions; p++) owner.push(p % members);
  return owner;
}

function makeGroup(id: string, kind: GroupKind, members: number, cfg: Config): Group {
  return {
    id,
    kind,
    members,
    owner: assign(members, cfg.partitions),
    committed: new Array(cfg.partitions).fill(0),
    processed: new Array(members).fill(0),
  };
}

export function createState(cfg: Config): State {
  return {
    tick: 0,
    end: new Array(cfg.partitions).fill(0),
    produced: 0,
    keyCursor: 0,
    // Two live groups from t0 → fan-out is visible immediately; replay is added at runtime.
    groups: [makeGroup('qc-live', 'live', 1, cfg), makeGroup('archive', 'live', 1, cfg)],
    lastEvent: 'topic dialog.events · 3 partitions · qc-live + archive reading live',
  };
}

/** Lag of a group = Σ(log-end − committed) across partitions. Queue depth, health, progress in one number. */
export function groupLag(g: Group, state: State): number {
  let lag = 0;
  for (let p = 0; p < state.end.length; p++) lag += state.end[p] - g.committed[p];
  return lag;
}

export function groupCommittedTotal(g: Group): number {
  return g.committed.reduce((a, b) => a + b, 0);
}

/** True when a group owns more members than there are partitions (the last member is idle). */
export function idleMembers(g: Group, cfg: Config): number {
  return Math.max(0, g.members - cfg.partitions);
}

function cloneGroup(g: Group): Group {
  return {
    ...g,
    owner: [...g.owner],
    committed: [...g.committed],
    processed: [...g.processed],
  };
}

/** Add a member to qc-live (a live rebalance) — up to maxQcMembers, exposing the idle 4th. */
export function addQcMember(state: State, cfg: Config): State {
  const groups = state.groups.map(cloneGroup);
  const g = groups.find((x) => x.id === 'qc-live');
  if (!g || g.members >= cfg.maxQcMembers) return state;
  g.members += 1;
  g.owner = assign(g.members, cfg.partitions);
  g.processed.push(0);
  const idle = idleMembers(g, cfg);
  return {
    ...state,
    groups,
    lastEvent:
      idle > 0
        ? `rebalance: qc-live now ${g.members} members — ${idle} idle (only ${cfg.partitions} partitions to own)`
        : `rebalance: qc-live now ${g.members} members — partitions split ${g.owner.join('/')}`,
  };
}

/** Remove a member from qc-live (never below one). */
export function removeQcMember(state: State, cfg: Config): State {
  const groups = state.groups.map(cloneGroup);
  const g = groups.find((x) => x.id === 'qc-live');
  if (!g || g.members <= 1) return state;
  g.members -= 1;
  g.owner = assign(g.members, cfg.partitions);
  g.processed = g.processed.slice(0, g.members);
  return { ...state, groups, lastEvent: `rebalance: qc-live back to ${g.members} member(s)` };
}

/** Start a replay group over the SAME log, reading from earliest (committed 0). Live is untouched. */
export function startReplay(state: State, cfg: Config): State {
  if (state.groups.some((g) => g.id === 'qc-replay')) return state;
  const replay = makeGroup('qc-replay', 'replay', 1, cfg); // committed all 0 → earliest → huge lag, drains
  return {
    ...state,
    groups: [...state.groups, replay],
    lastEvent: `replay: qc-replay reading from earliest (${state.produced} behind) — qc-live keeps scoring live`,
  };
}

/** Advance one tick: produce events, then let every group's members drain what they own. Pure. */
export function step(prev: State, cfg: Config): State {
  const end = [...prev.end];
  let produced = prev.produced;
  let keyCursor = prev.keyCursor;

  // 1 · Producer appends producePerTick events; key = cursor % keys picks the partition (order preserved).
  for (let i = 0; i < cfg.producePerTick; i++) {
    const key = keyCursor % cfg.keys;
    end[partitionOfKey(key, cfg)] += 1;
    produced += 1;
    keyCursor += 1;
  }

  // 2 · Each group drains: per member, a memberRate budget spent across the partitions it owns, in order.
  const groups = prev.groups.map((g0) => {
    const g = cloneGroup(g0);
    const rate = g.kind === 'replay' ? cfg.replayRate : cfg.memberRate; // replay reads at full speed (M8)
    for (let m = 0; m < g.members; m++) {
      const owned: number[] = [];
      for (let p = 0; p < cfg.partitions; p++) if (g.owner[p] === m) owned.push(p);
      // Round-robin one event at a time across owned partitions → a member spreads its budget evenly,
      // so no single owned partition is starved by greedy ordering (keeps throughput = members×rate).
      let budget = rate;
      let moved = true;
      while (budget > 0 && moved) {
        moved = false;
        for (const p of owned) {
          if (budget === 0) break;
          if (end[p] - g.committed[p] > 0) {
            g.committed[p] += 1;
            g.processed[m] += 1;
            budget -= 1;
            moved = true;
          }
        }
      }
    }
    return g;
  });

  return {
    tick: prev.tick + 1,
    end,
    produced,
    keyCursor,
    groups,
    lastEvent: prev.lastEvent,
  };
}

/** Convenience for tests/autoplay: run n ticks. */
export function run(state: State, cfg: Config, ticks: number): State {
  let s = state;
  for (let i = 0; i < ticks; i++) s = step(s, cfg);
  return s;
}
