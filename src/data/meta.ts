/*
 * meta.ts — lightweight navigation & search API over the SSOT.
 * CHANGED (s1): at 14 modules the meta layer is DERIVED AT RUNTIME from concepts.ts (no meta.json
 * codegen yet). The eager chrome (TopBar/Sidebar/Footer/search) imports from here so the switch to
 * the generated meta split (package.json "//meta-split") later changes only this file's internals,
 * not its consumers.
 */
import type { Level, ModuleMeta, Section } from './types';
import { modules, sections } from './concepts';

export type { ModuleMeta };

export const sectionsMeta: Section[] = sections;

export const modulesMeta: ModuleMeta[] = modules.map((m) => ({
  id: m.id,
  num: m.num,
  section: m.section,
  order: m.order,
  level: m.level,
  title: m.title,
  tagline: m.tagline,
  mentalModel: m.mentalModel,
  readMins: m.readMins,
  signature: !!m.signature,
  topics: m.topics.map((t) => ({ id: t.id, title: t.title })),
}));

const moduleMetaById = new Map(modulesMeta.map((m) => [m.id, m]));
const sectionMetaById = new Map(sectionsMeta.map((s) => [s.id, s]));

export function getModuleMeta(id: string): ModuleMeta | undefined {
  return moduleMetaById.get(id);
}
export function getSectionMeta(id: string): Section | undefined {
  return sectionMetaById.get(id);
}
export function modulesBySectionMeta(sectionId: string): ModuleMeta[] {
  return modulesMeta.filter((m) => m.section === sectionId).sort((a, b) => a.order - b.order);
}
/** Previous / next module in global order (by `num`) — for the module page prev/next nav. */
export function adjacentModulesMeta(id: string): { prev?: ModuleMeta; next?: ModuleMeta } {
  const ordered = [...modulesMeta].sort((a, b) => a.num - b.num);
  const i = ordered.findIndex((m) => m.id === id);
  if (i === -1) return {};
  return { prev: ordered[i - 1], next: ordered[i + 1] };
}

export const LEVELS: Level[] = ['beginner', 'middle', 'senior', 'staff'];

export const COUNTS = {
  sections: sectionsMeta.length,
  modules: modulesMeta.length,
  sims: modulesMeta.filter((m) => m.signature).length,
};
