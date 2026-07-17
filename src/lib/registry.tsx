// Registry — content references figures and sims by KEY (CLAUDE.md §4), resolved here.
// All sims/figures are React.lazy dynamic imports so each component gets its own on-demand chunk;
// blocks.tsx wraps renders in <Suspense>. One component file per registry key (the smoke's
// file-count == key-count drift guard depends on it).
import { lazy, type ComponentType } from 'react';

// Helper: adapt a named-export lazy import to the { default } shape React.lazy requires.
function lazyNamed<M extends Record<string, ComponentType>>(
  factory: () => Promise<M>,
  name: keyof M & string,
): ComponentType {
  return lazy(() => factory().then((m) => ({ default: m[name] }))) as unknown as ComponentType;
}

// ── Sims ─────────────────────────────────────────────────────────────────────
export const sims: Record<string, ComponentType> = {
  'dispatch-pacing': lazyNamed(() => import('../components/sims/DispatchPacingSim'), 'DispatchPacingSim'), // s1 ★ M4
  'consumer-groups': lazyNamed(() => import('../components/sims/ConsumerGroupsSim'), 'ConsumerGroupsSim'), // s3 ★ M7
  'slot-race': lazyNamed(() => import('../components/sims/SlotRaceSim'), 'SlotRaceSim'), // s4 ★ M9
  'outbox-indexer': lazyNamed(() => import('../components/sims/OutboxIndexerSim'), 'OutboxIndexerSim'), // CHANGED (s5): ★ M12
  'transport-picker': lazyNamed(() => import('../components/sims/TransportPickerSim'), 'TransportPickerSim'), // CHANGED (s7): ★ M13 (the four tasks on the compass brain)
  'transport-compass': lazyNamed(() => import('../components/sims/TransportCompassSim'), 'TransportCompassSim'), // CHANGED (s7): ★ #/decide — the general 8-candidate compass
};

// ── Figures ──────────────────────────────────────────────────────────────────
export const figures: Record<string, ComponentType> = {
  'broadcast-architecture': lazyNamed(() => import('../components/figures/BroadcastArchitecture'), 'BroadcastArchitecture'), // s1 M4
  'fallback-chain': lazyNamed(() => import('../components/figures/FallbackChain'), 'FallbackChain'), // s1 M4
  'booking-architecture': lazyNamed(() => import('../components/figures/BookingArchitecture'), 'BookingArchitecture'), // s4 M9/M10
  'slot-states': lazyNamed(() => import('../components/figures/SlotStates'), 'SlotStates'), // s4 M10
  'history-architecture': lazyNamed(() => import('../components/figures/HistoryArchitecture'), 'HistoryArchitecture'), // CHANGED (s5): M11
  'search-tiering': lazyNamed(() => import('../components/figures/SearchTiering'), 'SearchTiering'), // CHANGED (s5): M12
  'platform-architecture': lazyNamed(() => import('../components/figures/PlatformArchitecture'), 'PlatformArchitecture'), // CHANGED (s6): M1
  'skeleton-method': lazyNamed(() => import('../components/figures/SkeletonMethod'), 'SkeletonMethod'), // CHANGED (s6): M2
  'transport-decision': lazyNamed(() => import('../components/figures/TransportDecision'), 'TransportDecision'), // CHANGED (s6): M13
};

export const getSim = (key: string): ComponentType | undefined => sims[key];
export const getFigure = (key: string): ComponentType | undefined => figures[key];
