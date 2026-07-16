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
};

// ── Figures ──────────────────────────────────────────────────────────────────
export const figures: Record<string, ComponentType> = {
  'broadcast-architecture': lazyNamed(() => import('../components/figures/BroadcastArchitecture'), 'BroadcastArchitecture'), // s1 M4
  'fallback-chain': lazyNamed(() => import('../components/figures/FallbackChain'), 'FallbackChain'), // s1 M4
  'booking-architecture': lazyNamed(() => import('../components/figures/BookingArchitecture'), 'BookingArchitecture'), // s4 M9/M10
  'slot-states': lazyNamed(() => import('../components/figures/SlotStates'), 'SlotStates'), // s4 M10
};

export const getSim = (key: string): ComponentType | undefined => sims[key];
export const getFigure = (key: string): ComponentType | undefined => figures[key];
