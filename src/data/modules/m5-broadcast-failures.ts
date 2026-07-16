import type { Module } from '../types';

/*
 * M5 · Smart Broadcasting — failures, control, trade-offs (Task 1, part 3 of 3).
 * Facts web-verified 2026-07-16 (see `sources`): BullMQ stalled-job mechanics (lockDuration 30 s
 * default, auto-renewed; stalledInterval; maxStalledCount default 1), pause/resume semantics;
 * RabbitMQ 4.x priorities (classic x-max-priority 1–255; quorum: 4.0 two-level fair-share, 4.3
 * strict 0–31), DLX; rabbitmq-delayed-message-exchange plugin ARCHIVED Apr 2026 (Mnesia removal);
 * Kafka has no per-message delay/priority (KIP-349 never adopted).
 */
export const m5: Module = {
  id: 'm5-broadcast-failures',
  num: 5,
  section: 's1-broadcasting',
  order: 3,
  level: 'senior',
  title: {
    en: 'Failures, control & the price of a duplicate',
    uk: 'Відмови, керування і ціна дубля',
  },
  tagline: {
    en: 'A worker dies at message 200,000. What happens next is the whole design.',
    uk: 'Worker гине на 200-тисячному повідомленні. Те, що станеться далі, — і є весь дизайн.',
  },
  readMins: 15,
  mentalModel: {
    en: 'Decide per traffic class which failure you buy: mark-then-send loses a few on crash (marketing), send-then-mark duplicates a few (OTP) — there is no third option without provider-side idempotency.',
    uk: 'Для кожного класу трафіку вибери, яку відмову купуєш: mark-then-send на падінні трохи втрачає (маркетинг), send-then-mark трохи дублює (OTP) — третього не існує без ідемпотентності на боці провайдера.',
  },
  topics: [
    {
      id: 'crash-at-200k',
      title: { en: 'The crash at message 200,000', uk: 'Падіння на 200-тисячному повідомленні' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Two recovery layers exist and must not be confused. **The queue layer**: a BullMQ job holds a Redis lock (`lockDuration`, default 30 s, auto-renewed at half-interval); if the worker process dies, the stalled-checker (every `stalledInterval`, default 30 s) returns the job to `waiting`, and another worker picks it up — after `maxStalledCount` stalls (default 1) it fails instead, so a *poison batch* cannot loop forever. **The data layer**: the batch job is re-run, but which recipients inside it were already sent? Redis cannot answer — the send happened against Telegram, not Redis. That answer lives in `campaign_recipients.send_state`, and *when* we write it defines the delivery semantics. For **marketing** we write **before** the call (`pending → sending`, then send, then `sending → sent`): if we crash mid-batch, re-delivery **skips** every row not in `pending` — rows stuck in `sending` are *unknown outcomes* that we deliberately count as `skipped`, buying "no duplicates" at the cost of a handful of possibly-lost messages. For **OTP** the order flips (send, then mark, with retries): a crash may re-send, and a duplicated OTP is annoying while a lost one locks a user out. One boolean of ordering encodes the whole reliability inversion.',
            uk: 'Є два шари відновлення, і їх не можна плутати. **Шар черги**: job BullMQ тримає lock у Redis (`lockDuration`, default 30 с, авто-подовжується на пів інтервалу); якщо процес worker’а гине, stalled-checker (кожні `stalledInterval`, default 30 с) повертає job у `waiting`, і його підхоплює інший worker — після `maxStalledCount` (default 1) job натомість фейлиться, тож *отруйний батч* не зациклиться. **Шар даних**: батч перезапущено, але хто всередині нього вже отримав повідомлення? Redis не відповість — відправка відбулась у Telegram, не в Redis. Відповідь живе в `campaign_recipients.send_state`, і те, *коли* ми її пишемо, визначає семантику доставки. Для **маркетингу** пишемо **до** виклику (`pending → sending`, потім send, потім `sending → sent`): якщо впали посеред батча, повторна доставка **пропускає** всі рядки не в `pending` — рядки, що застрягли в `sending`, це *невідомі результати*, які ми свідомо рахуємо як `skipped`, купуючи «нуль дублів» ціною жменьки можливо-втрачених. Для **OTP** порядок обернений (send, потім mark, з ретраями): падіння може повторити відправку — задубльований OTP дратує, а втрачений блокує вхід користувачу. Один порядок запису кодує всю інверсію надійності.',
          },
        },
        {
          kind: 'code',
          lang: 'typescript',
          code: `// Marketing batch processor: at-most-once by construction.
async function processMarketingBatch(job: Job<SendBatch>): Promise<void> {
  const { campaignId, recipients } = job.data;
  if ((await campaigns.getStatus(campaignId)) !== 'running') return; // pause/cancel: drain as no-op

  // 1. CLAIM first — only rows still 'pending' become ours. Re-delivered job re-claims nothing twice.
  const claimed = await db.query(
    \`UPDATE campaign_recipients SET send_state = 'sending'
      WHERE campaign_id = $1 AND id = ANY($2) AND send_state = 'pending'
      RETURNING id, channels, rendered_text\`,
    [campaignId, recipients.map(r => r.id)],
  );

  // 2. Send the claimed rows; mark each outcome individually.
  for (const r of claimed.rows) {
    const res = await telegram.send(r.channels.telegram, r.rendered_text);
    await markAttempt(r.id, res); // sent | failed(permanent → fallback hop) — M4.4
  }
}
// Crash between 1 and 2 leaves rows in 'sending': a sweeper later counts them as 'skipped'
// (unknown outcome). We LOSE a few, we never DOUBLE — the marketing contract.`,
          note: {
            en: 'The UPDATE…RETURNING claim is the idempotency core: a re-run of the same batch claims zero rows, so BullMQ’s at-least-once job redelivery becomes at-most-once message delivery.',
            uk: 'Claim через UPDATE…RETURNING — ядро ідемпотентності: повторний запуск того самого батча не заклеймить жодного рядка, тож at-least-once редоставка job’а в BullMQ стає at-most-once доставкою повідомлень.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'The queue redelivers jobs, not truths', uk: 'Черга редоставляє jobs, а не істину' },
          md: {
            en: 'Every broker in this guide — BullMQ, RabbitMQ, Kafka — gives you at-least-once *job/message processing* at best. Exactly-once *effects* are always built one layer up, from your own state transitions (the claim) or provider idempotency keys. If a design says "the queue guarantees exactly-once", the design is wrong somewhere else too.',
            uk: 'Кожен брокер у цьому гайді — BullMQ, RabbitMQ, Kafka — дає щонайбільше at-least-once *обробку job’ів/повідомлень*. Exactly-once *ефекти* завжди будуються шаром вище — з ваших власних переходів стану (claim) або ключів ідемпотентності провайдера. Якщо дизайн каже «черга гарантує exactly-once», дизайн помиляється і десь іще.',
          },
        },
      ],
    },
    {
      id: 'pause-cancel-mechanics',
      title: { en: 'Pause & cancel: honoring 30 seconds', uk: 'Пауза і cancel: як чесно тримати 30 секунд' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Three moving parts must stop: the **pacer** (checks campaign status at every tick — stops producing within one batch), the **queued batches** (each processor re-checks status on entry and drains as a no-op), and the **in-flight batch** (finishes its ≤ 30 s of work — we do not kill mid-send, because aborting an HTTP call after the provider accepted it is how duplicates are born on resume). The arithmetic: batch size = channel rate × a few seconds, so at most one batch (~seconds, worst case ≈ 30 s) of marketing leaves after the button — the contract holds by *sizing*, not by force. BullMQ’s `queue.pause()` exists and works (in-flight jobs finish, nothing new is picked), and it is the right tool for an **operational** freeze of a whole channel; campaign-level pause stays a **status check** because ten campaigns share one `mkt:telegram:bot-X` queue — pausing the queue would stop nine innocent neighbors. Cancel differs from pause only in being terminal: the pacer stops permanently, drained batches stay no-ops, the snapshot and counters remain for the report.',
            uk: 'Зупинитись мають три рухомі частини: **pacer** (перевіряє статус кампанії на кожному tick — перестає продукувати в межах одного батча), **батчі в черзі** (кожен processor перечитує статус на вході і зливається як no-op) та **in-flight батч** (дороблює свої ≤ 30 с — ми не вбиваємо посеред send’а, бо перерваний HTTP-виклик після того, як провайдер його прийняв, — це і є спосіб народити дубль на resume). Арифметика: розмір батча = темп каналу × кілька секунд, тож після кнопки виходить щонайбільше один батч (~секунди, в найгіршому разі ≈ 30 с) маркетингу — контракт тримається *розміром*, а не силою. `queue.pause()` у BullMQ існує і працює (in-flight дороблюються, нове не береться) — це правильний інструмент **операційного** заморожування цілого каналу; пауза кампанії лишається **перевіркою статусу**, бо десять кампаній ділять одну чергу `mkt:telegram:bot-X` — пауза черги зупинила б девʼятьох невинних сусідів. Cancel відрізняється від паузи лише термінальністю: pacer зупиняється назавжди, злиті батчі лишаються no-op, snapshot і лічильники живуть для звіту.',
          },
        },
        {
          kind: 'table',
          caption: { en: 'Who stops what, and how fast.', uk: 'Хто що зупиняє і як швидко.' },
          head: [
            { en: 'Layer', uk: 'Шар' },
            { en: 'Mechanism', uk: 'Механізм' },
            { en: 'Lag bound', uk: 'Межа лагу' },
          ],
          rows: [
            [
              { en: 'Pacer', uk: 'Pacer' },
              { en: 'Re-reads campaign status at every tick', uk: 'Перечитує статус кампанії на кожному tick' },
              { en: '≤ 1 batch of production', uk: '≤ 1 батч продукування' },
            ],
            [
              { en: 'Queued batches', uk: 'Батчі в черзі' },
              { en: 'Status check at processor entry → no-op drain', uk: 'Перевірка статусу на вході processor’а → злив у no-op' },
              { en: 'Seconds (queue depth is 2–3 batches)', uk: 'Секунди (глибина черги — 2–3 батчі)' },
            ],
            [
              { en: 'In-flight batch', uk: 'In-flight батч' },
              { en: 'Allowed to finish — never abort mid-send', uk: 'Дозволено дороби́ти — ніколи не рвати посеред send’а' },
              { en: '≤ ~30 s by batch sizing', uk: '≤ ~30 с завдяки розміру батча' },
            ],
            [
              { en: 'Whole channel (ops incident)', uk: 'Цілий канал (ops-інцидент)' },
              { en: '`queue.pause()` on the channel queue', uk: '`queue.pause()` на черзі каналу' },
              { en: 'Immediate for new pickups', uk: 'Миттєво для нових pickups' },
            ],
          ],
        },
      ],
    },
    {
      id: 'statuses-and-retention',
      title: { en: 'Status webhooks, the report & retention', uk: 'Webhook’и статусів, звіт і retention' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Delivery is asynchronous twice: we learn `delivered`/`read` from **provider webhooks** minutes-to-hours after sending, and providers retry webhooks, deliver them out of order and occasionally twice. The attempts table absorbs this with two rules: **idempotent upsert** keyed by `provider_msg_id`, and **monotonic status** (`sent < delivered < read` — a late `delivered` arriving after `read` must not regress the row; `failed` is terminal). Counters increment only on a *real* transition, so webhook duplicates cannot inflate the report. The live progress bar reads Redis counters (updated in the same code path) and the nightly reconciliation re-derives `campaign_counters` from attempts to heal any drift. Retention then follows M3’s schema: raw attempts live 90 days as monthly partitions and are dropped; `campaign_counters` — a few rows per campaign — live forever and *are* the historical report.',
            uk: 'Доставка асинхронна двічі: про `delivered`/`read` ми дізнаємось із **webhook’ів провайдерів** через хвилини-години після відправки, причому провайдери ретраять webhook’и, привозять їх не по порядку і зрідка двічі. Таблиця attempts поглинає це двома правилами: **ідемпотентний upsert** за ключем `provider_msg_id` і **монотонний статус** (`sent < delivered < read` — пізній `delivered` після `read` не має відкотити рядок; `failed` — термінальний). Лічильники інкрементуються лише на *справжньому* переході, тож дублі webhook’ів не роздують звіт. Живий progress bar читає лічильники Redis (оновлювані тим самим шляхом коду), а нічна звірка переобчислює `campaign_counters` з attempts і лікує будь-який дрейф. Retention далі йде за схемою M3: сирі attempts живуть 90 днів місячними партиціями і дропаються; `campaign_counters` — кілька рядків на кампанію — живуть назавжди і *є* історичним звітом.',
          },
        },
        {
          kind: 'code',
          lang: 'sql',
          code: `-- Idempotent, monotonic status ingestion (webhook handler).
INSERT INTO message_attempts AS ma (provider_msg_id, campaign_id, recipient_id, channel, status, created_at)
VALUES ($1, $2, $3, $4, $5, now())
ON CONFLICT (provider_msg_id) DO UPDATE
   SET status = EXCLUDED.status
 WHERE CASE ma.status WHEN 'sent' THEN 1 WHEN 'delivered' THEN 2 WHEN 'read' THEN 3 ELSE 9 END
     < CASE EXCLUDED.status WHEN 'sent' THEN 1 WHEN 'delivered' THEN 2 WHEN 'read' THEN 3 ELSE 9 END;
-- rowCount = 1 → a real transition → increment Redis + campaign_counters; rowCount = 0 → duplicate/out-of-order, ignore.`,
          note: {
            en: 'The WHERE clause is the monotonic guard: duplicates and late out-of-order webhooks update nothing, so they count nothing.',
            uk: 'WHERE — це монотонний запобіжник: дублі та запізнілі webhook’и нічого не оновлюють, отже нічого не рахують.',
          },
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'The response wave is someone else’s problem — by design', uk: 'Хвиля відповідей — чужа проблема, за задумом' },
          md: {
            en: 'After 500k messages land, thousands of replies surge back within minutes — into Task A’s inbound pipeline, not ours. Our only duty is not to *cause* its collapse: even sending pace (no end-of-campaign burst) and webhook ingestion that batches DB writes. Naming the boundary — "outbound ends at the provider; inbound is Task A’s queue" — is exactly the kind of scope-cut interviewers reward.',
            uk: 'Коли 500 тис. повідомлень приземлились, за лічені хвилини назад суне тисячі відповідей — у inbound-пайплайн задачі A, не наш. Наш єдиний обовʼязок — не *спричинити* його колапс: рівний темп відправки (без сплеску наприкінці кампанії) і прийом webhook’ів із батчуванням записів у БД. Назвати межу — «outbound закінчується на провайдері; inbound — черга задачі A» — саме той зріз scope, який цінують на співбесідах.',
          },
        },
      ],
    },
    {
      id: 'trade-offs-and-alternatives',
      title: { en: 'Trade-offs: BullMQ vs RabbitMQ vs Kafka here', uk: 'Trade-offs: BullMQ проти RabbitMQ проти Kafka тут' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'This workload is a **job queue** problem: delayed starts, per-queue rate limits, retries with backoff, pause/resume, and job-level state. **BullMQ** matches it natively on a stack that already runs Node + Redis — every primitive above is first-class, at the cost of Redis durability discipline (AOF `everysec`, `noeviction`) and single-language tooling. **RabbitMQ** brings heavier operational machinery and real routing (exchanges, DLX, per-message acks, prefetch); its priorities are queue-level (classic `x-max-priority` 1–255; quorum queues gained fair-share priorities in 4.0 and strict 0–31 priorities in 4.3) — but **delayed delivery is now a trap**: the community `rabbitmq-delayed-message-exchange` plugin was archived in April 2026 (its Mnesia store left the 4.3 line), leaving per-queue TTL + DLX with its head-of-line caveat, or commercial editions. **Kafka** is the honest mismatch: an append-only partitioned log with no per-message delay, no priorities (KIP-349 died), no job-level retry/state — you would rebuild the pacer, the limiter and the scheduler on top of a transport that resists all three. Kafka enters this platform in Task 2, where the shape of the problem *is* a log.',
            uk: 'Це workload **черги задач**: відкладені старти, per-queue rate limits, ретраї з backoff, pause/resume і стан на рівні job’а. **BullMQ** покриває його нативно на стеку, де вже є Node + Redis, — кожен примітив вище є first-class, ціною дисципліни durability Redis (AOF `everysec`, `noeviction`) і одномовного тулінгу. **RabbitMQ** приносить важчу операційну машинерію і справжню маршрутизацію (exchanges, DLX, per-message acks, prefetch); його пріоритети — на рівні черги (класичні `x-max-priority` 1–255; quorum-черги отримали fair-share пріоритети в 4.0 і строгі 0–31 у 4.3) — але **відкладена доставка тепер пастка**: ком’юніті-плагін `rabbitmq-delayed-message-exchange` заархівовано у квітні 2026 (його Mnesia-сховище випало з лінії 4.3), лишаючи per-queue TTL + DLX з його head-of-line застереженням або комерційні редакції. **Kafka** — чесна невідповідність: append-only партиційований лог без per-message delay, без пріоритетів (KIP-349 помер), без job-рівневого retry/стану — довелося б перебудувати pacer, limiter і планувальник поверх транспорту, який опирається всім трьом. Kafka заходить на цю платформу в задачі 2, де форма проблеми і *є* лог.',
          },
        },
        {
          kind: 'table',
          caption: { en: 'The task’s primitives against the three transports (verified July 2026).', uk: 'Примітиви задачі проти трьох транспортів (перевірено, липень 2026).' },
          head: [
            { en: 'Need', uk: 'Потреба' },
            { en: 'BullMQ v5', uk: 'BullMQ v5' },
            { en: 'RabbitMQ 4.x', uk: 'RabbitMQ 4.x' },
            { en: 'Kafka', uk: 'Kafka' },
          ],
          rows: [
            [
              { en: 'Delayed / scheduled start', uk: 'Відкладений / запланований старт' },
              { en: 'Native (`delay`, job schedulers)', uk: 'Нативно (`delay`, планувальники jobs)' },
              { en: 'Plugin archived (2026) → TTL+DLX pattern, head-of-line caveat', uk: 'Плагін заархівовано (2026) → патерн TTL+DLX із head-of-line застереженням' },
              { en: 'None — build your own scheduler', uk: 'Немає — будуйте власний планувальник' },
            ],
            [
              { en: 'Rate limit per sender identity', uk: 'Rate limit на ідентичність відправника' },
              { en: 'Native per-queue limiter (+ manual `rateLimit()`)', uk: 'Нативний per-queue limiter (+ ручний `rateLimit()`)' },
              { en: 'Manual: prefetch shapes concurrency, not rate', uk: 'Вручну: prefetch формує конкурентність, не темп' },
              { en: 'Manual, consumer-side entirely', uk: 'Повністю вручну на боці consumer’а' },
            ],
            [
              { en: 'Traffic classes (tx first)', uk: 'Класи трафіку (tx першим)' },
              { en: 'Two queues + one sender; or priorities 1…2²¹', uk: 'Дві черги + один sender; або пріоритети 1…2²¹' },
              { en: 'Two queues; classic priorities 1–255; quorum strict 0–31 (4.3)', uk: 'Дві черги; класичні пріоритети 1–255; quorum строгі 0–31 (4.3)' },
              { en: 'No priorities (KIP-349 not adopted)', uk: 'Пріоритетів немає (KIP-349 не прийнято)' },
            ],
            [
              { en: 'Pause / resume', uk: 'Пауза / resume' },
              { en: 'Native queue + worker pause', uk: 'Нативно: пауза черги і worker’а' },
              { en: 'Consumer cancel/stop; no queue-level pause primitive', uk: 'Cancel/stop consumer’а; примітиву паузи черги немає' },
              { en: 'Consumer can pause partitions; no job semantics', uk: 'Consumer може паузити партиції; семантики jobs немає' },
            ],
            [
              { en: 'Retry + backoff + poison handling', uk: 'Retry + backoff + обробка отрути' },
              { en: 'Native (`attempts`, exponential backoff, stalled→failed)', uk: 'Нативно (`attempts`, експоненційний backoff, stalled→failed)' },
              { en: 'Native via ack/nack + DLX', uk: 'Нативно через ack/nack + DLX' },
              { en: 'Manual (retry topics pattern)', uk: 'Вручну (патерн retry-топіків)' },
            ],
            [
              { en: 'Fit for this task', uk: 'Придатність для цієї задачі' },
              { en: '★ Recommended on a Node+Redis stack', uk: '★ Рекомендовано на стеку Node+Redis' },
              { en: 'Solid if polyglot consumers / routing needed', uk: 'Годиться, якщо потрібні поліглот-consumers / маршрутизація' },
              { en: 'Wrong shape — it is a log, not a job queue', uk: 'Не та форма — це лог, а не черга задач' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'BullMQ’s durability is Redis’s durability', uk: 'Durability BullMQ — це durability Redis' },
          md: {
            en: 'Queue state lives entirely in Redis: run it with `maxmemory-policy=noeviction` (BullMQ requires it — evicted job keys corrupt queues) and AOF `appendfsync everysec`, and accept that the last ≈1 s of enqueues can vanish in a hard crash. For marketing batches that is re-paced work, not lost truth — the snapshot and cursor in PG rebuild everything. That one sentence — "the queue is rebuildable, PG is the truth" — is why this design tolerates cheap queue durability.',
            uk: 'Стан черги живе цілком у Redis: запускайте його з `maxmemory-policy=noeviction` (BullMQ цього вимагає — виселені ключі jobs ламають черги) та AOF `appendfsync everysec` і прийміть, що остання ≈1 с enqueue’ів може зникнути при жорсткому падінні. Для маркетингових батчів це перепланована робота, а не втрачена істина — snapshot і курсор у PG відбудовують усе. Це одне речення — «черга відновлювана, істина в PG» — і є причиною, чому дизайн терпить дешеву durability черги.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'Queue redelivery (stalled jobs) restores *work*; your claim/state transitions in PG define *semantics* — mark-then-send for marketing (at-most-once), send-then-mark + retries for OTP (at-least-once).',
      uk: 'Редоставка черги (stalled jobs) відновлює *роботу*; ваші claim/переходи стану в PG визначають *семантику* — mark-then-send для маркетингу (at-most-once), send-then-mark + ретраї для OTP (at-least-once).',
    },
    {
      en: 'Pause/cancel hold their 30 s promise by sizing: pacer checks status every tick, processors no-op on entry, in-flight batches finish — never abort mid-send.',
      uk: 'Пауза/cancel тримають обіцянку 30 с розміром: pacer перевіряє статус щотік, processors стають no-op на вході, in-flight батчі дороблюються — ніколи не рвіть посеред send’а.',
    },
    {
      en: 'Webhook ingestion is idempotent (upsert by provider_msg_id) and monotonic (sent < delivered < read) — counters move only on real transitions.',
      uk: 'Прийом webhook’ів ідемпотентний (upsert за provider_msg_id) і монотонний (sent < delivered < read) — лічильники рухаються лише на справжніх переходах.',
    },
    {
      en: 'Retention by construction: 90-day monthly partitions for raw attempts, permanent tiny aggregates for the report.',
      uk: 'Retention за побудовою: місячні партиції на 90 днів для сирих attempts, вічні крихітні агрегати для звіту.',
    },
    {
      en: 'Transport choice follows the problem’s shape: job-queue primitives → BullMQ (or RabbitMQ); Kafka would force you to rebuild delay, priority and retry by hand.',
      uk: 'Вибір транспорту йде за формою задачі: примітиви черги задач → BullMQ (або RabbitMQ); Kafka змусила б вручну перебудувати delay, priority і retry.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Trusting job completion as delivery truth', uk: 'Довіра до завершення job’а як до істини доставки' },
      body: {
        en: 'A batch job that "completed" tells you nothing about which sends inside it happened before a crash-redelivery. Per-recipient state in PG (claim → outcome) is the only ledger; the queue is a work scheduler, not a journal.',
        uk: '«Завершений» батч-job нічого не каже про те, які send’и всередині відбулися до падіння-редоставки. Стан по одержувачу в PG (claim → результат) — єдиний журнал; черга — планувальник роботи, а не літопис.',
      },
    },
    {
      title: { en: 'Killing in-flight sends on pause', uk: 'Вбивство in-flight send’ів на паузі' },
      body: {
        en: 'Aborting an HTTP call the provider may have already accepted converts a pause into future duplicates. Let the in-flight batch finish; the 30 s contract is met by batch sizing, not by SIGKILL.',
        uk: 'Обрив HTTP-виклику, який провайдер міг уже прийняти, перетворює паузу на майбутні дублі. Дайте in-flight батчу доробитись; контракт 30 с виконується розміром батча, а не SIGKILL.',
      },
    },
    {
      title: { en: 'Counting webhooks instead of transitions', uk: 'Рахування webhook’ів замість переходів' },
      body: {
        en: 'Providers redeliver webhooks; incrementing "delivered" per webhook received inflates reports by percents. Increment only when the monotonic upsert actually changed a row.',
        uk: 'Провайдери редоставляють webhook’и; інкремент «delivered» на кожен отриманий webhook роздуває звіти на відсотки. Інкрементуйте лише коли монотонний upsert реально змінив рядок.',
      },
    },
    {
      title: { en: 'Designing around the archived RabbitMQ delay plugin', uk: 'Дизайн навколо заархівованого delay-плагіна RabbitMQ' },
      body: {
        en: 'Tutorials still recommend rabbitmq-delayed-message-exchange; it is unmaintained since April 2026 and incompatible with the 4.3 line. If your design needs delays on RabbitMQ, own the TTL+DLX pattern and its head-of-line caveat explicitly — or pick the transport that has delays natively.',
        uk: 'Туторіали досі радять rabbitmq-delayed-message-exchange; він без підтримки з квітня 2026 і несумісний із лінією 4.3. Якщо дизайну потрібні затримки на RabbitMQ — свідомо володійте патерном TTL+DLX і його head-of-line застереженням, або беріть транспорт із нативними затримками.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'A worker is SIGKILLed at message 200,000 of a 500k campaign. Trace everything that happens until the campaign finishes.',
        uk: 'Worker отримує SIGKILL на 200-тисячному повідомленні кампанії на 500 тис. Простежте все, що відбувається до завершення кампанії.',
      },
      a: {
        en: 'The in-flight batch’s Redis lock stops renewing; within ~stalledInterval the stalled checker returns the job to waiting; another worker picks it up. Its claim (`pending → sending`) re-selects only rows still pending, so already-claimed rows are skipped — no duplicates; rows stuck in `sending` are later swept to `skipped` as unknown outcomes. The pacer never died with the worker (or restarts and reads `cursor_id`), so batching continues from the checkpoint. Net effect: seconds of delay, a handful of skipped recipients, zero doubles — which is exactly the contract for marketing.',
        uk: 'Lock in-flight батча в Redis перестає подовжуватись; протягом ~stalledInterval stalled-checker повертає job у waiting; його бере інший worker. Його claim (`pending → sending`) вибирає лише рядки, що досі pending, тож уже заклеймлені пропускаються — дублів немає; рядки, що застрягли в `sending`, пізніше змітаються у `skipped` як невідомі результати. Pacer не вмирав разом із worker’ом (або рестартує і читає `cursor_id`), тож батчування триває з checkpoint’а. Підсумок: секунди затримки, жменька skipped, нуль дублів — рівно контракт маркетингу.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'Why is at-most-once right for the campaign but wrong for OTP, and where exactly is each implemented?',
        uk: 'Чому at-most-once правильний для кампанії, але хибний для OTP, і де саме реалізується кожен?',
      },
      a: {
        en: 'The cost function differs: a duplicate promo triggers complaints/unsubscribes while a 0.1% loss is invisible; a lost OTP blocks a login while a duplicate is merely odd. Implementation is the write order around the provider call in each processor: marketing claims state before sending (crash → skip), OTP sends before marking and retries with backoff (crash → possible resend). Same queue machinery, opposite one-line disciplines.',
        uk: 'Різні функції вартості: дубль промо — скарги/відписки, а втрата 0.1% невидима; втрачений OTP блокує вхід, а дубль лише дивний. Реалізація — порядок запису навколо виклику провайдера в кожному processor’і: маркетинг клеймить стан до відправки (падіння → skip), OTP шле до позначки і ретраїть із backoff (падіння → можливий повтор). Та сама машинерія черги, протилежні однорядкові дисципліни.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'Why not Kafka for this task, given the platform adopts it in Task 2 anyway?',
        uk: 'Чому не Kafka для цієї задачі, якщо платформа все одно бере її в задачі 2?',
      },
      a: {
        en: 'Because the primitives this task lives on — delayed start, per-identity rate limits, per-job retry/backoff, pause, priority classes — are exactly what a log does not provide: Kafka has no per-message delay or priority (KIP-349 was never adopted), and consumer offsets don’t express job state. You’d rebuild a job queue on top of a log while paying log operational costs. Task 2 has the inverse shape — multiple independent consumers replaying an ordered event stream — and there Kafka is the honest fit. Tool follows shape, not fashion.',
        uk: 'Бо примітиви, на яких живе ця задача, — відкладений старт, ліміти на ідентичність, retry/backoff на job, пауза, класи пріоритету — саме те, чого лог не дає: у Kafka немає per-message delay чи priority (KIP-349 так і не прийняли), а offsets consumer’ів не виражають стан job’а. Ви перебудували б чергу задач поверх логу, платячи операційну ціну логу. Задача 2 має обернену форму — кілька незалежних consumer’ів переграють упорядкований потік подій — і там Kafka чесно пасує. Інструмент іде за формою, не за модою.',
      },
      level: 'staff',
    },
  ],
  seeAlso: ['m3-broadcast-model', 'm4-broadcast-pipeline', 'm6-event-log', 'm13-transport-matrix'],
  sources: [
    { title: 'BullMQ — stalled jobs (lockDuration, stalledInterval, maxStalledCount)', url: 'https://docs.bullmq.io/guide/workers/stalled-jobs' },
    { title: 'BullMQ — pausing queues (in-flight jobs finish)', url: 'https://docs.bullmq.io/guide/workers/pausing-queues' },
    { title: 'BullMQ — retrying failing jobs (attempts, exponential backoff)', url: 'https://docs.bullmq.io/guide/retrying-failing-jobs' },
    { title: 'BullMQ — Redis compatibility (noeviction required)', url: 'https://docs.bullmq.io/guide/connections' },
    { title: 'RabbitMQ — priority queues (classic 1–255; quorum strict 0–31 in 4.3)', url: 'https://www.rabbitmq.com/docs/priority' },
    { title: 'RabbitMQ — dead letter exchanges (DLX)', url: 'https://www.rabbitmq.com/docs/dlx' },
    { title: 'rabbitmq-delayed-message-exchange — repository archived Apr 2026', url: 'https://github.com/rabbitmq/rabbitmq-delayed-message-exchange' },
    { title: 'RabbitMQ — TTL (per-message TTL head-of-line caveat)', url: 'https://www.rabbitmq.com/docs/ttl' },
    { title: 'Apache Kafka — introduction (ordered partitioned log)', url: 'https://kafka.apache.org/intro' },
    { title: 'KIP-349: Priorities for Source Topics (never adopted)', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-349%3A+Priorities+for+Source+Topics' },
  ],
};
