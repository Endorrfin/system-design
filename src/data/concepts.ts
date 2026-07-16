import type { Module, Section } from './types';
import { m1 } from './modules/m1-platform-context'; // CHANGED (s6): Section I authored
import { m2 } from './modules/m2-method'; // CHANGED (s6): Section I authored
import { m3 } from './modules/m3-broadcast-model';
import { m4 } from './modules/m4-broadcast-pipeline';
import { m5 } from './modules/m5-broadcast-failures';
import { m6 } from './modules/m6-event-log'; // CHANGED (s3): Section III authored
import { m7 } from './modules/m7-consumers-replay'; // CHANGED (s3): ★ consumer-groups sim
import { m8 } from './modules/m8-llm-pipeline'; // CHANGED (s3): authored
import { m9 } from './modules/m9-booking-concurrency'; // CHANGED (s4): ★ slot-race sim
import { m10 } from './modules/m10-booking-holds'; // CHANGED (s4): authored
import { m11 } from './modules/m11-history-derived'; // CHANGED (s5): Section V authored
import { m12 } from './modules/m12-history-sync-gdpr'; // CHANGED (s5): ★ outbox-indexer sim
import { m13 } from './modules/m13-transport-matrix'; // CHANGED (s6): ★ transport-picker sim
import { m14 } from './modules/m14-playground'; // CHANGED (s2): M14 draft authored

/*
 * concepts.ts — the thin aggregator (SSOT entry point, standard §4.4).
 * Authored modules live in ./modules/*; unauthored modules are typed stubs created by `stub()`
 * so the whole curriculum is navigable from day one (the sidebar shows the full map; a stub
 * page renders the roadmap note). Content is edited ONLY here and in ./modules/*.
 */

// ── Sections (the four tasks + context + tooling) ────────────────────────────────────────────────
export const sections: Section[] = [
  {
    id: 's0-context',
    roman: 'I',
    title: { en: 'Platform & method', uk: 'Платформа і метод' },
    accent: 'var(--c-query)',
  },
  {
    id: 's1-broadcasting',
    roman: 'II',
    title: { en: 'Task 1 · Smart Broadcasting', uk: 'Задача 1 · Smart Broadcasting' },
    accent: 'var(--accent)',
  },
  {
    id: 's2-event-log',
    roman: 'III',
    title: { en: 'Task 2 · AI QC on an event log', uk: 'Задача 2 · AI QC на лозі подій' },
    accent: 'var(--c-dist)',
  },
  {
    id: 's3-booking',
    roman: 'IV',
    title: { en: 'Task 3 · Slot booking on ACID', uk: 'Задача 3 · Бронювання слотів на ACID' },
    accent: 'var(--c-commit)',
  },
  {
    id: 's4-history',
    roman: 'V',
    title: { en: 'Task 4 · Search over 2 years of dialogs', uk: 'Задача 4 · Пошук по 2 рокам діалогів' },
    accent: 'var(--c-analytics)',
  },
  {
    id: 's5-tooling',
    roman: 'VI',
    title: { en: 'Feel the tools', uk: 'Інструменти на дотик' },
    accent: 'var(--c-storage)',
  },
];

// ── The full module map — all 14 authored ────────────────────────────────────────────────────────
// CHANGED (s6): Section I (M1–M2) and Section VI (M13) landed; the stub() factory retired — every
// module now carries real topics, so the navigable skeleton is fully filled in.
export const modules: Module[] = [
  m1, // CHANGED (s6): stub → authored
  m2, // CHANGED (s6): stub → authored
  m3,
  m4,
  m5,
  m6, // CHANGED (s3): stub → authored
  m7, // CHANGED (s3): stub → authored (★ consumer-groups)
  m8, // CHANGED (s3): stub → authored
  m9, // CHANGED (s4): stub → authored (★ slot-race)
  m10, // CHANGED (s4): stub → authored
  m11, // CHANGED (s5): stub → authored
  m12, // CHANGED (s5): stub → authored (★ outbox-indexer)
  m13, // CHANGED (s6): stub → authored (★ transport-picker)
  m14, // CHANGED (s2): stub → authored draft (stands 01–03 live; topics 5–6 preview s4/s5)
];

// ── Lookups ──────────────────────────────────────────────────────────────────────────────────────
const moduleById = new Map(modules.map((m) => [m.id, m]));
const sectionById = new Map(sections.map((s) => [s.id, s]));

export function getModule(id: string): Module | undefined {
  return moduleById.get(id);
}
export function getSection(id: string): Section | undefined {
  return sectionById.get(id);
}
export function modulesBySection(sectionId: string): Module[] {
  return modules.filter((m) => m.section === sectionId).sort((a, b) => a.order - b.order);
}
/** Previous / next module in global order (by `num`) — for the module page prev/next nav. */
export function adjacentModules(id: string): { prev?: Module; next?: Module } {
  const ordered = [...modules].sort((a, b) => a.num - b.num);
  const i = ordered.findIndex((m) => m.id === id);
  if (i === -1) return {};
  return { prev: ordered[i - 1], next: ordered[i + 1] };
}
/** A module counts as authored once it carries topics. */
export function isAuthored(id: string): boolean {
  return (moduleById.get(id)?.topics.length ?? 0) > 0;
}
