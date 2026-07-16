import type { Module } from '../types';

/*
 * M14 · The playground handbook (Section VI, part 2 of 2). CHANGED (s5): all five stands are live —
 * topics 5–6 flipped from previews to the shipped 04-pg-redis (s4) and 05-pg-opensearch-s3 (s5).
 * Facts web-verified 2026-07-16 (see `sources`): BullMQ 5.80.x priority/stalled semantics;
 * RabbitMQ 4.3 strict 32-level quorum priorities (default band 4, x-max-priority classic-only),
 * quorum x-delivery-limit default 20 since 4.0; Kafka 4.x KRaft-only + KIP-896 protocol removals;
 * kafkajs unmaintained since 2023 → @confluentinc/kafka-javascript 1.10.x (KafkaJS-compatible API);
 * images apache/kafka:4.3.0, rabbitmq:4.3-management, redis:8-alpine, ghcr.io/kafbat/kafka-ui (arm64 ✓).
 */
export const m14: Module = {
  id: 'm14-playground',
  num: 14,
  section: 's5-tooling',
  order: 2,
  level: 'middle',
  title: { en: 'The playground handbook', uk: 'Хендбук playground’а' },
  tagline: {
    en: 'docker-compose stands for BullMQ, RabbitMQ, Kafka, PG+Redis and PG+OpenSearch+S3 — what to run and what to feel.',
    uk: 'docker-compose стенди для BullMQ, RabbitMQ, Kafka, PG+Redis і PG+OpenSearch+S3 — що запускати і що відчути.',
  },
  readMins: 12,
  mentalModel: {
    en: 'You do not understand a broker until you have killed its consumer mid-batch and watched what happens — the stands exist for that.',
    uk: 'Ти не розумієш брокер, доки не вбив його consumer посеред батча і не подивився, що станеться, — стенди існують саме для цього.',
  },
  topics: [
    // ── 1 · How to run ─────────────────────────────────────────────────────────────────────
    {
      id: 'how-to-run',
      title: { en: 'How to run the stands', uk: 'Як запускати стенди' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The guide’s "live emulation" has two layers. The **browser sims** (like M4’s dispatch-pacing) show a *mechanism* in isolation, deterministic and safe. The **`_playground/` stands** are the opposite kind of honest: real software in Docker, real clients in TypeScript, and *you* as the failure injector. Each stand is a self-contained folder — `docker-compose.yml` + `package.json` + scenario scripts — that never imports from the guide and is ignored by its toolchain. The ritual is always the same: `npm install`, `npm run up` (compose with health-checked `--wait`), then scenarios `npm run s01…s05`. Only the BullMQ stand needs a second terminal (a standing worker — that is itself the lesson: BullMQ *is* your process). Everything runs local on Apple Silicon; no cloud, no accounts.',
            uk: '«Live emulation» у guide має два шари. **Browser-сими** (як dispatch-pacing у M4) показують *механізм* в ізоляції — детерміновано і безпечно. **Стенди `_playground/`** чесні протилежним чином: справжній софт у Docker, справжні клієнти на TypeScript, а *ти* — інжектор відмов. Кожен стенд — самодостатня папка: `docker-compose.yml` + `package.json` + сценарії; вона не імпортує нічого з guide і невидима для його toolchain. Ритуал завжди той самий: `npm install`, `npm run up` (compose з health-checked `--wait`), далі сценарії `npm run s01…s05`. Лише BullMQ-стенд потребує другого термінала (постійний worker — і це сам по собі урок: BullMQ *є* твоїм процесом). Усе працює локально на Apple Silicon; без хмар і акаунтів.',
          },
        },
        {
          kind: 'table',
          head: [
            { en: 'Stand', uk: 'Стенд' },
            { en: 'Infra (compose)', uk: 'Інфра (compose)' },
            { en: 'Ports', uk: 'Порти' },
            { en: 'Feeds', uk: 'Живить' },
            { en: 'Status', uk: 'Статус' },
          ],
          rows: [
            [
              { en: '01-bullmq', uk: '01-bullmq' },
              { en: 'redis:8-alpine (BullMQ is a library, not a server)', uk: 'redis:8-alpine (BullMQ — бібліотека, не сервер)' },
              { en: '6379 · Bull Board 3010', uk: '6379 · Bull Board 3010' },
              { en: 'M4, M5', uk: 'M4, M5' },
              { en: '✅ ready (s2)', uk: '✅ готовий (s2)' },
            ],
            [
              { en: '02-rabbitmq', uk: '02-rabbitmq' },
              { en: 'rabbitmq:4.3-management', uk: 'rabbitmq:4.3-management' },
              { en: '5672 · UI 15672 (guest/guest)', uk: '5672 · UI 15672 (guest/guest)' },
              { en: 'M5, M13', uk: 'M5, M13' },
              { en: '✅ ready (s2)', uk: '✅ готовий (s2)' },
            ],
            [
              { en: '03-kafka', uk: '03-kafka' },
              { en: 'apache/kafka:4.3.0 (single KRaft node) + kafbat UI', uk: 'apache/kafka:4.3.0 (один KRaft-вузол) + kafbat UI' },
              { en: '9092 · UI 8080', uk: '9092 · UI 8080' },
              { en: 'M6–M8', uk: 'M6–M8' },
              { en: '✅ ready (s2)', uk: '✅ готовий (s2)' },
            ],
            [
              { en: '04-pg-redis', uk: '04-pg-redis' },
              { en: 'postgres:18 + redis:8 — the booking race', uk: 'postgres:18 + redis:8 — гонка бронювань' },
              { en: '5432 · 6379', uk: '5432 · 6379' },
              { en: 'M9–M10', uk: 'M9–M10' },
              { en: '✅ ready (s4)', uk: '✅ готовий (s4)' }, // CHANGED (s5): stand 04 shipped in s4
            ],
            [
              { en: '05-pg-opensearch-s3', uk: '05-pg-opensearch-s3' },
              { en: 'postgres:18 + opensearch:3.7 + minio (S3)', uk: 'postgres:18 + opensearch:3.7 + minio (S3)' },
              { en: '5432 · 9200 · 9000/9001', uk: '5432 · 9200 · 9000/9001' },
              { en: 'M11–M12', uk: 'M11–M12' },
              { en: '✅ ready (s5)', uk: '✅ готовий (s5)' }, // CHANGED (s5)
            ],
          ],
          caption: {
            en: 'The five stands. Weight climbs on purpose: a Redis → a broker server → a "cluster" — feel the ops cost in your own `docker ps`.',
            uk: 'П’ять стендів. Вага росте навмисно: Redis → broker-сервер → «кластер» — відчуй ops-вартість у власному `docker ps`.',
          },
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'The method: predict → run → explain the diff', uk: 'Метод: передбач → запусти → поясни різницю' },
          md: {
            en: 'Every stand README has a **"What to feel"** checklist. Treat each item as an experiment: *write down* what you expect (how long will 240 jobs take at 30/s? who gets `order.failed`?), run it, then explain any difference. The learning lives in the diff, not in the green output. Running scenarios without predicting is tutorial theater.',
            uk: 'У README кожного стенда є чекліст **«What to feel»**. Стався до кожного пункту як до експерименту: *запиши*, що очікуєш (скільки триватимуть 240 jobs при 30/с? хто отримає `order.failed`?), запусти, поясни різницю. Навчання живе в цій різниці, а не в зеленому виводі. Сценарії без передбачення — театр туторіалів.',
          },
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'Not production templates', uk: 'Не шаблони для production' },
          md: {
            en: 'Single nodes, replication factor 1, `guest/guest`, no TLS, demo-tempo timeouts (BullMQ stall check 5s vs prod 30s; Kafka retention check 10s vs 5min). This is **deliberate**: minimal moving parts keep the mechanics visible. Copying any compose file here into production is a category error — the production versions of these decisions are what sections II–V argue about.',
            uk: 'Одиночні вузли, replication factor 1, `guest/guest`, без TLS, демо-темп таймаутів (stall check BullMQ 5с проти prod 30с; Kafka retention check 10с проти 5хв). Це **навмисно**: мінімум рухомих частин тримає механіку видимою. Копіювати будь-який compose звідси в production — категоріальна помилка; production-версії цих рішень — саме те, про що сперечаються розділи II–V.',
          },
        },
      ],
    },
    // ── 2 · BullMQ stand ───────────────────────────────────────────────────────────────────
    {
      id: 'bullmq-stand',
      title: { en: '01 · BullMQ: the queue as a budget', uk: '01 · BullMQ: черга як бюджет' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The stand stages M4’s central claims with real Redis. The worker is a **NestJS standalone app** (`@nestjs/bullmq` — the production shape of this stack: processor class, queue module), while producers stay plain scripts so `add`/`addBulk`/`priority`/`delay` remain visible. Five scenarios: **s01** a burst of 240 jobs drains at a flat 30/s because `limiter {max:30, duration:1000}` is **global per queue** — start a second worker and throughput *stays* 30/s (that is the per-bot budget semantics); **s02** five OTP jobs (priority 1) enqueued into 200 draining marketing jobs (priority 10) finish in seconds — and the gotcha: jobs *without* priority beat **all** prioritized jobs; **s03** delayed jobs fire on Redis’ clock, not your process’; **s04** pause is a flag that pickup respects — active jobs finish, nothing restarts; **s05** the M5 question by your own hand: `kill -9` the worker at ~40 of 120, restart, and watch `stalled` → re-processing → a `🔁 DUPLICATE` line from the idempotency ledger. At-least-once is not read about; it is witnessed.',
            uk: 'Стенд ставить центральні тези M4 на справжньому Redis. Worker — **NestJS standalone app** (`@nestjs/bullmq` — production-форма цього стека: клас-processor, модуль черги), а продюсери — прості скрипти, щоб `add`/`addBulk`/`priority`/`delay` лишалися видимими. П’ять сценаріїв: **s01** сплеск із 240 jobs зливається рівним 30/с, бо `limiter {max:30, duration:1000}` — **глобальний на чергу**: запусти другий worker — і throughput *залишиться* 30/с (це і є семантика бюджету «на бота»); **s02** п’ять OTP (priority 1), поставлені у 200 маркетингових (priority 10), завершуються за секунди — і gotcha: jobs *без* priority б’ють **усі** пріоритезовані; **s03** delayed jobs спрацьовують за годинником Redis, а не твого процесу; **s04** пауза — це прапорець, який поважає pickup: активні jobs доробляються, ніхто не стартує з нуля; **s05** питання M5 власноруч: `kill -9` worker’а на ~40 зі 120, рестарт — і дивись `stalled` → повторна обробка → рядок `🔁 DUPLICATE` від idempotency-реєстру. At-least-once тут не читають — його бачать.',
          },
        },
        {
          kind: 'table',
          head: [
            { en: 'Scenario', uk: 'Сценарій' },
            { en: 'You do', uk: 'Ти робиш' },
            { en: 'You feel', uk: 'Ти відчуваєш' },
            { en: 'Guide claim', uk: 'Теза guide' },
          ],
          rows: [
            [
              { en: 's01 rate-limit', uk: 's01 rate-limit' },
              { en: 'burst 240 jobs; optionally start a 2nd worker', uk: 'сплеск 240 jobs; опційно другий worker' },
              { en: 'flat 30/s histogram either way', uk: 'рівна гістограма 30/с в обох випадках' },
              { en: 'M4: limiter is per-queue = per-bot budget', uk: 'M4: limiter на чергу = бюджет на бота' },
            ],
            [
              { en: 's02 priorities', uk: 's02 priorities' },
              { en: 'inject 5 OTP into a draining campaign', uk: 'вкинь 5 OTP у кампанію, що зливається' },
              { en: 'OTP overtakes ~195 waiting jobs', uk: 'OTP обганяє ~195 очікуючих jobs' },
              { en: 'M4: two traffic classes, one budget', uk: 'M4: два класи трафіку, один бюджет' },
            ],
            [
              { en: 's03 delayed', uk: 's03 delayed' },
              { en: 'reminders at +3/6/9s', uk: 'нагадування на +3/6/9с' },
              { en: 'delayed → waiting → active on Redis’ clock', uk: 'delayed → waiting → active за годинником Redis' },
              { en: 'M4/M10: schedule is job state, not sleep()', uk: 'M4/M10: розклад — стан job’а, не sleep()' },
            ],
            [
              { en: 's04 pause/resume', uk: 's04 pause/resume' },
              { en: 'pause mid-drain for 3s', uk: 'пауза на 3с посеред зливу' },
              { en: 'in-flight finishes; resume continues, not restarts', uk: 'in-flight дороблюється; resume продовжує, не перезапускає' },
              { en: 'M5: control is queue state (≤30s SLA)', uk: 'M5: керування — стан черги (SLA ≤30с)' },
            ],
            [
              { en: 's05 kill -9', uk: 's05 kill -9' },
              { en: 'kill the worker at ~40/120, restart', uk: 'убий worker на ~40/120, перезапусти' },
              { en: 'stalled → re-run → 🔁 DUPLICATE; finishes at 120', uk: 'stalled → повтор → 🔁 DUPLICATE; фініш на 120' },
              { en: 'M5: at-least-once ⇒ idempotency is mandatory', uk: 'M5: at-least-once ⇒ idempotency обов’язкова' },
            ],
          ],
        },
        {
          kind: 'code',
          lang: 'typescript',
          code: `// The duplicate detector (send.processor.ts) — the idempotency ledger M5 demands.
// SADD returns 0 if this job id was EVER processed before: after kill -9, the recovered
// job runs AGAIN, and this line is where "at-least-once" stops being an abstraction.
const firstTime = await this.redis.sadd(PROCESSED_SET, String(job.id));
if (firstTime === 0) {
  log(\`🔁 DUPLICATE side effect: job \${job.id} ran before — a real sender must dedupe HERE.\`);
}
await sleep(PROVIDER_LATENCY_MS); // the "provider call" — kill -9 lands in this window`,
          note: {
            en: 'In production the ledger key is a business idempotency key (campaign_id:recipient_id), not the queue’s job id — the queue id changes on manual re-enqueue; the business key must not.',
            uk: 'У production ключ реєстру — бізнесовий idempotency key (campaign_id:recipient_id), а не id job’а: id черги змінюється при ручному re-enqueue, бізнес-ключ — ні.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Demo-tempo timeouts', uk: 'Таймаути демо-темпу' },
          md: {
            en: 'The stand sets `lockDuration: 10s` / `stalledInterval: 5s` so recovery is visible in seconds; production defaults are 30s/30s. Tuning these *down* in production to "recover faster" is how you get **false stalls**: a worker that is merely busy loses its lock and a healthy job runs twice. The demo makes duplicates visible; bad tuning makes them common.',
            uk: 'Стенд ставить `lockDuration: 10с` / `stalledInterval: 5с`, щоб відновлення було видно за секунди; production-дефолти — 30с/30с. Крутити їх *вниз* у production «щоб швидше відновлювалось» — шлях до **фальшивих stall’ів**: просто зайнятий worker втрачає lock, і здоровий job виконується двічі. Демо робить дублі видимими; погане тюнінгування — частими.',
          },
        },
      ],
    },
    // ── 3 · RabbitMQ stand ─────────────────────────────────────────────────────────────────
    {
      id: 'rabbitmq-stand',
      title: { en: '02 · RabbitMQ: the smart broker', uk: '02 · RabbitMQ: розумний broker' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Now routing, redelivery accounting and retry limits move **into the server** — and you can *see* them in the management UI (15672). The stand is plain `amqplib` 2.x on purpose: `@nestjs/microservices` would hide exactly the mechanics we came to touch. Four scenarios: **s01** the producer publishes to an *exchange* and never names a queue — one `order.failed` fans out through three bindings (`#`, `order.*`, `*.failed`) while an unroutable key silently vanishes; **s02** `prefetch(30)` hoards a pile of unacked messages while `prefetch(1)` flows fairly, then a consumer dies holding 5 unacked messages and the broker returns them with **`redelivered=true`** — at-least-once, said to your face; **s03** the poison message: a **quorum queue** counts deliveries (`x-delivery-count`) and past `x-delivery-limit: 3` the *broker* dead-letters it through a DLX into a DLQ — the consumer wrote zero retry-counting code (since RabbitMQ 4.0 the limit even defaults to 20: poison handling became opt-out); **s04** RabbitMQ 4.3’s **32 strict priority levels** in quorum queues produce three clean bands — 9, then unmarked (treated as **4**), then 1.',
            uk: 'Тепер маршрутизація, облік redelivery і ліміти retry переїжджають **у сервер** — і їх *видно* в management UI (15672). Стенд — чистий `amqplib` 2.x навмисно: `@nestjs/microservices` сховав би саме ту механіку, яку ми прийшли помацати. Чотири сценарії: **s01** продюсер публікує в *exchange* і ніколи не називає чергу — один `order.failed` розходиться трьома bindings (`#`, `order.*`, `*.failed`), а немаршрутизований ключ тихо зникає; **s02** `prefetch(30)` жадібно набирає купу unacked повідомлень, поки `prefetch(1)` тече чесно; потім consumer помирає з 5 unacked — і broker повертає їх з **`redelivered=true`**: at-least-once, сказане в обличчя; **s03** poison message: **quorum queue** рахує доставки (`x-delivery-count`), і після `x-delivery-limit: 3` сам *broker* відправляє повідомлення через DLX у DLQ — consumer не написав жодного рядка підрахунку retry (з RabbitMQ 4.0 ліміт взагалі дефолтний — 20: обробка poison стала opt-out); **s04** **32 строгі рівні priority** у quorum queues RabbitMQ 4.3 дають три чисті смуги — 9, потім немарковані (трактуються як **4**), потім 1.',
          },
        },
        {
          kind: 'table',
          head: [
            { en: 'Scenario', uk: 'Сценарій' },
            { en: 'You feel', uk: 'Ти відчуваєш' },
            { en: 'Guide claim', uk: 'Теза guide' },
          ],
          rows: [
            [
              { en: 's01 topology', uk: 's01 topology' },
              { en: 'routing is broker config, not producer code; unroutable = dropped', uk: 'маршрутизація — конфіг broker’а, не код продюсера; unroutable = відкинуто' },
              { en: 'M13: queue-as-address (BullMQ) vs exchange-routing vs log', uk: 'M13: черга-як-адреса (BullMQ) проти exchange-routing проти логу' },
            ],
            [
              { en: 's02 ack/prefetch', uk: 's02 ack/prefetch' },
              { en: 'prefetch = personal backlog dial; death ⇒ redelivered=true', uk: 'prefetch — регулятор особистого backlog’а; смерть ⇒ redelivered=true' },
              { en: 'M5: at-least-once has a broker-side tripwire', uk: 'M5: в at-least-once є broker-side «сигналізація»' },
            ],
            [
              { en: 's03 DLX/poison', uk: 's03 DLX/poison' },
              { en: 'broker counts deliveries; DLQ holds the story in headers', uk: 'broker рахує доставки; DLQ зберігає історію в headers' },
              { en: 'M5: DLQ is a parking lot, not an error bin', uk: 'M5: DLQ — паркінг, а не смітник помилок' },
            ],
            [
              { en: 's04 priorities', uk: 's04 priorities' },
              { en: 'strict bands 9 → 4(default) → 1; x-max-priority ignored on quorum', uk: 'строгі смуги 9 → 4(default) → 1; x-max-priority ігнорується quorum' },
              { en: 'M13: same word "priority", different arithmetic per tool', uk: 'M13: те саме слово «priority» — різна арифметика в інструментах' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'The priority direction trap', uk: 'Пастка напрямку priority' },
          md: {
            en: 'AMQP: **higher number wins** (OTP = 9). BullMQ: **lower number wins** (OTP = 1). And the defaults differ too: unprioritized traffic *wins outright* in BullMQ but sits in the **middle band (4)** in RabbitMQ 4.3. A team running both (this platform does: Task 1 on a queue, Task 2 near a broker/log) should write the rule down once: *"OTP is priority 1 in BullMQ and 9 in AMQP"* — or mark nothing and use separate queues.',
            uk: 'AMQP: **виграє більше число** (OTP = 9). BullMQ: **виграє менше** (OTP = 1). Дефолти теж різні: непріоритезований трафік у BullMQ *виграє взагалі все*, а в RabbitMQ 4.3 сидить у **середній смузі (4)**. Команді, що тримає обидва (ця платформа саме така: задача 1 на черзі, задача 2 біля broker/логу), варто записати правило один раз: *«OTP — це priority 1 у BullMQ і 9 в AMQP»* — або не маркувати нічого і тримати окремі черги.',
          },
        },
      ],
    },
    // ── 4 · Kafka stand ────────────────────────────────────────────────────────────────────
    {
      id: 'kafka-stand',
      title: { en: '03 · Kafka: the log that remembers', uk: '03 · Kafka: лог, що пам’ятає' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'One KRaft node (broker+controller in a single container — ZooKeeper ended with Kafka 4.0) plus kafbat UI. Four scenarios, four log-truths: **s01** key = `dialogId` ⇒ one partition ⇒ per-dialog order — the *only* ordering Kafka promises and exactly what Task 2 needs; unkeyed messages go wherever the partitioner likes (*no key, no contract*), and re-running the scenario shows last run’s events still sitting in the topic — a log remembers; **s02** two groups each receive 100% of a batch (fan-out *across* groups) while a second member inside the QC group splits partitions after a rebalance (competition *within* a group) — with the ceiling stated out loud: partition count, chosen on day one, is every future consumer’s parallelism budget; **s03** the hero: lag drains in visible steps, then a **new group** `qc-replay-v2` re-reads the entire history while the live group idles at lag 0 and both receive fresh events — Task 2’s "re-score 30 days without stopping live" as a 40-second experiment, with rollback = keep the old group; **s04** ten unconsumed events vanish after ~a minute (retention.ms=30s + segment roll): **age deletes, consumption doesn’t** — and the flip side is why s03’s replay was possible at all.',
            uk: 'Один KRaft-вузол (broker+controller в одному контейнері — епоха ZooKeeper скінчилася з Kafka 4.0) плюс kafbat UI. Чотири сценарії — чотири істини логу: **s01** key = `dialogId` ⇒ одна partition ⇒ порядок у межах діалогу — *єдиний* порядок, який обіцяє Kafka, і рівно той, що потрібен задачі 2; повідомлення без ключа летять куди захоче partitioner (*немає ключа — немає контракту*), а перезапуск сценарію показує події минулого запуску досі в topic’у — лог пам’ятає; **s02** дві групи отримують по 100% батча (fan-out *між* групами), а другий учасник усередині QC-групи після rebalance ділить partitions (конкуренція *в межах* групи) — зі стелею вголос: кількість partitions, обрана в перший день, — це бюджет паралелізму кожного майбутнього споживача; **s03** герой: lag тане видимими сходинками, потім **нова група** `qc-replay-v2` перечитує всю історію, поки live-група стоїть на lag 0 і обидві отримують свіжі події — «перерахувати 30 днів без зупинки live» задачі 2 як 40-секундний експеримент, з rollback = просто лишити стару групу; **s04** десять неспожитих подій зникають за ~хвилину (retention.ms=30с + roll сегмента): **видаляє вік, а не споживання** — і зворотний бік цього — те, чому replay у s03 взагалі можливий.',
          },
        },
        {
          kind: 'table',
          head: [
            { en: 'Scenario', uk: 'Сценарій' },
            { en: 'You feel', uk: 'Ти відчуваєш' },
            { en: 'Guide claim', uk: 'Теза guide' },
          ],
          rows: [
            [
              { en: 's01 partitions', uk: 's01 partitions' },
              { en: 'per-key order inside one partition; ∅-key = partitioner’s whim', uk: 'порядок по ключу всередині однієї partition; ∅-ключ — примха partitioner’а' },
              { en: 'M7: the partition key IS the ordering contract', uk: 'M7: partition key і Є контрактом порядку' },
            ],
            [
              { en: 's02 groups', uk: 's02 groups' },
              { en: 'broadcast across groups, competition within; rebalance live', uk: 'broadcast між групами, конкуренція всередині; rebalance наживо' },
              { en: 'M7: four independent readers, one log', uk: 'M7: чотири незалежні читачі, один лог' },
            ],
            [
              { en: 's03 lag+replay ★', uk: 's03 lag+replay ★' },
              { en: 'lag as a health metric; replay under a new groupId, live untouched', uk: 'lag як метрика здоров’я; replay під новим groupId, live неторкнутий' },
              { en: 'M7/M8: offsets are bookmarks; replay = move a bookmark', uk: 'M7/M8: offsets — закладки; replay = пересунути закладку' },
            ],
            [
              { en: 's04 retention', uk: 's04 retention' },
              { en: 'unread events deleted by age; earliest offset jumps', uk: 'непрочитані події видалено за віком; earliest offset стрибає' },
              { en: 'M6: retention is a policy, not a promise', uk: 'M6: retention — політика, а не обіцянка' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Why not kafkajs', uk: 'Чому не kafkajs' },
          md: {
            en: 'kafkajs has had no release since early 2023, and Kafka 4.0 removed old protocol API versions (KIP-896) with reported group-coordination issues against 4.x brokers. The stand uses **`@confluentinc/kafka-javascript`** (GA, librdkafka-based, prebuilt binaries incl. darwin-arm64) through its KafkaJS-compatible API. The migration deltas that matter: config sits in a `kafkaJS:{}` block; `fromBeginning`/`autoCommit` are *consumer* config, not per-subscribe/run; consumers stop via `disconnect()`. Choosing a maintained client is itself a system-design decision — transports outlive libraries.',
            uk: 'kafkajs не має релізів з початку 2023, а Kafka 4.0 прибрала старі версії протоколу (KIP-896) — з відомими проблемами координації груп проти 4.x brokers. Стенд використовує **`@confluentinc/kafka-javascript`** (GA, на librdkafka, prebuilt-бінарники вкл. darwin-arm64) через його KafkaJS-сумісний API. Важливі дельти міграції: конфіг живе в блоці `kafkaJS:{}`; `fromBeginning`/`autoCommit` — конфіг *consumer’а*, а не per-subscribe/run; consumer зупиняється через `disconnect()`. Вибір живого клієнта — теж system-design рішення: транспорти живуть довше за бібліотеки.',
          },
        },
      ],
    },
    // ── 5 · PG+Redis stand (04-pg-redis) — CHANGED (s5): flipped preview → live (shipped s4) ─────
    {
      id: 'pg-redis-stand',
      title: { en: '04 · PG+Redis: the booking race (live)', uk: '04 · PG+Redis: гонка бронювань (live)' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Shipped in **s4** with Section IV (M9–M10). `postgres:18-alpine` + `redis:8-alpine`, plain `pg` + `ioredis` — no ORM, no NestJS, so you SEE the raw SQL. N concurrent buyers hammer ONE Saturday-noon slot: `npm run s01` runs the naive `check-then-insert` and *double-books it* under real concurrency; then s02–s04 fix it three ways — a partial `UNIQUE` index (`ON CONFLICT`), `SELECT … FOR UPDATE`, and `pg_advisory_xact_lock` — and you race them to feel optimistic (non-blocking, one winner) vs pessimistic (a queue behind the lock). s05 adds the 5-minute hold as a row with a TTL, a sweeper, and Redis as the ≤300 ms slot-list cache. The most modest stand is the most instructive: for Task 3 the honest answer is a *database*, and every broker from stands 01–03 would be decoration.',
            uk: 'Вийшов у **s4** із розділом IV (M9–M10). `postgres:18-alpine` + `redis:8-alpine`, чисті `pg` + `ioredis` — без ORM, без NestJS, тож ти БАЧИШ сирий SQL. N конкурентних покупців тиснуть на ОДИН суботній слот 12:00: `npm run s01` запускає наївний `check-then-insert` і *подвійно бронює* під реальною конкуренцією; далі s02–s04 лагодять трьома способами — частковий `UNIQUE` index (`ON CONFLICT`), `SELECT … FOR UPDATE` і `pg_advisory_xact_lock` — і ти влаштовуєш гонку, щоб відчути оптимістичне (без блокувань, один переможець) проти песимістичного (черга за локом). s05 додає 5-хвилинний hold як рядок із TTL, sweeper і Redis як кеш списку слотів ≤300 мс. Найскромніший стенд — найповчальніший: для Задачі 3 чесна відповідь — *база даних*, а будь-який broker зі стендів 01–03 був би декорацією.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'The stand that proves a negative', uk: 'Стенд, що доводить заперечення' },
          md: {
            en: 'Its lesson is what it does NOT need: no queue, no broker, no log. Run s01 and watch two buyers win the same slot at READ COMMITTED; run s02 and watch one partial unique index make overbooking impossible with no lock and no retry. That contrast — a database is enough — is the whole point of Task 3, and M9’s `slot-race` browser sim shows the same race deterministically.',
            uk: 'Його урок — те, що йому НЕ потрібно: ні черги, ні broker’а, ні логу. Запусти s01 і побач, як два покупці виграють той самий слот на READ COMMITTED; запусти s02 і побач, як один частковий unique index робить overbooking неможливим без локу й без retry. Цей контраст — бази даних досить — і є суттю Задачі 3, а browser-сим `slot-race` у M9 показує ту саму гонку детерміновано.',
          },
        },
      ],
    },
    // ── 6 · OpenSearch stand (05-pg-opensearch-s3) — CHANGED (s5): flipped preview → live ────────
    {
      id: 'opensearch-stand',
      title: { en: '05 · PG+OpenSearch+S3: the derived store (live)', uk: '05 · PG+OpenSearch+S3: похідне сховище (live)' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Shipped in **s5** with Section V (M11–M12). `postgres:18-alpine` (source of truth) + `opensearchproject/opensearch:3.7.0` (search projection, security disabled for local dev) + `minio/minio` (S3 for attachments/exports); plain `pg` + `@opensearch-project/opensearch` + `@aws-sdk/client-s3`, no ORM, so you SEE the raw SQL, the raw `_bulk`, and the raw S3 calls. `s01` writes messages and outbox rows in ONE transaction, then an indexer drains the outbox into OpenSearch keyed on the message `_id` (idempotent) — re-run it and the doc count does not move. `s02` *deletes the whole index* and rebuilds it from Postgres into a new version, swapping the read alias with search never going dark. `s03` runs a tenant-filtered search and shows the cross-tenant leak when you drop the filter. `s04` runs a **GDPR-delete** across PG, the index (`delete_by_query`) and S3 — three deletes, one workflow.',
            uk: 'Вийшов у **s5** із розділом V (M11–M12). `postgres:18-alpine` (source of truth) + `opensearchproject/opensearch:3.7.0` (пошукова проєкція, security вимкнено для локалки) + `minio/minio` (S3 для вкладень/експортів); чисті `pg` + `@opensearch-project/opensearch` + `@aws-sdk/client-s3`, без ORM, тож ти БАЧИШ сирий SQL, сирий `_bulk` і сирі S3-виклики. `s01` пише повідомлення й outbox-рядки в ОДНІЙ транзакції, потім indexer зливає outbox у OpenSearch за message `_id` (ідемпотентно) — перезапусти, і doc count не рухається. `s02` *видаляє весь index* і відбудовує його з Postgres у нову версію, перемикаючи read-alias так, що пошук жодного разу не гасне. `s03` запускає tenant-filtered пошук і показує cross-tenant витік, коли filter прибрати. `s04` виконує **GDPR-delete** по PG, index (`delete_by_query`) і S3 — три видалення, один workflow.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Sim for the mechanism, stand for the mess', uk: 'Сим для механізму, стенд для безладу' },
          md: {
            en: 'M12’s `outbox-indexer` browser sim shows the lag build and drain deterministically; this stand lets you feel the real thing — a genuine crash between the PG write and the index, a real alias swap, a real `delete_by_query`. Read the README’s "What to feel" checklist as experiments: predict, run, explain the diff. The core lesson is that the OpenSearch index is disposable — s02 deletes and rebuilds it from the source of truth, and search survives.',
            uk: 'Browser-сим `outbox-indexer` у M12 показує наростання й злив lag’а детерміновано; цей стенд дає відчути справжнє — реальне падіння між PG-записом і index’ом, реальний swap alias’а, реальний `delete_by_query`. Читай чекліст «What to feel» у README як експерименти: передбач, запусти, поясни різницю. Головний урок — index OpenSearch одноразовий: s02 видаляє й відбудовує його з source of truth, і пошук виживає.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'Stands exist to break things on purpose: every README checklist is an experiment (predict → run → explain the diff), not a tutorial.',
      uk: 'Стенди існують, щоб ламати навмисно: кожен чекліст README — експеримент (передбач → запусти → поясни різницю), а не туторіал.',
    },
    {
      en: 'Feel the weight ladder in `docker ps`: BullMQ is a library over a Redis; RabbitMQ is a server with an admin UI; Kafka is a cluster even when it is one node. Ops cost is part of "when which tool is honest".',
      uk: 'Відчуй драбину ваги в `docker ps`: BullMQ — бібліотека над Redis; RabbitMQ — сервер з admin UI; Kafka — кластер, навіть коли це один вузол. Ops-вартість — частина «коли який інструмент чесний».',
    },
    {
      en: 'One probe, three answers — kill the consumer: the queue re-runs the job (🔁 duplicate), the broker redelivers with `redelivered=true`, the log just keeps the bookmark where it was.',
      uk: 'Один зонд — три відповіді. Убий споживача: черга повторить job (🔁 дубль), broker передоставить із `redelivered=true`, лог просто залишить закладку де була.',
    },
    {
      en: 'Priority arithmetic is tool-local: BullMQ — lower wins, unprioritized wins outright; AMQP — higher wins, unmarked = band 4; Kafka — priorities do not exist. Same word, three systems.',
      uk: 'Арифметика priority локальна для інструмента: BullMQ — виграє менше, немарковане виграє все; AMQP — виграє більше, немарковане = смуга 4; Kafka — priority не існує. Одне слово, три системи.',
    },
    {
      en: 'Replay is the log’s superpower and the queue’s impossibility: a new consumer group re-reads history while live work continues — stand 03 does it in 40 seconds.',
      uk: 'Replay — суперсила логу і неможливість черги: нова consumer group перечитує історію, поки live-робота триває, — стенд 03 робить це за 40 секунд.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Tutorial theater', uk: 'Театр туторіалів' },
      body: {
        en: 'Running scenarios back-to-back and nodding at green output teaches nothing. The checklist items are experiments: commit to a prediction first — the learning is in the diff between your model and the console.',
        uk: 'Проганяти сценарії підряд і кивати на зелений вивід — нічого не вчить. Пункти чекліста — експерименти: спершу зафіксуй передбачення; навчання — у різниці між твоєю моделлю і консоллю.',
      },
    },
    {
      title: { en: 'Compose files promoted to production', uk: 'Compose-файли, підвищені до production' },
      body: {
        en: 'Single node, RF=1, guest/guest, no TLS, demo-tempo timeouts. Every one of those is a deliberate didactic simplification; each maps to a real decision argued in sections II–V. Copy the *reasoning*, never the YAML.',
        uk: 'Один вузол, RF=1, guest/guest, без TLS, демо-темп таймаутів. Кожне з цього — свідоме дидактичне спрощення; кожне відповідає справжньому рішенню, аргументованому в розділах II–V. Копіюй *міркування*, ніколи — YAML.',
      },
    },
    {
      title: { en: 'Transferring priority numbers between tools', uk: 'Перенесення чисел priority між інструментами' },
      body: {
        en: 'OTP is priority 1 in BullMQ and priority 9 in AMQP — and "no priority" means "first" in BullMQ but "band 4" in RabbitMQ 4.3. Moving a number unchanged between the two silently inverts your traffic classes.',
        uk: 'OTP — це priority 1 у BullMQ і priority 9 в AMQP, а «без priority» означає «першим» у BullMQ і «смуга 4» у RabbitMQ 4.3. Перенесене без змін число тихо інвертує твої класи трафіку.',
      },
    },
    {
      title: { en: 'Judging Kafka by a one-node stand', uk: 'Судити Kafka за одновузловим стендом' },
      body: {
        en: 'The stand shows semantics (partitions, groups, offsets, retention), not operations. The real Kafka tax — partition counts you cannot easily change, rebalance storms, capacity planning for retention — is exactly what M13’s matrix weighs against "PG+Redis is often enough".',
        uk: 'Стенд показує семантику (partitions, groups, offsets, retention), а не експлуатацію. Справжній податок Kafka — кількість partitions, яку так просто не зміниш, шторми rebalance, планування ємності під retention — саме те, що матриця M13 зважує проти «PG+Redis часто досить».',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'Using only local tools, how would you demonstrate to a junior what at-least-once delivery means in practice?',
        uk: 'Маючи лише локальні інструменти, як показати junior’у, що означає at-least-once на практиці?',
      },
      a: {
        en: 'Two ways from the playground. BullMQ stand, s05: kill -9 a worker mid-job; the stalled job is recovered and re-processed — a Redis SADD ledger prints 🔁 DUPLICATE for the side effect that ran twice. RabbitMQ stand, s02: a consumer dies holding unacked messages; the broker requeues them and the next consumer receives them flagged `redelivered=true`. Then show the cure in both worlds: an idempotency key checked at the consumer *before* the side effect.',
        uk: 'Два способи з playground’а. Стенд BullMQ, s05: kill -9 worker’а посеред job’а; stalled job відновлюється і обробляється повторно — SADD-реєстр у Redis друкує 🔁 DUPLICATE для side effect’а, що виконався двічі. Стенд RabbitMQ, s02: consumer помирає з unacked повідомленнями; broker повертає їх у чергу, і наступний consumer отримує їх із прапорцем `redelivered=true`. Потім показати ліки в обох світах: idempotency key, який consumer перевіряє *до* side effect’а.',
      },
      level: 'middle',
    },
    {
      q: {
        en: 'The QC rubric changed. Walk me through re-scoring the last 30 days of dialogs without stopping live scoring — mechanically.',
        uk: 'Рубрика QC змінилась. Проведи мене механікою перерахунку діалогів за останні 30 днів без зупинки live-оцінювання.',
      },
      a: {
        en: 'Deploy scorer-v2 subscribed under a NEW consumer group (or reset a dedicated replay group to the 30-day-ago offset via `offsetsForTimes`-style lookup). The live group’s offsets are untouched, so live scoring continues; the replay group chews history at its own pace — its lag is the progress bar. Write v2 scores to a versioned store, switch the dashboard when replay lag hits 0, keep the old group as instant rollback. Precondition from M6: transport retention ≥ 30 days. Stand 03, scenario s03 performs exactly this, minus the LLM.',
        uk: 'Розгорнути scorer-v2, підписаний під НОВОЮ consumer group (або скинути окрему replay-групу на offset 30-денної давнини через lookup у стилі `offsetsForTimes`). Offsets live-групи неторкнуті — live-оцінювання триває; replay-група жує історію у своєму темпі, її lag — прогрес-бар. Оцінки v2 писати у версіоноване сховище, перемкнути дашборд, коли lag replay сягне 0, стару групу лишити як миттєвий rollback. Передумова з M6: retention транспорту ≥ 30 днів. Стенд 03, сценарій s03, робить рівно це — мінус LLM.',
      },
      level: 'senior',
    },
  ],
  seeAlso: ['m13-transport-matrix', 'm4-broadcast-pipeline', 'm5-broadcast-failures', 'm7-consumers-replay'],
  sources: [
    { title: 'BullMQ docs — Prioritized jobs (1…2 097 152, lower = higher, no-priority first)', url: 'https://docs.bullmq.io/guide/jobs/prioritized' },
    { title: 'BullMQ docs — Stalled jobs (stall → waiting; limit → failed)', url: 'https://docs.bullmq.io/guide/workers/stalled-jobs' },
    { title: 'RabbitMQ 4.3 highlights — 32 strict priorities in quorum queues, default band 4', url: 'https://www.rabbitmq.com/blog/2026/04/23/rabbitmq-4.3-release' },
    { title: 'RabbitMQ docs — Priority support (x-max-priority is classic-only)', url: 'https://www.rabbitmq.com/docs/priority' },
    { title: 'RabbitMQ docs — Quorum queues (x-delivery-count / x-delivery-limit, default 20)', url: 'https://www.rabbitmq.com/docs/quorum-queues' },
    { title: 'Apache Kafka 4.0 release announcement (KRaft-only, ZooKeeper removed)', url: 'https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/' },
    { title: 'KIP-896 — Remove old client protocol API versions in Kafka 4.0', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-896%3A+Remove+old+client+protocol+API+versions+in+Kafka+4.0' },
    { title: 'confluent-kafka-javascript — MIGRATION.md (KafkaJS-compatible API deltas)', url: 'https://github.com/confluentinc/confluent-kafka-javascript/blob/master/MIGRATION.md' },
    { title: 'kafkajs #1752 — group coordination issue vs Kafka 4.0 (KRaft)', url: 'https://github.com/tulios/kafkajs/issues/1752' },
    { title: 'amqplib CHANGELOG — 1.x/2.x: bundled TS types, handler-error, Node ≥ 18', url: 'https://github.com/amqp-node/amqplib/blob/main/CHANGELOG.md' },
    { title: 'apache/kafka Docker image (4.3.0, arm64)', url: 'https://hub.docker.com/r/apache/kafka' },
    { title: 'kafbat/kafka-ui — maintained Kafka web UI', url: 'https://github.com/kafbat/kafka-ui' },
  ],
};
