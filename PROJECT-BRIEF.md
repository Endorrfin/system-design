# PROJECT BRIEF — the ideal commission for this guide

> **What this is.** The single *upstream* instruction that, handed to a capable agent at the start, lets
> it build the whole guide with **near‑zero clarification**. It complements `CLAUDE.md`: this BRIEF is the
> **input** (what the commissioner wants and how they want you to work); `CLAUDE.md` is the **living
> contract** the agent maintains from it.
>
> **How to read it (agent):** treat §5 (locked decisions) and §10 (decision rights) as authoritative — do
> **not** re‑ask anything answered here.

---

## 0. TL;DR — the one‑paragraph commission

Build a **deep, interactive, bilingual (EN/UA) web guide to system design**, modelled on the
`../database guide` quality bar — **task-first**: four real design tasks from one multi‑tenant
messaging platform (ConnectiveOne‑style retail domain), each walked through the skeleton
*requirements → entities → schema → data flow → deep dive → failures/scale → trade‑offs*, plus a
"feel the tools" track (BullMQ / RabbitMQ / Kafka / PG+Redis / PG+OpenSearch+S3) with **live
emulation**: browser sims in the guide **and** a runnable `_playground/` (docker-compose + NestJS).
Audience: **middle → senior engineers** who must not just read the solutions but internalize *when
which tool is honest and why*. **Tier 1:** Vite + React 19 + TS (strict), static, GitHub Pages.
Work **plan‑first, golden quality, verify every session**. Decisions in §5 are locked.

## 1. Goal & why
The owner has four system‑design tasks (see `SOURCE-TASKS` in §4) and wants solutions a mid/senior
developer can *feel*: deeply argued designs ("why exactly this"), live emulation where it aids
understanding, and a glossary of every term used. The guide doubles as interview preparation and a
public portfolio piece.

## 2. Audience & outcomes
- **Primary:** middle → senior backend/fullstack engineers (Node/NestJS/PG background).
- **After reading, the user can:** (1) walk any of the four tasks end‑to‑end with justified
  trade‑offs; (2) pick between BullMQ / RabbitMQ / Kafka / plain PG+Redis / +NoSQL for a new problem
  and defend the choice; (3) reproduce the key mechanics (rate‑pacing, replay, hot‑slot locking,
  outbox sync, GDPR‑delete) in code.
- **Success = depth + learning‑UX + correctness**, in that order.

## 3. References & quality bar (what "golden" means)
- **Gold standard:** `../database guide` — data‑driven modules, hero simulators, verified facts.
  Reuse its architecture and component patterns (the shell was ported from it in s1).
- **"Golden" for one module =** clear mental model + prose that teaches + ≥1 diagram + ≥1 table +
  key points + pitfalls + interview Q&A + cross‑links + **verified sources**, in **both languages**,
  typechecking and building clean.

## 4. Scope
- **In:** the four tasks (1 Smart Broadcasting / 2 AI QC event log / 3 slot booking / 4 dialog
  history & search), the shared platform context (Task A summary), the tooling track (queue vs
  broker vs log matrix + playground), glossary of all encountered terms, mental‑models gallery.
- **Curriculum source:** `SOURCE-TASKS` = the owner's task file
  (`backend/apps/test-task/system-design-tasks/info.txt`, mirrored into the section intros). It is
  the **seed** — cover it fully, and go beyond where depth helps (e.g. verified provider limits).
- **Weighting:** the four task sections get the deepest treatment; Section I is a light on‑ramp;
  Section VI distills, not re‑teaches.
- **Out (for now):** study tools (flashcards/quiz/interview pages), PDF export, meta code‑split —
  revisit when content lands.

## 5. Locked decisions — DO NOT re‑ask
| Topic | Decision |
|---|---|
| **Stack** | Vite + React 19 + TypeScript (strict). No router lib (hash router). All content static. |
| **Content model** | SSOT `src/data/concepts.ts` + per‑module `src/data/modules/*`; `Section → Module → Topic → Block`. |
| **Language** | Bilingual **EN/UA** with a runtime toggle. **All technical terms stay English** in both. Author EN first, UA second. |
| **Emphasis** | Task‑first: sections II–V are the four tasks on one skeleton; VI distills tool choice. |
| **Theme** | Dark editorial (ported tokens); fonts **Fraunces** · Inter · JetBrains Mono. Section accents: query/accent/dist/commit/analytics/storage vars. |
| **Interactivity** | Curated sims only, ~5 signature: `dispatch-pacing` ✅ · consumer‑groups · slot‑race · outbox‑indexer · transport‑picker. Diagram‑first elsewhere. Reduced‑motion fallback everywhere. |
| **Live emulation** | Two layers: browser sims (above) **and** `_playground/` in‑repo — docker-compose + NestJS/TS stands: 01‑bullmq, 02‑rabbitmq, 03‑kafka, 04‑pg‑redis (booking race), 05‑pg‑opensearch‑s3. Playground is out of the SPA build (eslint/tsc ignore it). |
| **Deploy** | GitHub Pages via Actions. Repo `system-design-comprehensive-guide` @ `endorrfin` → `https://endorrfin.github.io/system-design-comprehensive-guide/`. `vite base:'./'` + `.nojekyll`. |
| **Golden module** | Section II (Task 1 · Smart Broadcasting, M3–M5) + the `dispatch-pacing` sim — shipped in s1. |
| **Tooling** | Node 22 LTS; TS strict; ESLint clean; `npm run verify` green every session. |

## 6. Constraints & non‑negotiables
- **Correctness mandate.** Web‑search and verify **every version‑sensitive fact** per module
  (provider limits, broker features, versions); fill `sources`; never trust memory. Numbers given
  by the task brief (500k ≤ 2 h, SMS 100/s, OTP ≤ 5 s…) are *requirements* — cite them as such.
- **Content only in `src/data/*`** — never hand‑edit rendered output.
- **Accessibility:** keyboard nav, focus rings, ARIA on sims, `prefers-reduced-motion` fallback.
- **Bilingual integrity:** every human‑readable string is `Localized {en;uk}`; no missing language.
- **Security framing** where the domain touches it (webhook signatures, tenant isolation, PII).
- **Sandbox gotchas:** Linux sandbox blocks `unlink` (build/verify in a scratch copy; don't git
  against the live repo); owner runs `npm install` + deploy. `_examples/` excluded from git.

## 7. Deliverables
The web guide (primary) · bilingual `README.md` · `CLAUDE.md` current · `CURRICULUM.md` current ·
`_playground/` stands with per‑stand READMEs (sessions s2+).

## 8. Working agreement
- **Plan → approve → build.** Big steps get a plan signed off before implementation.
- **Cadence:** ~one section or 1–2 modules per session, **golden quality**; speed last.
- **Verify every session:** `npm run verify` + fact spot‑check.
- **The 8 working rules:** (1) specific not generic; (2) brief "why"; (3) describe change + why
  before doing it; (4) mark edits `// CHANGED (sN):`; (5) lint‑aware; (6) reliability/security/
  best‑practice first; (7) ask when unclear; (8) challenge wrong/partial reasoning.
- **Branch/commit:** branch `sN-short-topic`; concise imperative commit messages.
- **Session summary:** (1) what was done; (2) branch + commit + description; (3) challenges/questions.

## 9. Definition of Done
- **Per module:** all topics authored EN+UA; mental model, key points, pitfalls, see‑also, sources;
  planned diagrams/tables/sim present; typecheck + lint + check:data + test + smoke + build clean.
- **Per session:** the above for the session's scope + verification run + summary + status log.
- **Project:** all 14 modules authored; 5 signature sims + landing + Transport Picker; global
  search, glossary, mental‑models; playground stands 01–05 runnable; bilingual QA; deployed.

## 10. Decision rights
- **Decide yourself:** component structure & naming; micro‑UX & copy wording; diagram types; colors
  within the ported palette; block ordering; verification details; playground image choices
  (e.g. Kafka KRaft single node, MinIO for S3) as long as they run on Apple Silicon via Docker.
- **Ask me first:** changing scope (adding/dropping modules/sections); changing stack, theme, or
  language policy; anything changing the published URL or breaking the data contract; spending
  money; destructive/irreversible actions; product facts web search can't resolve.

## 11. Clarifying questions — answered for this guide
Reader = middle/senior engineer (owner + public) · Public portfolio: yes · Success = "I can feel
when which tool is right" · Boundaries: the 4 tasks + tooling track; Task A itself only as context ·
Seed = owner's task file; go beyond it with verified facts · Deepest: sections II–V · Freshness:
web-verify per session · Format: Tier‑1 SPA + in‑repo playground · Interactivity: ~5 signature sims
+ runnable stands · Languages: EN/UA, terms stay English · Theme: ported dark editorial · A11y: per
standard · Stack/hosting: locked in §5 · Reuse: database guide shell · Cadence: quality over speed ·
Plan‑first: yes · Verification: `npm run verify` + fact spot‑check · Content edits: `src/data/*`
only · Decision rights: §10 · Session report: 3‑part summary · Hard constraints: sandbox §6 ·
Exemplar: `../database guide`.

## 12. How to start a session (bootstrap ritual)
1. Read `CLAUDE.md` fully, then the relevant `CURRICULUM.md` section(s), then existing
   `src/components/*` + `src/data/*` patterns.
2. Confirm the session's target modules (from the roadmap) and restate the plan briefly.
3. Build to the golden bar; **web‑verify** every version‑sensitive fact and fill `sources`.
4. Verify: `npm run verify` (in a scratch copy; don't touch the live `.git`).
5. Update the `CLAUDE.md` status log and deliver the 3‑part session summary.
