# CLAUDE.md — `system-design-comprehensive-guide`

> **Working guide and source of truth for every session in this repo. Read this file fully before
> starting any session.** Update the *Status / progress log* (§14) at the end of each session.
> See `../_standard/GUIDE-AUTHORING-STANDARD.md` for the cross‑guide rules this guide conforms to (Tier 1).

## 1. Mission
A deep, interactive, bilingual (EN/UA) guide to **system design through four real tasks** of one
multi‑tenant messaging platform (retail domain): mass broadcasting on rate‑limited channels
(queues), 100% AI quality control (event log / Kafka), slot booking under contention (pure ACID on
PG+Redis), and 2 years of searchable dialog history (PG + OpenSearch + S3). Every task walks one
skeleton — *requirements → entities → schema → data flow → deep dive → failures/scale →
trade‑offs* — and the tooling track makes the reader **feel when which transport is honest**:
browser sims in the guide + a runnable `_playground/` (docker-compose + NestJS). Audience: middle →
senior engineers. Quality bar: the `../database guide` golden standard (PROJECT-BRIEF §0/§3).

## 2. Stack & key decisions (with why)
- **Vite + React 19 + TypeScript (strict).** Static content, no runtime fetch — works offline, deploys anywhere.
- **No router library** — a small custom **hash router** (`#/m/<module>/<topic>`, `#/map`, `#/decide`,
  `#/mental-models`, `#/glossary`). Hash routing + `vite base:'./'` works under any Pages sub‑path.
- **SSOT:** `src/data/concepts.ts` (thin aggregator + `stub()` for unauthored modules) +
  `src/data/modules/*`. Pages render from data; never hand‑write page HTML. **Transports (s7):**
  `src/data/transportProfiles.ts` — 8 shapes × 8 axes + whenNot/cells/links; it feeds the compass,
  the M13 picker AND **generates** the M13 matrix table. Edit profiles, never the matrix rows.
- **Bilingual at the data layer:** every human‑readable string is `Localized { en; uk }`.
- **Figures and sims by key** via `lib/registry.tsx` (React.lazy). One component file per key.
- **Meta layer:** `src/data/meta.ts` **derives** ModuleMeta at runtime from concepts (14 modules —
  no codegen yet). When the guide grows, switch its internals to the generated meta split
  (package.json `//meta-split`) without touching consumers.
- **Shell provenance:** ported from `../database guide` in s1 (i18n, hash router, layout, module
  renderer, glossary/mental‑models pages, theme). SRS/flashcards/quiz/interview stripped for now —
  their routes render `ComingSoon`.
- **Playground in‑repo:** `_playground/` holds docker-compose + NestJS stands (see PROJECT‑BRIEF §5);
  excluded from eslint (`eslint.config.js` ignores) and not part of the Vite build.

## 3. Repo layout (target)
Standard §4.3 tree. Deviations: `components/pages/LandingPage.tsx` instead of a `map/` landscape;
no `moduleContent.ts`/`meta.generated.ts` yet (runtime meta, see §2); `_playground/` at the root.

## 4. Content / data model (the contract)
**Section → Module → Topic → Block** (7 kinds: `prose · figure · sim · table · code · callout ·
compare`). Contract in `src/data/types.ts` (template + `ModuleMeta`/`GlossaryEntry`/
`MentalModelCard` extensions). Every module opens with **mental model + key points** and closes
with **pitfalls** + optional **interview Q&A**. Stub modules have `topics: []` and render the
roadmap note.

## 5. Curriculum
Six sections at a glance — **I** Platform & method (M1–M2) · **II** Task 1 Smart Broadcasting
(M3–M5, ✅ s1 golden chapter) · **III** Task 2 AI QC event log (M6–M8, ✅ s3) · **IV** Task 3 slot booking
(M9–M10, ✅ s4) · **V** Task 4 dialog history & search (M11–M12) · **VI** Feel the tools (M13–M14).
Full map with topics: `CURRICULUM.md` (authoritative).

## 6. Signature interactives + diagram‑first baseline
6 signature interactives: `dispatch-pacing` ✅ (M4) · `consumer-groups` ✅ (M7) · `slot-race` ✅ (M9) ·
`outbox-indexer` ✅ (M12) · `transport-picker` ✅ (M13, the four tasks on the shared brain) ·
`transport-compass` ✅ (`#/decide`, s7 — the general 8‑candidate tool: verdict + runner‑up + when‑NOT +
flip + share‑URL; CHANGED s7: both run `lib/transportCompass.ts` over `data/transportProfiles.ts`).
Each sim: **pure engine in `src/lib/*` + `scripts/test-<name>.ts` golden test**, deterministic
(no randomness), play/pause/step, `prefers-reduced-motion` step‑only fallback, ARIA + live region. Diagrams: crisp SVG components in
`components/figures/*` with CSS‑var colors.

## 7. Theme / brand
Dark editorial, **"Amber Stream"** palette (CHANGED s3): amber primary `--accent #fb923c` (RabbitMQ
orange / throughput in motion) + teal flow `--c-dist #2dd4bf` on warm‑neutral charcoal — deliberately
distinct from the database guide's Postgres‑blue. Fonts **Fraunces** (display) · **Inter** ·
**JetBrains Mono**. Section accents: `--c-query` (I) · `--accent` (II) · `--c-dist` (III) ·
`--c-commit` (IV) · `--c-analytics` (V) · `--c-storage` (VI). Engine chips label transports first
(Redis/RabbitMQ/Kafka/BullMQ, PG/OpenSearch/S3). Favicon: connected‑nodes topology. Storage keys `sdguide.*`.

## 8. Internationalization
**Author EN first, UA second.** Keep **ALL technical terms English** in UA (queue, log, offset,
token bucket, at-least-once, outbox, DLQ…). Translate only explanation/analogy. Runtime toggle in
the top bar; `i18n/` holds the provider + `useLang` + ui strings.

## 9. Deliverables
The web guide (primary) · bilingual `README.md` · this `CLAUDE.md` · `CURRICULUM.md` ·
`_playground/` stands (s2+). Deferred: study tools, PDF pack, meta code‑split.

## 10. Conventions
- TypeScript **strict** + `noUnusedLocals/Parameters`; **ESLint clean** (build fails otherwise).
- Content edited **only** in `src/data/*`; never hand‑edit rendered output.
- Every non‑trivial product claim verifiable — fill `sources`; **web‑search to confirm**
  version‑sensitive facts. Task‑brief numbers are requirements, cited as such.
- Each session ends with the verification gate (`npm run verify`) + a fact spot‑check.
- **User working rules (every session):** (1) specific not generic; (2) brief "why"; (3) describe
  change + why **before** doing it; (4) mark edits `// CHANGED (s<N>):`; (5) lint‑aware;
  (6) reliability/security/best‑practice first; (7) ask when unclear; (8) don't just agree —
  challenge wrong/partial reasoning.
- **Session summary (end of EVERY session):** (1) what was done; (2) suggested **branch name**
  (`sN-short-topic`) + **commit message** + short description; (3) challenges/questions.

## 11. Deploy
GitHub Pages via Actions (`.github/workflows/deploy.yml`): typecheck → lint → check:data → test →
smoke → build → upload `dist` → deploy. `concurrency: cancel-in-progress: false`. `vite base:'./'`
+ `public/.nojekyll`. **Agent sessions never push** — the owner creates the GitHub repo
(`Endorrfin/system-design-comprehensive-guide`), commits and deploys.

## 12. Gotchas / constraints
- Linux sandbox **blocks `unlink`** → build/verify in a **scratch copy** (e.g. `outputs/sdg-verify`),
  or `--outDir dist-sN`. Don't run git against the live repo from the sandbox. Owner runs
  `npm install` locally (darwin‑arm64).
- `_playground/` is outside the SPA toolchain: eslint ignores it; don't import from it in `src/`.
- The smoke shim's `localStorage.getItem` returns the current lang for ANY key — guide code must
  tolerate garbage in storage reads (all loaders try/catch + validate).
- Sidebar/TopBar assume `Section.title` (template contract), not `name` (database guide's field).

## 13. Session roadmap
s1 ✅ scaffold + shell port + Section II golden (M3–M5 + dispatch-pacing + 2 figures + glossary 50) →
s2 ✅ `_playground/` stands 01–03 (BullMQ/RabbitMQ/Kafka) + M14 draft → s3 ✅ Section III (M6–M8) +
consumer-groups sim → s4 ✅ Section IV (M9–M10) + slot-race sim + stand 04 → s5 ✅ Section V
(M11–M12) + outbox-indexer sim + stand 05 → s6 ✅ Section VI M13 (queue vs broker vs log) + the
Transport Picker on `#/decide` + Section I (M1–M2) + 3 figures + 6 glossary terms + polish (all 14
modules authored) → s7 ✅ **Transport Compass** (`#/decide`): `transportProfiles.ts` SSOT + shared compass engine +
picker refactor + generated M13 matrix (8×8) + share‑URL deep links + 5 glossary terms →
**s8 (next)** study tools (flashcards/quiz/interview/review) and/or the meta split, as desired.

## 14. Status / progress log
- **s1 (2026-07-16)** — Scaffolded via guide-factory; ported the Tier‑1 shell from
  `../database guide` (i18n, router, layout, module renderer, glossary/mental‑models, theme;
  SRS/study tools stripped → ComingSoon). Authored the golden chapter **Section II / Task 1**:
  M3 (model & schema), M4 ★ (dispatch pipeline + `dispatch-pacing` sim: pure engine
  `lib/dispatchPacing.ts` + golden test, figures `broadcast-architecture` + `fallback-chain`),
  M5 (failures/control/trade‑offs). Stubs M1–M2, M6–M14 (navigable skeleton). Glossary seeded with
  50 bilingual terms; mental‑models gallery; LandingPage tasks grid. check:data locked to
  6 sections / 14 modules + glossary integrity; smoke wired (A–D layers). Facts web‑verified
  2026‑07‑16 (TG limits & paid broadcasts, Viber broadcast limits, BullMQ v5 limiter/priorities/
  stalled/Pro groups, RabbitMQ 4.3 priorities + archived delay plugin, Kafka no delay/priority,
  Redis 8, ioredis default + node-redis adapter). Verification: `npm run verify` green in scratch
  copy (sandbox). Open items: owner `npm install` + first deploy; `_playground/` stands are s2.
- **s2 (2026-07-16)** — Built `_playground/` stands 01–03, each self-contained (compose + package +
  tsconfig + scenarios + README with a "What to feel" checklist): **01-bullmq** (redis:8-alpine;
  NestJS standalone worker via `@nestjs/bullmq` 11 with explicit-token DI only — tsx/esbuild emits no
  decorator metadata; Bull Board 8 on express 5; scenarios: rate-limit 30/s global-per-queue,
  OTP priorities, delayed, pause/resume, kill -9 → stalled → SADD duplicate ledger), **02-rabbitmq**
  (rabbitmq:4.3-management; plain amqplib 2.x — bundled types, handler-error listener; scenarios:
  topology direct/topic/fanout, ack/prefetch/redelivered, quorum x-delivery-limit→DLX poison,
  4.3 strict 32 priorities incl. default band 4), **03-kafka** (apache/kafka:4.3.0 single KRaft node +
  kafbat UI; client `@confluentinc/kafka-javascript` 1.10 — kafkajs unmaintained + KIP-896; scenarios:
  key→partition ordering, consumer groups fan-out/rebalance, lag + replay-via-new-group, retention).
  Authored **M14 draft** (topics 1–4 full EN/UA, 5–6 previews for s4/s5) + 7 glossary terms
  (Exchange, Binding, Prefetch, Quorum queue, Stalled job, Consumer lag, KRaft); README + curriculum
  statuses flipped. Facts web-verified 2026-07-16 (RabbitMQ 4.3 blog, BullMQ docs, KIP-896,
  confluent MIGRATION.md, Docker Hub tags incl. arm64). Verification: guide `npm run verify` green in
  scratch; per-stand `tsc --noEmit` green (03 installed `--ignore-scripts` in sandbox: GitHub release
  downloads 403-blocked there; prebuilt `linux-glibc-arm64`/darwin binaries exist for the owner).
  Open items: owner runs the stands with real Docker (runtime not executable in sandbox); stands
  04–05 in s4/s5.
- **s3 (2026-07-16)** — Authored **Section III / Task 2** (AI QC on an event log): M6 (why a log, not
  a queue), M7 ★ (partitions, consumer groups & 30-day replay + `consumer-groups` sim: pure engine
  `lib/consumerGroups.ts` + golden test — key→partition order, fan-out across / competition within,
  lag & replay), M8 (LLM budget & backpressure). Stubs M6–M8 → authored in `concepts.ts`. Facts
  web-verified (Kafka 4.0 KRaft, KIP-848 rebalance GA, murmur2 partitioner, `__consumer_offsets`).
  Verification: `npm run verify` green in scratch. (This log entry backfilled in s4.)
- **s4 (2026-07-16)** — Authored **Section IV / Task 3** (slot booking on ACID): M9 ★ (one slot, one
  buyer — schema & the partial UNIQUE index, why check-then-insert TOCTOU-overbooks, constraint vs
  `FOR UPDATE` vs advisory, the ≤300 ms cached slot list + `slot-race` sim: pure engine
  `lib/slotRace.ts` + golden test — naive overbooks, three safe strategies each admit exactly one
  winner, optimistic-vs-pessimistic blocking, conservation), M10 (the 5-min hold as a row + TTL,
  sweeper + reclaim-on-conflict, reminders reusing Task A outbound, and "why no Kafka here" —
  deliberate simplicity). Two figures: `booking-architecture` (the small stack) + `slot-states` (the
  lifecycle). +12 glossary terms (ACID, Optimistic/Pessimistic, Unique/Exclusion constraint, Advisory
  lock, Row lock, SKIP LOCKED, TOCTOU, Write skew, Isolation level, Sweeper). Playground **stand
  04-pg-redis** (postgres:18-alpine + redis:8-alpine; plain `pg` 8.22 + `ioredis` 5.11; scenarios:
  naive double-book, constraint, FOR UPDATE, advisory, hold-TTL + sweeper + Redis cache). Facts
  web-verified 2026-07-16 (PostgreSQL 18.4 current / 19 beta; ON CONFLICT partial-index inference,
  row+advisory locks, SKIP LOCKED/NOWAIT, SSI; pg 8.22 / ioredis 5.11). Verification: guide
  `npm run verify` green in scratch (build emits SlotRaceSim/BookingArchitecture/SlotStates chunks);
  stand 04 `tsc --noEmit` green (installed `--ignore-scripts` in sandbox). Open items: owner runs
  stand 04 with real Docker; Section V (M11–M12) + outbox-indexer + stand 05 in s5.
- **s5 (2026-07-16)** — Authored **Section V / Task 4** (dialog history & full-text search): M11
  (source of truth vs derived search store — the PG full-text ceiling: ts_rank≠BM25, GIN ranking
  recheck, no facet engine, NO built-in Ukrainian text-search config, OLTP contention; OpenSearch as a
  rebuildable projection; tenant isolation as a server-injected filter + the 40% whale; query shapes —
  must/filter/aggs/highlight, dialog view from PG by id; `history-architecture` figure), M12 ★ (outbox
  vs CDC/Debezium closing the dual-write gap; index lag & rebuild via atomic alias swap + the
  `outbox-indexer` sim: pure engine `lib/outboxIndexer.ts` + golden test — determinism, a burst builds
  lag then drains, rebuild swaps the alias & serves the PG snapshot, idempotent re-index; hot/warm/cold
  ISM tiering + `search-tiering` figure; async 500k-row exports via search_after/PIT; GDPR-delete as a
  workflow across PG/index/S3/snapshots incl. crypto-shredding). +13 glossary terms (Full-text search,
  Inverted index, Analyzer/tokenizer, tsvector/tsquery, BM25 relevance, OpenSearch, Faceted search,
  Reindex/alias swap, Projection lag, Index tiering, Object storage (S3), search_after/PIT,
  Crypto-shredding) → 82 total. Flipped **M14** topics 5–6 (04-pg-redis, 05-opensearch) preview → live
  and corrected the stands table (postgres:18, ports, ✅). Playground **stand 05-pg-opensearch-s3**
  (postgres:18-alpine + opensearchproject/opensearch:3.7.0 [security disabled, single-node] +
  minio/minio [S3, `mc ready local` healthcheck]; plain `pg` + `@opensearch-project/opensearch` 3.x +
  `@aws-sdk/client-s3`; scenarios: transactional outbox→indexer + idempotent redelivery,
  delete+rebuild-from-PG + atomic alias swap, tenant-filter isolation + the leak, GDPR-delete across all
  three stores). Facts web-verified 2026-07-16 (OpenSearch 3.7.0 current / 2.19.6 maint.;
  OPENSEARCH_INITIAL_ADMIN_PASSWORD since 2.12, DISABLE_SECURITY_PLUGIN; opensearch-js 3.x; PG 18
  websearch_to_tsquery/ts_rank/setweight + no Ukrainian config; MinIO archived-repo pinned tag + curl
  removed → `mc ready local`; Debezium Outbox Event Router columns; GDPR Art. 17). Verification: guide
  `npm run verify` green in scratch (build emits OutboxIndexerSim/HistoryArchitecture/SearchTiering
  chunks); stand 05 `tsc --noEmit` green (installed `--ignore-scripts` in sandbox). Open items: owner
  runs stand 05 with real Docker; s6 = Section VI (M13 + Transport Picker) + Section I (M1–M2) + polish.
- **s6 (2026-07-16)** — Authored **Section VI / M13** (queue vs broker vs log — the decision matrix)
  and **Section I** (M1 platform context, M2 the skeleton method), completing all 14 modules and
  retiring the `stub()` factory. M13 ★: the trichotomy (what IS the message → work/queue · event/log ·
  row/database), the transport matrix (PG+Redis · BullMQ · RabbitMQ · Kafka across
  delay/priority/rate-limit/retry/fan-out/replay/ordering/retention/throughput/ops), "PG+Redis is
  often enough" (SKIP LOCKED as a competing-consumer queue, LISTEN/NOTIFY, `due_at`), and "when NoSQL
  earns its place" (a rebuildable projection, never the first source of truth). Built the
  **transport-picker** interactive: pure engine `lib/transportPicker.ts` — 8 requirement axes scored
  one at a time, where hard constraints DISQUALIFY (a row rules out every broker; a replay clause
  rules out both queues) — + golden test `scripts/test-transport-picker.ts` (the four tasks resolve to
  BullMQ/Kafka/PG+Redis/RabbitMQ; strict winners; ruled-out sink last) + `TransportPickerSim` + a
  themed `DecidePage` wired to `#/decide` (replacing the ComingSoon placeholder; also embedded in M13).
  M1: the Task A flow (webhook → PG source of truth → AI agent/operator → outbound), tenancy/channels,
  the numbers table, and the four-tasks-as-satellites map. M2: the 7-step skeleton, reading
  requirements as constraints, and the signature "cost of a duplicate inverts across tasks" table
  (at-most-once vs at-least-once vs exactly-one-row; no exactly-once transport, only an idempotent
  effect). +3 figures (`platform-architecture`, `skeleton-method`, `transport-decision`) → 9 total;
  +6 glossary terms (Work queue, Message broker, Competing consumers, Pub/sub, Delivery semantics,
  Back-of-the-envelope estimation) → 88 total; fixed the interview lede's stale "36 modules" → 14.
  Facts reused from the s1–s5 web-verified matrix (BullMQ v5 delay/priority/limiter; RabbitMQ 4.3
  native priorities + delayed-message plugin; Kafka has no per-message delay/priority — KIP-349;
  PostgreSQL 18 SKIP LOCKED + LISTEN/NOTIFY), re-confirmed 2026-07. Verification: `npm run verify`
  green in a scratch copy (typecheck, lint, check:data 6 sections/14 modules, 5 engine golden tests,
  smoke = 5 sims + 9 figures + DecidePage in EN+UK, build). Open items: study tools
  (flashcards/quiz/interview/review) + the meta code-split are the remaining deferred track (s7).
- **s6 · audit/polish (2026-07-16)** — post-s6 sweep (see `AUDIT.md`): fixed the README EN live-URL to
  match `homepage`, added the missing M8→M13 and M3→M2 `seeAlso` cross-links, and added list/group ARIA
  semantics to the Transport Picker (ranking + requirement groups). Verified clean: figures a11y (9/9),
  CSS-var-only theming, no TODO/console.log, consistent counts (6·14·5·88), mobile reflow (390 px). `npm
  run verify` green. Deferred (own sessions): the meta code-split (eager `index` ~597 kB / gzip ~198 kb),
  study tools, and **Transport Compass** — the general decoupled picker (spec: `TRANSPORT-PICKER-V2-SPEC.md`).
- **s7 (2026-07-17)** — Built the **Transport Compass** (spec: `TRANSPORT-COMPASS-SPEC.md`; all §11
  decisions at their recommended values) — a general, task-decoupled decision tool at `#/decide`, and
  refactored the s6 Transport Picker onto the same brain. New SSOT `src/data/transportProfiles.ts`:
  8 curated shapes (PG+Redis · BullMQ · RabbitMQ · Kafka · Redis Streams · NATS/JetStream ·
  SQS/Pub/Sub · Temporal; ActiveMQ/Pulsar/ZeroMQ excluded as near-duplicates) × 8 capability axes +
  bilingual `identity`/`whenNot`/`cells`/guide-links; the M13 matrix (`the-matrix`) is now **generated**
  from it via `transportMatrixTable()` (8×8, drift impossible; intro prose rewritten for eight shapes).
  New shared engine `lib/transportCompass.ts`: 8 generic questions (7 from the spec + throughput,
  preserving v1 semantics), two-channel scoring (axis-target fit + named adjustments with bilingual
  reasons) + an explicit disqualifier layer (shape rules + structural axis floors — `row` kills every
  non-database at question 1; `full history` kills both queues via `replayability < 0.3` without
  wrongly killing NATS/Pub/Sub), prefix-evaluation step machine (byte-identical replay), verdict
  (top + runner-up with "lost because" + when-NOT + **"what would flip this"** + close-call/confidence +
  cross-cutting modifiers incl. the outbox note), 10 archetype presets covering all 8 candidates
  (each wins ≥ 1 — enforced by test), and a human-readable, garbage-tolerant deep-link codec
  (`#/decide?msg=work&…`, `history.replaceState`, restores revealed). `lib/transportPicker.ts` is now
  a thin core-4 config over the engine (task presets kept; four tasks resolve to the same winners —
  golden-tested). UI: new `TransportCompassSim` (verdict card, share button, collapsible full ranking,
  a11y/reduced-motion/mobile-1-col), `TransportPickerSim` refactored (no verdict card — M13 stays the
  teaching lens), `DecidePage` → Compass home, hash router learned `#/decide?query`, registry key
  `transport-compass`, nav label → "Transport Compass". Tests: new `test-transport-compass.ts`
  (determinism, archetype winners, veto correctness, 8/8 coverage, data integrity, flip verified by
  exhaustion, clamp/sink properties, deep-link round-trip, prefix identity, modifiers) + rewritten
  `test-transport-picker.ts` (all s6 lessons re-asserted). +5 glossary terms (Redis Streams,
  NATS / JetStream, Managed queue (SQS / Pub/Sub), Durable execution (Temporal), Saga / compensation)
  → **93 total**. Facts web-verified 2026-07-17 (Redis 8.8 / XADD IDMP 8.6 / XNACK 8.8; NATS 2.14 —
  delayed scheduling since 2.12, priority groups ≠ per-message priority; SQS delay ≤ 15 min
  standard-only, retention ≤ 14 d, FIFO 5-min dedup, fair queues 2025; Pub/Sub seek ≤ 31 d,
  exactly-once regional; Temporal 1.31 + priority keys GA 2026-05, self-host = 4 services + DB;
  Kafka 4.2 — KIP-932 share groups GA, KIP-349/KIP-1277 still proposals; RabbitMQ 4.3 Streams;
  BullMQ Python port) — 10 new sources appended to M13. Visual QA (Playwright screenshots): #/decide
  desktop + 390 px + dark, deep-link opens revealed, M13 matrix scrolls inside `.dtable-wrap` on
  mobile; fixed theme-unsafe card tokens (Kafka `--e-kafka` → `--c-dist`, Redis Streams →
  `--c-storage`, NATS → `--c-query`), runner-up now shows the raw gap (two clamped "100"s read as a
  contradiction), and the deciding-axis wording. Verification: `npm run verify` green in a scratch
  copy (typecheck, lint, check:data, 6 engine golden tests, smoke = 6 sims + 9 figures + DecidePage
  EN+UK, build). Deviations from the spec, flagged: presets = 10 archetypes (spec §8 listed 7; §10's
  "every candidate wins an archetype" is unsatisfiable with 7 over 8 candidates), and the deciding-axis
  "lost because" template argues from SSOT cells rather than free prose. Open items: study tools +
  meta code-split remain the deferred track (s8); owner commits/pushes (branch `s7-transport-compass`).
