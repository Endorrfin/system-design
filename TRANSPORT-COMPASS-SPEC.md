# Transport Compass — Requirements / ТЗ (draft)

> Working name: **Transport Compass** — a general, decoupled decision tool. It is a **new sibling** to
> the existing task-coupled **Transport Picker** (s6), **not a version bump**: both ship and coexist
> (§2b). Goal: a requirement-first, profile-based tool that ranks a curated set of transports and
> **argues each recommendation more richly** than the API Styles guide's `style-picker`
> (`lib/picker.ts` + `lib/compass.ts`) — while staying explicitly bounded against overengineering.
>
> **Status:** requirements draft — review, edit (esp. §11), hand to an implementation session. No code yet.
> (The filename keeps `V2` as an internal draft id; the product name is being decided — see §11.7.)

---

## 0. Огляд (UA, коротко)

Поточний Transport Picker (s6) — правильний движок, але прив'язаний до 4 задач і без reusable
profile-шару. Ми **лишаємо його** (він навчальний, у M13) і додаємо **новий інструмент — Transport
Compass** (§2b). Compass робить три речі: (1) **декуплінг** — generic-питання й архетипи замість «Task N»;
(2) **profile-модель** — кожен транспорт має інтринсивний профіль на осях можливостей (один SSOT,
що живить і picker, і матрицю M13); (3) **richer verdict** — top + runner-up + «when NOT» + «що
змінить рішення» + share-URL. Ключова межа: **без overengineering** — ≤8 кандидатів, ≤8 осей,
≤8 питань, статичні дані, без UI редагування ваг. Рішення, які треба ухвалити перед стартом, — у §11.

---

## 1. Goal & non-goals

**Goal.** A requirement-first tool: the user describes a workload in plain language (not "which task"),
and the picker ranks a curated set of message transports, explains *why* each rose or was ruled out,
names the runner-up and the honest "when NOT" boundary of the winner, and tells them the one answer
that would flip the decision. Deterministic, tested, bilingual, accessible, shareable.

**Non-goals (guardrails — see also §10):**
- ❌ Not a vendor encyclopedia. It ranks **shapes**, not products; ≤ 8 candidates total.
- ❌ Not coupled to ConnectiveOne Tasks 1–4. The engine, data and default copy use **generic**
  archetypes; task links are at most small "see it on a real task" footnotes.
- ❌ No user-editable weights UI, no live data, no external calls. Importance is **encoded**, not exposed.
- ❌ Not a rewrite. Reuse the s6 shell (sim harness, step-reveal, a11y, golden-test pattern); **refactor**.

**Definition of success:** a senior engineer with *no* knowledge of this guide's four tasks can answer
the questions, get a defensible recommendation with a counter-argument, and share the result by URL.

---

## 2. What we keep from v1 (s6) and what changes

`src/lib/transportPicker.ts` + `TransportPickerSim.tsx` + `DecidePage.tsx` + `test-transport-picker.ts`
already give us the right *bones*. Keep vs change:

| Area | v1 (keep / change) |
|---|---|
| Pure deterministic engine + golden test | **keep** the pattern |
| Step-by-step reveal (axis-by-axis) | **keep** — it is a teaching asset the Style Picker lacks |
| Hard **disqualifiers** ("ruled out at axis X") | **keep** as an explicit layer (better than implicit veto-deltas) |
| a11y, reduced-motion, bilingual | **keep** |
| Per-axis **hardcoded deltas** (magic numbers) | **change** → factor into a `TransportProfile` + fit/adjustments |
| Presets = **Task 1/2/3/4** | **change** → generic archetypes |
| Candidate set = **4** | **change** → curated ~8 (see §3) |
| Output = flat ranking | **change** → verdict card (top + runner-up + when-NOT + flip) |
| No shareable state | **change** → URL-hash deep-link |
| M13 matrix hand-written | **change** → **generate** the matrix from the profile SSOT (kills drift) |

---

## 2b. Two tools, not a version bump (Q2)

Keep the s6 **Transport Picker** *and* add the **Transport Compass** — they answer different questions,
so both earn their place:

| | **Transport Picker** (keep) | **Transport Compass** (new) |
|---|---|---|
| Purpose | teach the method on THIS platform | decide for ANY workload |
| Framing | the four tasks (worked examples) | generic archetypes, task-agnostic |
| Home | embedded in **M13** (Section VI) | its own page at **`#/decide`** + nav link |
| Depth | ranking + step-reveal | + verdict, why-not, trade-offs, deep-links, share |
| Candidates | the 4 this stack uses | curated 8 shapes (§3) |

The general **Compass** becomes the primary `#/decide` (a decision tool is exactly what "decide" means),
and the task-coupled **Picker** stays where it teaches best — inside M13, as "watch the four tasks
resolve." No `v1/v2`, no duplicated purpose; two lenses on the same profile SSOT (§4).

**Naming (confirm in §11.7).** Recommended **Transport Compass** — direction-finding across the
capability axes, and a deliberate nod to the API Styles *compass*. Alternatives: *Transport Decision
Studio*, *Transport Advisor*. The existing one stays **Transport Picker**.

---

## 3. Candidate set (the overengineering boundary lives here)

Include a candidate only if it represents a **distinct shape** an engineer would genuinely weigh.
Recommended set (**8**), each with a one-line identity:

1. **PostgreSQL + Redis** — no broker; a DB + cache (rows, `SKIP LOCKED` queue, `due_at` scheduler).
2. **BullMQ** — a work queue that is a *library on Redis you already run*.
3. **RabbitMQ** — a full message broker (rich routing, competing consumers).
4. **Kafka** — an event log (retained, replayable, N consumer groups).
5. **Redis Streams** — the log-lite middle ground on Redis you already run (consumer groups, no cluster).
6. **NATS / JetStream** — a lightweight, polyglot broker+stream with low ops.
7. **Managed cloud queue/stream** (SQS/SNS or Cloud Pub/Sub) — the "someone else runs it" ops axis.
8. **Temporal / durable workflow** — when the "message" is really a long-running orchestration / saga.

**Mapping your five suggestions (Q1).** Four are **in** as ranked candidates: **Redis Streams ✅**,
**NATS / JetStream ✅**, **managed cloud queue/stream ✅**, **Temporal ✅** (candidates 5–8, above).
The one that **stays out** as a candidate is **Outbox + CDC ❌** — you never choose it *instead of* a
transport; it rides on your DB (the source of truth) to keep a *derived* store in sync. So it appears
as a **verdict modifier** — a note like "… and sync your search index via an outbox" (§7) — not a row
in the ranking.

**Fully excluded** (stated so scope stays bounded): ActiveMQ, Pulsar, ZeroMQ, and the
Kinesis-vs-SQS-vs-SNS / per-cloud granularity — each collapses into an existing shape (a broker, a log,
or "managed cloud queue/stream"), so listing them would add near-duplicates, not decisions.

> **Decision for the user (§11.1):** keep all 8? Drop Temporal/cloud to stay at 6? My recommendation:
> ship all 8 — each is a real, non-overlapping shape, and 8 is still well under "encyclopedia."

---

## 4. Profile model (`src/data/transportProfiles.ts` — new SSOT)

Mirror the Style Picker's `compass.ts`: each candidate is a point in a small capability space. This is
the single source of truth that powers **both** the picker's *fit* and the **M13 matrix** (generated).

```ts
export type CapAxisId =
  | 'durability'        // ephemeral (0) ↔ durable/replicated (1)
  | 'perMessageControl' // none (0) ↔ delay+priority+rate built-in (1)
  | 'replayability'     // gone on ack (0) ↔ full retained replay (1)
  | 'fanOut'            // single consumer (0) ↔ many independent readers native (1)
  | 'ordering'          // none (0) ↔ per-key (0.5) ↔ total/global (1)
  | 'throughput'        // low tens/s (0) ↔ 100k+/s (1)
  | 'opsCost'           // nothing new (0) ↔ run a cluster (1)   [note: high = worse]
  | 'polyglotReach';    // node-only (0) ↔ any language / managed (1)

export type Shape = 'database' | 'work-queue' | 'broker' | 'log' | 'workflow';

export interface TransportProfile {
  key: string;               // stable id, e.g. 'kafka'
  name: string;              // display, identical in both languages ('Kafka')
  shape: Shape;              // categorical — drives the hard-disqualifier layer
  blurb: Localized;          // one honest line of identity
  axes: Record<CapAxisId, number>; // 0..1 on each axis above
  whenNot: Localized;        // the counter-argument shipped with every recommendation
  // optional: matrix-cell overrides where a number can't capture the nuance
  cells?: Partial<Record<CapAxisId, Localized>>;
}
```

- **8 axes** (cap here — do not add more without dropping one).
- Values are authored once, reviewed against the s1–s5 web-verified facts + the s6 KIP-932 note.
- `shape` is the categorical tag the disqualifier layer keys on (e.g. `shape !== 'database'` cannot own
  a "row that must not conflict").

---

## 5. Question model (`src/lib/transportPicker.ts` — refactored)

Generic, plain-language, **no task references**. Each answer contributes (a) `targets` on the capability
axes and (b) named `adjustments` (vetoes/boosts with reasons) — exactly the Style Picker's two-channel
design. Proposed **7 questions** (≤ 8 cap):

1. **What is the message, fundamentally?** work-to-finish · event-that-happened · a-record-that-must-not-conflict · a-long-running-process
2. **Must you re-read history later?** no · a recent window · the full history
3. **Per-message delay / priority / rate-limit?** not needed · some · heavy
4. **Who consumes it?** one of N workers · a few fixed readers · many, independent/evolving
5. **Ordering guarantee?** none · per key · strict global
6. **Which failure is worse?** a loss · a duplicate · both are catastrophic (→ exactly-one)
7. **Operational appetite / what you already run?** minimal (PG+Redis) · will run a broker · already on cloud · already on Kafka · polyglot shop

Hard-veto examples (encoded as `shape` rules, kept as the explicit disqualifier layer):
- message = *record that must not conflict* → every non-`database` shape ruled out.
- history = *full* → both work-queue candidates ruled out (a queue can't replay).
- message = *long-running process* → strongly favor `workflow`; penalize raw queue/log.

> Keep the current "×N-of-8 axes applied, watch it resolve" step animation over the **questions**.

---

## 6. Scoring

Pure function of `Answers`. Three layers, in order:

1. **Fit** — merge answered `targets` per axis (mean), then `fit = 1 − Σ|profile.axis − target| / nAxes`,
   scaled to 0..100 (100 when no axis is implied — the neutral state).
2. **Adjustments** — `Σ` named deltas for that candidate (boosts positive, vetoes large-negative), each
   carrying a bilingual reason. Track `raw = fit + Σδ` (unclamped, the ranking key) and a clamped 0..100
   `score` for display, so a boost is never erased by the cap.
3. **Disqualifiers** — a boolean hard layer from `shape` rules. A disqualified candidate is annotated
   ("ruled out at <question>") and **always sinks below every in-the-running candidate**, regardless of
   raw score.

Ranking: in-the-running first by `raw` desc, disqualified last by `raw` desc, ties broken by canonical
`TRANSPORTS` order (determinism).

**Close-call detection:** if `top.raw − runnerUp.raw < CLOSE_GAP` (e.g. 8) and neither is disqualified,
flag "close call — either works; the tie-breaker is <axis>."

**"What would flip this":** for each question, re-rank with each *other* option; report the smallest
single change that changes the #1 pick (or "nothing within one change" — a robust verdict). Pure, cheap,
and a genuinely senior touch.

---

## 7. Verdict / output (richer than v1)

```ts
interface Verdict {
  top: RankedTransport;        // name, shape, score, confidence
  runnerUp: RankedTransport;   // + one-line "why it lost"
  whenNot: Localized;          // the winner's honest boundary (from its profile)
  flip: { question: QuestionId; toOption: string; newWinner: string } | null; // "what would flip this"
  closeCall: boolean;
  ranked: RankedTransport[];   // full list, each with accumulated reasons (drives the step-reveal)
  modifiers?: Localized[];     // cross-cutting notes, e.g. "sync a derived store via an outbox"
}
```

UI verdict card: **TOP** (big) + shape + score + confidence → **runner-up** (muted, "lost because …")
→ **when NOT to use the winner** → **what would flip it** → collapsible full ranking (the current cards,
kept). Every recommendation ships with its own counter-argument — the m24 philosophy from API Styles.

---

## 7b. Why the Compass out-argues the Style Picker (Q3)

"Richer than the Style Picker" is a **depth** goal, not a count goal — padding to 12 transports would
only add near-duplicates (ActiveMQ ≈ RabbitMQ, Pulsar ≈ Kafka, Kinesis ≈ cloud-Kafka). We win on the
**quality of the argument per recommendation**, plus one asset the Style Picker doesn't have: **this
guide's own modules**. Every verdict must carry:

1. **A justification chain, not just a delta.** For the top pick *and* the runner-up: *requirement →
   the capability it demands → why this transport satisfies it and the other doesn't.* e.g. "you need
   a 30-day replay → that demands retained, re-readable history → Kafka keeps the log on disk and each
   reader owns an offset; a queue deletes on ack, so it *structurally* cannot."
2. **A trade-off ledger (gain ↔ pay).** Every choice costs something — name it: what the winner buys
   *and* what it charges (ops/on-call, at-least-once duplicates to dedupe, a cluster to run, cost per
   message). A recommendation without a price tag is marketing.
3. **Why-not, per candidate.** The runner-up gets a one-line "lost because…"; every *ruled-out*
   candidate keeps its disqualifier reason. The reader sees the whole field judged, not just the winner.
4. **The honest boundary (when-NOT).** From the profile — the winner's own counter-argument (Style
   Picker parity).
5. **What would flip it.** The single answer that changes the pick (§6) — turns a verdict into a map of
   the neighbourhood, not a dead end.
6. **Deep links into the guide (our edge).** Each verdict links the *reasoning* to where it is proven:
   the relevant module (M4 pacing · M6 log-vs-queue · M9 the row/constraint · M12 outbox · M13 the
   matrix), the glossary terms it uses, and the playground stand to *feel it live* ("run stand 03").
   The Style Picker recommends; the Compass recommends **and shows its work**, with a door into the
   guide's depth.
7. **Confidence.** Clear-cut vs close-call (§6) — the tool is honest about how much of the answer is a
   judgement call, the opposite of false precision.

Net: the Style Picker answers "which style, and one reason not to." The Compass answers "which transport,
*why it beats the runner-up, what it costs you, what would change the answer, where to go deeper, and how
sure I am*" — argued, sourced, and falsifiable. That is the bar.

---

## 8. UX

- **Presets = generic archetypes** (not tasks): fire-and-forget work · rate-limited outbound to a 3rd
  party · audit/analytics stream with replay · exactly-one reservation/ledger · fan-in from many
  polyglot services · long-running orchestration/saga · derived-store sync. Optional tiny footnote
  "≈ Task 1 in this guide" for continuity — never the primary framing.
- **Controls:** keep Play / Step / Reveal all / Reset + the axis counter and step-reveal.
- **Deep-link / share:** encode `Answers` in the URL hash (human-readable, e.g.
  `#/decide?msg=work&replay=window&control=heavy&…`), restore on load, update on change. Deterministic,
  shareable. (Router already parses `#/decide`; extend to read a query segment.)
- **Responsive:** the requirement grid must reflow to 1 column on mobile (audit item: the s6 sim uses a
  3-col `auto-fit` grid — verify < 640px).
- **a11y / reduced-motion / bilingual:** unchanged bar from v1.

---

## 9. Reuse & integration

- `transportProfiles.ts` is the SSOT. **Generate the M13 matrix table** (`the-matrix` topic) from it, so
  the module and the picker can never disagree. (Keep prose/callouts hand-written; generate the grid.)
- **Optional, DEFER by default:** a standalone "profile explorer" (a compass-style view to inspect each
  transport on the 8 axes). High value but scope-creep risk — leave to a later session unless trivial.
- Keep the `#/decide` route, the M13 `sim` embed, the registry key `transport-picker`, and the smoke
  canaries (`Kafka`, `BullMQ`). The sim file stays 1:1 with its registry key.

---

## 10. Determinism & test plan (`scripts/test-transport-picker.ts`, extended)

- **Determinism:** same `Answers` → byte-identical result; `step()` replays identically.
- **Archetype → expected winner** table (the v2 analogue of the four-task assertions):
  fire-and-forget→BullMQ · rate-limited-outbound→BullMQ/RabbitMQ · audit-stream-replay→Kafka ·
  reservation→PG+Redis · polyglot-fan-in→RabbitMQ/NATS · long-running→Temporal · derived-sync→PG+Redis (+outbox note).
- **Hard-veto correctness:** record→no non-database wins; full-replay→no work-queue wins; long-process→workflow present.
- **Coverage / no dead candidate:** every one of the 8 candidates wins *at least one* archetype
  (if not, its profile or an archetype is wrong — a real design check).
- **Data integrity:** every profile defines all 8 axes ∈ [0,1]; every question option targets valid axes;
  every candidate has a `whenNot`.
- **Flip accuracy:** the reported "what would flip this" actually changes the #1 when applied.
- **Property:** clamped `score ∈ [0,100]`; disqualified never rank above in-the-running.

`npm run verify` stays the gate (typecheck · lint · check:data · test · smoke · build), all green.

---

## 11. Open decisions for you (resolve at session start) / Рішення до старту

1. **Candidate set (§3).** Ship all 8, or trim (e.g. drop Temporal + cloud → 6)? — *рек.: усі 8.*
2. **The 4th shape.** Add `long-running-process → workflow (Temporal)` as a first-class branch (expands
   the mental model beyond queue/log/db)? — *рек.: так, це реальна 4-та форма, висока цінність.*
3. **Generate M13 matrix from the profile SSOT** (refactor M13's table)? — *рек.: так, вбиває drift.*
4. **Standalone profile explorer** (compass-style) — in scope or defer? — *рек.: defer.*
5. **Deep-link format** — human-readable query hash vs compact code? — *рек.: human-readable.*
6. **Task cross-links** — keep small "≈ Task N" footnotes on archetypes for continuity? — *рек.: так, дрібним шрифтом.*
7. **Naming (Q2).** Confirm the new tool's name — recommended **Transport Compass** (nods to the API
   Styles compass; "find your bearing across the axes"); alt. *Transport Decision Studio* / *Transport
   Advisor*. The existing task-coupled one stays **Transport Picker** (in M13). — *your call.*
8. **Coexistence (Q2).** Confirm: keep the task-coupled Picker in M13 *and* ship the general Compass at
   `#/decide` (rather than replace). — *рек.: залишити обидва.*
9. **Richness vs breadth (Q3).** Agree that "richer than Style Picker" = deeper argument per verdict
   (§7b) + guide deep-links, **not** more candidates? If you truly want more rows, the cap can go to ~10,
   but each must be a distinct shape (no ActiveMQ/Pulsar near-duplicates). — *рек.: глибина, не кількість.*

---

## 12. Acceptance criteria (DoD)

- Engine, data, and default UI copy contain **no** "Task 1/2/3/4" coupling (footnotes excepted).
- ≤ 8 candidates, ≤ 8 axes, ≤ 8 questions — the guardrails hold.
- Verdict shows top + runner-up (+ why) + when-NOT + what-would-flip; close-call handled.
- Deep-link round-trips (share a URL → identical state).
- M13 matrix is generated from `transportProfiles.ts` (single source).
- Golden test covers every archetype + every hard-veto + candidate coverage; `npm run verify` green.
- a11y, reduced-motion, bilingual, mobile-reflow verified.

---

## 13. Rough effort / shape of the session

One focused session: (1) author `transportProfiles.ts` (8 × 8 grid + whenNot, fact-checked); (2) refactor
`transportPicker.ts` to fit + adjustments + disqualifiers + verdict + flip; (3) extend the golden test;
(4) update `TransportPickerSim` (verdict card, presets, deep-link) + `DecidePage`; (5) generate the M13
matrix from the SSOT; (6) verify + visual QA. Comparable in size to the s6 picker build, since the shell
already exists.
