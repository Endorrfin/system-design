# Guide audit & polish — post-s6

> Systematic audit of the guide after s6 (all 14 modules + Transport Picker). Objective sweeps +
> visual/mobile QA; safe fixes applied in-place; larger items documented as deferred. `npm run verify`
> green throughout.
>
> **UA:** наскрізний аудит після s6 — знайдені й виправлені безпечні дрібниці (URL, крос-лінки, a11y);
> великі пункти (meta-split) винесені в «відкладене». Verify зелений, мобільний вигляд перевірено.

## Method

Objective checks (grep sweeps + build gates + headless-Chromium screenshots), scoped to **safe,
verifiable** changes — no structural refactors in a polish pass.

- Stale counts / numbers across `src` + docs.
- `seeAlso` reciprocity (who links the matrix vs who it links).
- Live-URL vs `package.json` homepage consistency.
- a11y coverage on the s6 additions (sims + figures: `role`/`aria`/`<title>`).
- Hardcoded colors (dark/light safety), leftover `TODO`/`console.log`, double-words/whitespace.
- Responsive/mobile at 390 px (the new picker's requirement grid + the 5-column matrix).

## Findings & fixes (applied)

| # | Finding | Fix | Risk |
|---|---|---|---|
| 1 | README EN live-URL was `…/system-design/` — did not match `package.json` `homepage` (`…/system-design-comprehensive-guide/`) | Corrected EN URL to match the homepage | none (factual) |
| 2 | **M8** was the only task module not linking the decision matrix (M13) | Added `m13-transport-matrix` to M8 `seeAlso` | none |
| 3 | **M3** (Section II opener) didn't link back to the method it applies (M2) | Added `m2-method` to M3 `seeAlso` (reciprocal — M2 already links M3) | none |
| 4 | Transport Picker ranking + requirement groups lacked list/group semantics for screen readers | Added `role="list"`/`role="listitem"` to the ranking and `role="group"` + `aria-label` to each question | none |

## Verified clean (no change needed)

- **Figures a11y:** 9/9 carry `role="img"` + `aria-label` + `<title>`.
- **Theming:** the s6 sim/figures use CSS vars only — no hardcoded hex → dark/light safe.
- **Hygiene:** no `TODO`/`FIXME`/`console.log`/placeholder left in `src`; no double-words in the new prose.
- **Counts:** module/section/sim/glossary counts consistent (6 · 14 · 5 · 88) across UI, docs, `check:data`.
- **Responsive (390 px):** the picker's 8-question grid reflows to one column, controls wrap, candidate
  cards go full-width; the 5-column matrix sits in a horizontal-scroll wrap with wrapping cells (usable).
- **Gates:** `npm run verify` green — typecheck · lint · check:data (6/14) · 5 engine tests · smoke
  (5 sims + 9 figures + DecidePage, EN+UK) · build.

## Deferred (recommended as dedicated work, not a polish fix)

- **Meta code-split (the documented `//meta-split` trigger, CLAUDE.md §2).** With all 14 modules
  authored, the eager `index` chunk is ~**597 kB** (gzip ~198 kB) because `concepts.ts` bundles every
  module's content. Splitting per-module content into lazy chunks (generated `meta` + `moduleContent`)
  would cut first-load substantially. This is a structural change — own session, not a polish edit.
- **Study tools** (flashcards / quiz / interview / review) — the remaining deferred track; routes still
  render `ComingSoon`. Note: `ui.interviewLede` was corrected to "14 modules" in s6.
- **Transport Compass** — the general, decoupled decision tool — has its own spec
  (`TRANSPORT-PICKER-V2-SPEC.md`); planned as a separate session.

## Housekeeping on disk

Two scratch artifacts remain on the machine (this VM cannot `rm`, only move — delete at your convenience):
`guides/_s6-old-backup/` (safety copies from the s6 write-back) and
`system-design-tasks/_to_delete/sdg-s6-changes.tgz`.
