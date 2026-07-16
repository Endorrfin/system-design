# System Design — The Comprehensive Guide

A deep, interactive, **bilingual (EN / UA)** guide to *system design through four real tasks of one
multi-tenant messaging platform* — taught with prose **plus** diagrams, tables, mental models and
hero simulators.

**Live:** https://endorrfin.github.io/system-design/
**Author:** Vasyl Krupka · Senior Fullstack Engineer · 🇺🇦

---

## What's here
- **6 sections · 14 modules** — four design tasks on one skeleton (*requirements → entities →
  schema → data flow → deep dive → failures/scale → trade-offs*) plus a "feel the tools" track:
  - **Task 1 · Smart Broadcasting** — 500k messages under Telegram/Viber/SMS rate limits, OTP that
    never waits, pause in ≤ 30 s, and why a duplicate is worse than a loss *(golden chapter, live)*;
  - **Task 2 · AI QC** — 100% of dialogs scored by an LLM over a Kafka event log with 30-day replay *(live)*;
  - **Task 3 · Slot booking** — one hot slot, dozens of concurrent buyers, pure ACID on PG+Redis *(live)*;
  - **Task 4 · Dialog history** — 2 years, full-text search (PG + OpenSearch + S3), exports, GDPR.
- **★ Signature interactives** — three simulators ship now: `dispatch-pacing` (per-channel token
  budgets, preempting OTP, crash under at-most-once vs at-least-once), `consumer-groups` (partitions,
  fan-out, rebalance, lag & replay), and `slot-race` (naive overbook vs unique constraint vs
  FOR UPDATE/advisory on one hot slot).
- **Bilingual** at the data layer — every string is `{ en, uk }`; technical terms stay English in both.
- Tasks-overview landing, collapsible sidebar, global search, a level filter, a mental-models
  gallery, a 69-term glossary.
- **`_playground/`** — runnable docker-compose + TypeScript stands to touch what the guide teaches:
  **01-bullmq, 02-rabbitmq, 03-kafka, 04-pg-redis ship now**; 05 PG+OpenSearch+S3 arrives with
  Section V (s5). Each stand has a "What to feel" checklist.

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
  lib/         hashRouter · search · registry (sims + figures) · dispatchPacing engine · appState
  components/  layout/ · module/ · pages/ · sims/ · figures/
scripts/       check-data.ts · run-tests.ts · smoke.ts · test-dispatch-pacing.ts
_playground/   docker-compose + TS stands: 01-bullmq · 02-rabbitmq · 03-kafka (✅ s2) · 04–05 (s4/s5)
```

## Adding content
Edit **only** `src/data/*`. Add a module file under `src/data/modules/`, reference figures/sims by
key, and register new widgets in `src/lib/registry.tsx`. Author EN first, UA second. Run
`npm run verify`.

## Status
s1 delivered: scaffold + shell + **Section II (Task 1) complete** with the `dispatch-pacing`
simulator, 2 figures and a 50-term glossary; remaining sections are navigable stubs authored in
subsequent sessions (see `CURRICULUM.md` §F).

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
повнотекстовий пошук (PG + OpenSearch + S3), експорти, GDPR. **★ Signature-інтерактиви** — симулятор
`dispatch-pacing` уже в гайді. **Двомовність** на шарі даних; технічні терміни лишаються
англійською. Landing-огляд задач, sidebar, глобальний пошук, фільтр рівня, галерея mental models,
глосарій на 50 термінів. **`_playground/`** — запускабельні docker-compose + TS
стенди: **01-bullmq, 02-rabbitmq, 03-kafka вже готові (s2)**; 04 PG+Redis і 05 PG+OpenSearch+S3
вийдуть зі своїми розділами (s4/s5). У кожного стенда — чекліст «What to feel».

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
