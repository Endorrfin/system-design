# CURRICULUM — `system-design-comprehensive-guide`

> The authoritative module‑by‑module / topic‑by‑topic map. `CLAUDE.md` §4 holds the TypeScript
> contract; this file holds the *content plan*. Keep them in sync.

## A. Modularity model (Section → Module → Topic)
- A **Module** is self‑contained: a user can land on it directly, finish it, and leave. Every module
  opens with its **mental model** (one line/picture) and **key points**, and closes with **pitfalls** +
  optional **interview Q&A**.
- A **Topic** is independently **deep‑linkable** (`#/m/<module>/<topic>`).
- **Skip / jump freely:** modules are not a forced sequence.
- **Task sections follow one skeleton:** requirements → entities → schema → data flow → deep dive →
  failures/scale → trade‑offs. The skeleton itself is taught in M2.

## B. Navigation & UX
Landing = **tasks overview grid** (one card per section) · collapsible sidebar · global search ·
level filter (beginner → staff) · mental‑models gallery · bilingual glossary · **Transport Compass**
(`#/decide`, s7 — the general 8‑candidate decision tool with an argued, shareable verdict; the
task‑coupled **Transport Picker** teaches inside M13 on the same engine + profile SSOT).

## C. Data model (refined)
See `CLAUDE.md` §4 and `../_standard/templates/tier1-spa/types.ts` for the authoritative TypeScript
contract (reused verbatim across Tier‑1 guides). Levels: `beginner | middle | senior | staff`.

## D. The modules
> One row per module. `★` = signature (has a hero sim). Status: ✅ authored · ⬜ stub (navigable).

### Section I — Platform & method (`s0-context`)
| # | id | Module | Level | Topics (deep‑links) | Sim | Status |
|---|---|---|---|---|---|---|
| 1 | `m1-platform-context` | The platform: Task A in five minutes | beginner | task‑a-flow · tenancy-and-channels · numbers-that-matter · what-tasks-reuse | `platform-architecture` fig | ✅ s6 |
| 2 | `m2-method` | The skeleton method | beginner | the-skeleton · reading-requirements-as-constraints · cost-of-a-duplicate-per-task | `skeleton-method` fig | ✅ s6 |

### Section II — Task 1 · Smart Broadcasting (`s1-broadcasting`) — **golden chapter**
| # | id | Module | Level | Topics | Sim | Status |
|---|---|---|---|---|---|---|
| 3 | `m3-broadcast-model` | Smart Broadcasting: the problem & the model | middle | the-problem · entities-and-snapshot · postgres-schema · api-and-control-surface | — | ✅ s1 |
| 4 | `m4-broadcast-pipeline` | The dispatch pipeline: 500k under channel budgets | senior | fan-out-without-500k-jobs · rate-limits-as-budgets · otp-vs-marketing · fallback-and-personalization | ★ `dispatch-pacing` | ✅ s1 |
| 5 | `m5-broadcast-failures` | Failures, control & the price of a duplicate | senior | crash-at-200k · pause-cancel-mechanics · statuses-and-retention · trade-offs-and-alternatives | — | ✅ s1 |

Figures shipped with s1: `broadcast-architecture`, `fallback-chain`.

### Section III — Task 2 · AI QC on an event log (`s2-event-log`)
| # | id | Module | Level | Topics (planned) | Sim | Status |
|---|---|---|---|---|---|---|
| 6 | `m6-event-log` | Why a log, not a queue | middle | queue-vs-log · four-independent-consumers · loss-vs-duplicates-here · topics-and-retention | — | ✅ s3 |
| 7 | `m7-consumers-replay` | Partitions, consumer groups & 30‑day replay | senior | partition-key-is-ordering · consumer-groups-and-offsets · replay-without-stopping-live · lag-as-a-dashboard | ★ `consumer-groups` | ✅ s3 |
| 8 | `m8-llm-pipeline` | The QC pipeline: LLM budget & backpressure | senior | scoring-within-15-min · cheap-vs-expensive-model-triage · batching-and-rate-limits · idempotent-scoring | — | ✅ s3 |

### Section IV — Task 3 · Slot booking on ACID (`s3-booking`)
| # | id | Module | Level | Topics (planned) | Sim | Status |
|---|---|---|---|---|---|---|
| 9 | `m9-booking-concurrency` | One slot, one buyer: concurrency on ACID | middle | schema-and-uniqueness · naive-check-then-insert-fails · constraint-vs-for-update-vs-advisory · fast-slot-listing | ★ `slot-race` | ✅ s4 |
| 10 | `m10-booking-holds` | Holds, reminders & deliberate simplicity | middle | hold-with-ttl · no-shows-and-freeing · reminders-via-task-a · why-no-kafka-here | `slot-states` fig | ✅ s4 |

Figures shipped with s4: `booking-architecture`, `slot-states`.

### Section V — Task 4 · Search over 2 years of dialogs (`s4-history`)
| # | id | Module | Level | Topics (planned) | Sim | Status |
|---|---|---|---|---|---|---|
| 11 | `m11-history-derived` | Source of truth vs derived search store | senior | pg-fulltext-ceiling · opensearch-as-projection · tenant-isolation-and-noisy-neighbor · query-shapes-and-facets | `history-architecture` fig | ✅ s5 |
| 12 | `m12-history-sync-gdpr` | Outbox sync, tiering, exports & GDPR‑delete | senior | outbox-vs-cdc · index-lag-and-rebuild · hot-warm-cold-tiering · async-exports · gdpr-delete-everywhere | ★ `outbox-indexer` | ✅ s5 |

Figures shipped with s5: `history-architecture`, `search-tiering`.

### Section VI — Feel the tools (`s5-tooling`)
| # | id | Module | Level | Topics (planned) | Sim | Status |
|---|---|---|---|---|---|---|
| 13 | `m13-transport-matrix` | Queue vs broker vs log: the decision matrix | middle | what-is-the-message · the-matrix · pg-redis-is-often-enough · when-nosql-earns-its-place | ★ `transport-picker` (M13) · `transport-compass` (`#/decide`) | ✅ s6 · s7 |
| 14 | `m14-playground` | The playground handbook | middle | how-to-run · bullmq-stand · rabbitmq-stand · kafka-stand · pg-redis-stand · opensearch-stand | — | ✅ handbook (all 5 stands live; topics 5–6 flipped s5) |

## E. Totals & asset budget
**6 sections · 14 modules · 6 interactives** (5 module hero sims — dispatch-pacing ✅,
consumer-groups ✅, slot-race ✅, outbox-indexer ✅, transport-picker ✅ — plus the page-level
`transport-compass` ✅ at `#/decide`, s7) · **9 figures ✅ · 93 glossary terms**. All 14 modules
authored (s6); `src/data/transportProfiles.ts` (s7) is the transport SSOT that powers both pickers
and **generates** the M13 matrix.

## F. Build order
1. ✅ **s1 (this session):** scaffold + shell port + golden chapter = Section II complete
   (M3–M5, `dispatch-pacing` sim + engine + golden test, 2 figures, glossary seed 50 terms).
2. ✅ **s2:** `_playground/` stands 01–03 (BullMQ, RabbitMQ, Kafka: compose + scenarios + "What to
   feel" checklists) + M14 draft (4 topics authored, 2 previews) + 7 glossary terms — the "touch it" track.
3. ✅ **s3:** Section III (M6–M8 authored) + `consumer-groups` sim; playground stand 03 feeds the examples.
4. ✅ **s4:** Section IV (M9–M10 authored) + `slot-race` sim + `booking-architecture`/`slot-states`
   figures + playground stand 04 (pg-redis booking race) + 12 glossary terms.
5. ✅ **s5:** Section V (M11–M12 authored) + `outbox-indexer` sim (+ engine + golden test) +
   `history-architecture`/`search-tiering` figures + playground stand 05 (pg-opensearch-s3) + 13
   glossary terms + M14 topics 5–6 flipped to live.
6. ✅ **s6:** Section VI M13 (queue vs broker vs log) + the **Transport Picker** on `#/decide`
   (`transport-picker` sim + engine + golden test) + Section I (M1 platform context, M2 the skeleton
   method) + 3 figures (`platform-architecture`, `skeleton-method`, `transport-decision`) + 6 glossary
   terms (88 total) + polish. **All 14 modules now authored.**
7. ✅ **s7:** the **Transport Compass** at `#/decide` — `transportProfiles.ts` (8 shapes × 8 axes
   SSOT), the shared `transportCompass.ts` engine (fit + adjustments + explicit disqualifiers +
   verdict + "what would flip it" + deep-link codec), the M13 Transport Picker refactored onto it
   (core 4, task presets — same winners), the M13 matrix **generated** from the SSOT (8×8), 10
   archetype presets, 2 golden tests, +5 glossary terms (93).
8. **s8 (next, optional):** study tools (flashcards/quiz/interview/review), the meta code-split when
   bundle size warrants, and a PDF pack — the remaining deferred tracks.
