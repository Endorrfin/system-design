# System Design — The Comprehensive Guide

A deep, interactive, **bilingual (EN / UA)** guide to *system design through four real tasks of one
multi-tenant messaging platform* — taught with prose **plus** diagrams, tables, mental models and
hero simulators.

**Live:** https://endorrfin.github.io/system-design-comprehensive-guide/
**Author:** Vasyl Krupka · Senior Fullstack Engineer · 🇺🇦

---

## What's here
- **6 sections · 14 modules** — four design tasks on one skeleton (*requirements → entities →
  schema → data flow → deep dive → failures/scale → trade-offs*) plus a "feel the tools" track:
  - **Task 1 · Smart Broadcasting** — 500k messages under Telegram/Viber/SMS rate limits, OTP that
    never waits, pause in ≤ 30 s, and why a duplicate is worse than a loss *(golden chapter, live)*;
  - **Task 2 · AI QC** — 100% of dialogs scored by an LLM over a Kafka event log with 30-day replay *(live)*;
  - **Task 3 · Slot booking** — one hot slot, dozens of concurrent buyers, pure ACID on PG+Redis *(live)*;
  - **Task 4 · Dialog history** — 2 years, full-text search (PG + OpenSearch + S3), exports, GDPR *(live)*.
- **★ Signature interactives** — five simulators ship now: `dispatch-pacing` (per-channel token
  budgets, preempting OTP, crash under at-most-once vs at-least-once), `consumer-groups` (partitions,
  fan-out, rebalance, lag & replay), `slot-race` (naive overbook vs unique constraint vs
  FOR UPDATE/advisory on one hot slot), `outbox-indexer` (transactional outbox → indexer lag,
  idempotent re-index, and rebuild-with-alias-swap for a disposable OpenSearch projection), and
  `transport-picker` (**at `#/decide`** — answer the requirements, watch queue/broker/log/PG+Redis
  get scored and ruled out one axis at a time).
- **Bilingual** at the data layer — every string is `{ en, uk }`; technical terms stay English in both.
- Tasks-overview landing, collapsible sidebar, global search, a level filter, a mental-models
  gallery, an 88-term glossary, and a **Transport Picker** decision tool (`#/decide`).
- **`_playground/`** — runnable docker-compose + TypeScript stands to touch what the guide teaches:
  **all five ship now — 01-bullmq, 02-rabbitmq, 03-kafka, 04-pg-redis, 05-pg-opensearch-s3**. Each
  stand has a "What to feel" checklist.

## Tech
Vite + React 19 + TypeScript (strict). No router library — a tiny hash router (`#/m/<module>/<topic>`) +
`vite base:'./'` makes the build work under any GitHub Pages sub-path. All content is static data in
`src/data`; pages are **rendered from data**, never hand-written.

## Local development
```bash
npm install        # darwin-arm64 / your platform (owner runs this)
npm run dev        # start Vite dev server
npm run build      # tsc -b && vite build  → dist/
npm run preview    # preview the production build
```
Quality gates (also enforced in CI before every deploy):
```bash
npm run typecheck  # tsc -b --noEmit
npm run lint       # eslint
npm run check:data # bilingual completeness, unique ids, registry + cross-link + glossary integrity
npm run test       # engine golden tests (scripts/test-*.ts, auto-discovered)
npm run smoke      # SSR render of every sim/figure/page/module in EN + UK
npm run verify     # all of the above + build
```

## Project layout
```
src/
  data/        concepts.ts (SSOT) · modules/ · meta.ts · glossary · mentalModels · types
  i18n/        ui strings + EN/UA language provider
  theme/       tokens.css · global.css · components.css
  lib/         hashRouter · search · registry (sims + figures) · engines (dispatchPacing · consumerGroups · slotRace · outboxIndexer · transportPicker) · appState
  components/  layout/ · module/ · pages/ · sims/ · figures/
scripts/       check-data.ts · run-tests.ts · smoke.ts · test-*.ts (5 engine golden tests)
_playground/   docker-compose + TS stands: 01-bullmq · 02-rabbitmq · 03-kafka (s2) · 04-pg-redis (s4) · 05-pg-opensearch-s3 (s5) — all ✅
```

## Adding content
Edit **only** `src/data/*`. Add a module file under `src/data/modules/`, reference figures/sims by
key, and register new widgets in `src/lib/registry.tsx`. Author EN first, UA second. Run
`npm run verify`.

## Status
**All six sections authored (M1–M14).** s6 landed Section I (M1 platform context, M2 the skeleton
method) and Section VI's M13 (queue vs broker vs log) with the **★ Transport Picker** at `#/decide` —
the fifth hero simulator — plus three figures (`platform-architecture`, `skeleton-method`,
`transport-decision`), six new glossary terms (**88 total**), and its engine golden test. Five hero
simulators, nine figures, all five `_playground/` stands (01–05). Study tools (flashcards / quiz /
interview / review) are the one deferred track (see `CURRICULUM.md` §F).

---

# System Design — Вичерпний гайд (UA)

Глибокий, інтерактивний, **двомовний (EN / UA)** гайд про *system design через чотири реальні задачі
однієї multi-tenant месенджингової платформи* — навчання прозою **плюс** діаграми, таблиці, mental
models і hero-симулятори.

**Live:** https://endorrfin.github.io/system-design-comprehensive-guide/ · **Автор:** Vasyl Krupka · 🇺🇦

## Що тут
**6 секцій · 14 модулів** — чотири задачі проєктування на одному скелеті (*вимоги → сутності →
схема → потік даних → deep dive → відмови/масштаб → trade-offs*) плюс трек «інструменти на дотик»:
**Задача 1 · Smart Broadcasting** — 500 тис. повідомлень під лімітами Telegram/Viber/SMS, OTP без
черги, пауза ≤ 30 с, і чому дубль гірший за втрату *(golden-розділ, уже живий)*; **Задача 2 · AI
QC** — 100% діалогів через Kafka-лог із replay за 30 днів; **Задача 3 · Бронювання слотів** —
гарячий слот під конкуренцією, чистий ACID на PG+Redis; **Задача 4 · Історія діалогів** — 2 роки,
повнотекстовий пошук (PG + OpenSearch + S3), експорти, GDPR *(готово)*. **★ Signature-інтерактиви** —
пʼять симуляторів: `dispatch-pacing`, `consumer-groups`, `slot-race`, `outbox-indexer` і
`transport-picker` (**на `#/decide`**). **Двомовність** на шарі даних; технічні терміни лишаються
англійською. Landing-огляд задач, sidebar, глобальний пошук, фільтр рівня, галерея mental models,
глосарій на 88 термінів, інструмент **Transport Picker** (`#/decide`). **`_playground/`** —
запускабельні docker-compose + TS стенди: **усі пʼять уже готові — 01-bullmq, 02-rabbitmq, 03-kafka,
04-pg-redis, 05-pg-opensearch-s3**. У кожного стенда — чекліст «What to feel».

## Стек
Vite + React 19 + TypeScript (strict). Без router-бібліотеки — крихітний hash router + `vite
base:'./'`. Увесь контент — статичні дані в `src/data`; сторінки **рендеряться з даних**, не
пишуться руками.

## Розробка локально / команди
Ті самі команди, що в EN-блоці (`npm run dev | build | preview | typecheck | lint | check:data |
test | smoke | verify`). `npm install` і деплой виконує **власник**.

## Додавання контенту
Редагуй **лише** `src/data/*`. Додай файл модуля в `src/data/modules/`, посилайся на figures/sims за
ключем, реєструй віджети в `src/lib/registry.tsx`. Спочатку EN, потім UA. Запусти `npm run verify`.
