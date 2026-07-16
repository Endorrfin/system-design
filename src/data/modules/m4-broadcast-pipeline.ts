import type { Module } from '../types';

/*
 * M4 · Smart Broadcasting — the dispatch pipeline (Task 1, part 2 of 3). ★ signature module.
 * Facts web-verified 2026-07-16 (see `sources`): BullMQ worker `limiter {max,duration}` is global
 * per queue; queue.setGlobalRateLimit exists; per-group rate limiting is BullMQ Pro (removed from
 * OSS in v3); priorities are 1..2^21 with lower = higher and priority-0 jobs served first;
 * Telegram ~30 msg/s free / 1000 msg/s paid broadcasts; Viber broadcast 300 rcpt × 500 req/10 s.
 */
export const m4: Module = {
  id: 'm4-broadcast-pipeline',
  num: 4,
  section: 's1-broadcasting',
  order: 2,
  level: 'senior',
  signature: true,
  title: {
    en: 'The dispatch pipeline: 500k under channel budgets',
    uk: 'Пайплайн відправки: 500 тис. під бюджети каналів',
  },
  tagline: {
    en: 'A pacer, token buckets, two traffic classes and a fallback chain — the engine room of the campaign.',
    uk: 'Pacer, token buckets, два класи трафіку і fallback-ланцюг — машинне відділення кампанії.',
  },
  readMins: 16,
  mentalModel: {
    en: 'Channels are budgets, not pipes: a pacer pulls small batches from the snapshot and spends per-channel tokens on them — OTP spends first, marketing gets the change.',
    uk: 'Канали — це бюджети, а не труби: pacer тягне зі snapshot’а маленькі батчі й витрачає на них поканальні токени — першим витрачає OTP, маркетингу лишається решта.',
  },
  topics: [
    {
      id: 'fan-out-without-500k-jobs',
      title: { en: 'Fan-out without 500k jobs', uk: 'Fan-out без 500 тис. jobs' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The naive launch enqueues one queue job per recipient: 500k jobs, hundreds of megabytes of Redis, minutes of enqueue time — and a **cancel** becomes deleting half a million jobs while workers race you. The load-bearing idea of this design is the **pacer** (one lightweight loop per running campaign): it reads the next slice of the snapshot from PG by cursor (`WHERE campaign_id=$1 AND id>$2 AND send_state=\'pending\' ORDER BY id LIMIT 500`), renders personalization, and enqueues **one batch job per channel** sized to what that channel’s budget can absorb in a few seconds. The queue holds at most a few in-flight batches per campaign — Redis stays in kilobytes, cancel is "stop the pacer and let 2–3 batches drain as no-ops", and the 500k number never leaves PostgreSQL, which is where half a million rows belong.',
            uk: 'Наївний запуск ставить у чергу по job’у на одержувача: 500 тис. jobs, сотні мегабайтів Redis, хвилини на enqueue — а **cancel** перетворюється на видалення пів мільйона jobs наввипередки з workers. Несуча ідея цього дизайну — **pacer** (один легкий цикл на кампанію в стані running): він читає з PG наступний зріз snapshot’а за курсором (`WHERE campaign_id=$1 AND id>$2 AND send_state=\'pending\' ORDER BY id LIMIT 500`), рендерить персоналізацію і ставить **один батч-job на канал** розміром, який бюджет цього каналу поглине за кілька секунд. У черзі — щонайбільше кілька in-flight батчів на кампанію: Redis лишається в кілобайтах, cancel — це «зупини pacer, а 2–3 батчі зіллються як no-op», і число 500 тис. ніколи не покидає PostgreSQL — місце пів мільйона рядків саме там.',
          },
        },
        {
          kind: 'figure',
          fig: 'broadcast-architecture',
          caption: {
            en: 'The dispatch path: snapshot → pacer → per-channel queues with token buckets → providers; statuses flow back through webhooks into PG + counters. The transactional lane bypasses the pacer entirely.',
            uk: 'Шлях відправки: snapshot → pacer → поканальні черги з token buckets → провайдери; статуси повертаються webhook’ами в PG + лічильники. Транзакційна смуга оминає pacer повністю.',
          },
        },
        {
          kind: 'compare',
          a: { en: 'Enqueue-all at launch', uk: 'Усе в чергу на запуску' },
          b: { en: 'Pacer + batch jobs (chosen)', uk: 'Pacer + батч-jobs (обрано)' },
          rows: [
            [
              { en: 'Redis footprint', uk: 'Слід у Redis' },
              { en: '500k jobs ≈ hundreds of MB per campaign', uk: '500 тис. jobs ≈ сотні МБ на кампанію' },
              { en: 'A handful of batch jobs ≈ KBs', uk: 'Кілька батч-jobs ≈ кілобайти' },
            ],
            [
              { en: 'Cancel / pause', uk: 'Cancel / пауза' },
              { en: 'Mass job deletion racing active workers', uk: 'Масове видалення jobs наввипередки з workers' },
              { en: 'Flip status; ≤ 2–3 batches drain as no-ops', uk: 'Перемкнути статус; ≤ 2–3 батчі зливаються як no-op' },
            ],
            [
              { en: 'Resume after crash', uk: 'Відновлення після падіння' },
              { en: 'Re-derive what was already sent from job states', uk: 'Відновлювати «що вже пішло» зі станів jobs' },
              { en: 'Cursor in PG — continue from `id > cursor`', uk: 'Курсор у PG — продовжити з `id > cursor`' },
            ],
            [
              { en: 'Fair multi-campaign scheduling', uk: 'Чесний розклад між кампаніями' },
              { en: 'FIFO of whoever enqueued first', uk: 'FIFO того, хто перший встиг у чергу' },
              { en: 'Pacers interleave naturally; budgets arbitrate', uk: 'Pacers природно чергуються; арбітром є бюджети' },
            ],
          ],
        },
        {
          kind: 'code',
          lang: 'typescript',
          code: `// Pacer tick (NestJS service, simplified). One pacer per running campaign.
async tick(campaign: Campaign): Promise<void> {
  const fresh = await this.campaigns.getStatus(campaign.id);     // re-read: pause/cancel honored here
  if (fresh !== 'running') return;                               // ≤ one batch of lag, ≤ 30 s

  const batch = await this.snapshot.nextPending(campaign.id, campaign.cursorId, 500);
  if (batch.length === 0) return this.finish(campaign.id);

  const byChannel = this.resolveChannels(batch, campaign.channelOrder); // fallback chain, M4.4
  for (const [channel, recipients] of byChannel) {
    await this.queues.marketing(channel).add('send-batch', {
      campaignId: campaign.id,
      recipients: recipients.map(r => ({ id: r.id, to: r.channels[channel], vars: r.variables })),
    });                                                          // one small job per channel
  }
  await this.campaigns.advanceCursor(campaign.id, batch.at(-1)!.id); // checkpoint (M5: crash-resume)
}`,
          note: {
            en: 'The status re-read at the top of every tick is the pause/cancel contract from M3 — control is state in PG, not a signal chased across workers.',
            uk: 'Перечитування статусу на початку кожного tick — це контракт паузи/скасування з M3: керування — стан у PG, а не сигнал, який доганяють по workers.',
          },
        },
      ],
    },
    {
      id: 'rate-limits-as-budgets',
      title: { en: 'Rate limits as token budgets', uk: 'Rate limits як бюджети токенів' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Every channel is a **token bucket**: capacity = the provider’s cap, refill = per second. Telegram gives ~**30 msg/s per bot** on the free tier (a paid-broadcast mode raises it to 1000/s for Stars — a lever to *know about*, not to default to); Viber’s broadcast endpoint takes up to **300 recipients per request, 500 requests per 10 s**; the SMS gateway allows **100 msg/s for the whole platform** and charges per message. In BullMQ the natural mapping is **one queue per channel × sender identity** (bot / Viber account), because the OSS worker `limiter: { max, duration }` is **global per queue** — ten workers on a `{max: 30, duration: 1000}` queue still send 30/s *total*, which is exactly the per-bot semantics we need. (Per-*group* limits inside one queue exist only in paid BullMQ Pro — the OSS-honest design keeps one queue per budget instead.) The SMS queue is the one **shared** budget: its 100/s is arbitrated across tenants by a weighted round-robin in the sender, so one Black-Friday giant cannot starve nine neighbors.',
            uk: 'Кожен канал — це **token bucket**: ємність = cap провайдера, поповнення = щосекунди. Telegram дає ~**30 msg/s на бота** безкоштовно (платні broadcast’и піднімають до 1000/с за Stars — важіль, про який треба *знати*, а не вмикати за замовчуванням); broadcast-endpoint Viber приймає до **300 одержувачів на запит, 500 запитів за 10 с**; SMS-шлюз — **100 msg/s на всю платформу** і гроші за кожне повідомлення. У BullMQ природне відображення — **одна черга на канал × ідентичність відправника** (бот / Viber-акаунт), бо OSS-`limiter: { max, duration }` у worker’а **глобальний на чергу**: десять workers на черзі `{max: 30, duration: 1000}` все одно шлють 30/с *сумарно* — рівно та семантика «на бота», що нам потрібна. (Ліміти на *групу* всередині однієї черги є лише в платному BullMQ Pro — OSS-чесний дизайн натомість тримає одну чергу на бюджет.) SMS-черга — єдиний **спільний** бюджет: її 100/с арбітруються між tenant’ами зваженим round-robin у sender’і, щоб один гігант Black Friday не заморив девʼятьох сусідів.',
          },
        },
        {
          kind: 'code',
          lang: 'typescript',
          code: `// One send queue per channel × sender identity; the limiter IS the provider budget.
new Worker('send:telegram:bot-421', processTelegramBatch, {
  connection,
  concurrency: 4,                       // parallel batches…
  limiter: { max: 30, duration: 1000 }, // …but ≤ 30 sends/s across ALL workers of this queue
});

// Inside the processor: if Telegram answers 429, stop the whole queue for retry-after —
// manual rate limiting is first-class in BullMQ:
if (res.status === 429) {
  const ms = (res.retryAfterSec ?? 1) * 1000;
  await worker.rateLimit(ms);          // pause pickups for this queue
  throw Worker.RateLimitError();       // job returns to waiting, NOT counted as a failed attempt
}`,
          note: {
            en: 'Respecting retry-after beats client-side cleverness: the provider’s 429 is the authoritative bucket state.',
            uk: 'Повага до retry-after бʼє клієнтську хитрість: 429 від провайдера — авторитетний стан bucket’а.',
          },
        },
        {
          kind: 'callout',
          tone: 'security',
          title: { en: 'Budgets are also a safety boundary', uk: 'Бюджети — це ще й межа безпеки' },
          md: {
            en: 'Exceeding channel caps is not just throttling risk: repeated 429 abuse gets bots muted or banned, and on SMS every message is money — a runaway loop is a direct financial incident. The limiter therefore lives **server-side in the queue layer**, never as "the sender sleeps a bit": a crashed sleep is silent, a queue limiter is enforced regardless of which worker runs.',
            uk: 'Перевищення cap’ів — не лише ризик тротлінгу: систематичні 429 ведуть до mute чи бану бота, а в SMS кожне повідомлення — гроші, тож цикл, що зірвався, — це прямий фінансовий інцидент. Тому limiter живе **на боці сервера, в шарі черги**, а не як «sender трохи поспить»: сон, що впав, — тихий; limiter черги діє незалежно від того, який worker працює.',
          },
        },
      ],
    },
    {
      id: 'otp-vs-marketing',
      title: { en: 'OTP vs marketing: two classes, one budget', uk: 'OTP проти маркетингу: два класи, один бюджет' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The subtle requirement: OTP and campaigns leave through the **same bots and the same SMS pipe** — the 30/s is shared. Priority inside one queue looks tempting (BullMQ priorities span 1…2²¹, lower number first, and priority-0 jobs beat all prioritized ones), but one queue would couple the classes operationally: pausing marketing would pause OTP, a poisoned campaign batch retries in front of receipts, and marketing’s at-most-once discipline (M5) would sit in the same processor as OTP’s at-least-once retries. So each channel gets **two queues — `tx:` and `mkt:` — drained by one sender per identity that spends the shared token budget with strict precedence: transactional first, marketing gets what remains.** OTP arrival is single messages at modest rates, so in practice it consumes a sliver of the 30/s; a marketing batch waiting 200 ms longer is invisible against a 2-hour SLA, while an OTP that waits behind a batch violates a 5-second one. This is the classic **shared-resource-with-classes** pattern: the budget is enforced once (per identity), priority is expressed *between queues*, not inside one.',
            uk: 'Тонка вимога: OTP і кампанії виходять через **тих самих ботів і ту саму SMS-трубу** — 30/с спільні. Пріоритет в одній черзі спокусливий (пріоритети BullMQ — 1…2²¹, менше число першим, а jobs із пріоритетом 0 обганяють усі пріоритезовані), але одна черга операційно звʼязала б класи: пауза маркетингу зупинила б OTP, отруєний батч кампанії ретраїться попереду чеків, а at-most-once дисципліна маркетингу (M5) жила б в одному processor’і з at-least-once ретраями OTP. Тому на кожен канал — **дві черги, `tx:` і `mkt:`, які зливає один sender на ідентичність, витрачаючи спільний бюджет токенів зі строгим передуванням: спершу транзакційні, маркетингу — решта.** OTP приходить поодинокими повідомленнями в помірному темпі, тож на практиці зʼїдає скибочку від 30/с; маркетинговий батч, що почекав зайві 200 мс, невидимий на тлі SLA у 2 години, а OTP позаду батча ламає SLA у 5 секунд. Це класичний патерн **спільний ресурс із класами**: бюджет застосовується один раз (на ідентичність), пріоритет виражений *між чергами*, а не всередині однієї.',
          },
        },
        {
          kind: 'sim',
          sim: 'dispatch-pacing',
          caption: {
            en: '★ Drive the dispatcher yourself: watch per-channel buckets, preempting OTP, pause taking effect within a batch, and what a worker crash does under at-most-once vs at-least-once.',
            uk: '★ Покеруйте dispatcher’ом самі: поканальні buckets, OTP, що витісняє, пауза, яка спрацьовує в межах батча, і що робить падіння worker’а за at-most-once проти at-least-once.',
          },
        },
        {
          kind: 'table',
          caption: { en: 'Why two queues per channel beat one prioritized queue here.', uk: 'Чому дві черги на канал тут кращі за одну з пріоритетами.' },
          head: [
            { en: 'Concern', uk: 'Питання' },
            { en: 'One queue + priority', uk: 'Одна черга + priority' },
            { en: 'tx / mkt queues + one sender (chosen)', uk: 'Черги tx / mkt + один sender (обрано)' },
          ],
          rows: [
            [
              { en: 'Pause marketing only', uk: 'Пауза лише маркетингу' },
              { en: 'queue.pause() stops OTP too — must fall back to per-job checks', uk: 'queue.pause() зупиняє й OTP — довелося б перевіряти в кожному job’і' },
              { en: 'Pause `mkt:` (or pacer status) — `tx:` untouched', uk: 'Пауза `mkt:` (або статус у pacer) — `tx:` не зачеплено' },
            ],
            [
              { en: 'Retry semantics', uk: 'Семантика ретраїв' },
              { en: 'One processor mixes at-most-once and at-least-once paths', uk: 'Один processor змішує шляхи at-most-once і at-least-once' },
              { en: 'Each queue owns its discipline (M5)', uk: 'Кожна черга володіє своєю дисципліною (M5)' },
            ],
            [
              { en: 'Observability', uk: 'Спостережуваність' },
              { en: 'One depth metric hides which class is backed up', uk: 'Одна метрика глибини ховає, який клас заторований' },
              { en: 'Class-level depth/lag/failure dashboards for free', uk: 'Дашборди глибини/лагу/відмов по класах безкоштовно' },
            ],
            [
              { en: 'Shared 30/s budget', uk: 'Спільний бюджет 30/с' },
              { en: 'Native (one queue = one limiter)', uk: 'Нативно (одна черга = один limiter)' },
              { en: 'One sender spends one bucket for both queues, tx-first', uk: 'Один sender витрачає один bucket на обидві черги, tx-перший' },
            ],
          ],
        },
      ],
    },
    {
      id: 'fallback-and-personalization',
      title: { en: 'The fallback chain & personalization', uk: 'Fallback-ланцюг і персоналізація' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The chain "no TG → Viber → SMS" resolves at **two different moments**, and separating them prevents both silent loss and duplicates. **At pacing time** we resolve *presence*: the snapshot already stores which identifiers a person has, so the pacer routes each recipient to the first channel they own — this is free and can’t fail. **At send time** we hop the chain only on **permanent** errors — "bot blocked by user", "chat not found", "number invalid" — writing `failed` on the attempt and enqueueing the recipient on the next channel. Transient errors (429, timeout, 5xx) must **not** hop: the message may have been delivered while the response was lost, and re-sending it via SMS is precisely the double-discount incident the requirements forbid; transient failures for marketing end as `skipped` after bounded retries. Personalization renders **at pacing time** from snapshot variables — batches carry final texts, so senders stay dumb and fast, and a template bug is caught by the canary batch, not by 500k customers.',
            uk: 'Ланцюг «нема TG → Viber → SMS» розвʼязується у **два різні моменти**, і їх розділення запобігає і тихій втраті, і дублям. **На етапі pacing** розвʼязуємо *наявність*: snapshot уже зберігає, які ідентифікатори людина має, тож pacer маршрутизує кожного одержувача в перший канал, яким той володіє, — це безкоштовно і не може впасти. **На етапі відправки** стрибаємо ланцюгом лише на **permanent**-помилках — «bot blocked by user», «chat not found», «номер недійсний»: пишемо `failed` у attempt і ставимо одержувача в чергу наступного каналу. Transient-помилки (429, timeout, 5xx) стрибати **не** мають: повідомлення могло бути доставлене, поки губилась відповідь, і повторити його через SMS — це саме той інцидент подвійної знижки, який вимоги забороняють; для маркетингу transient після обмежених ретраїв закінчується як `skipped`. Персоналізація рендериться **на етапі pacing** зі змінних snapshot’а — батчі несуть готові тексти, sender’и лишаються тупими й швидкими, а баг шаблону ловиться canary-батчем, а не 500 тисячами клієнтів.',
          },
        },
        {
          kind: 'figure',
          fig: 'fallback-chain',
          caption: {
            en: 'Presence routing at pacing time vs permanent-error hops at send time — and why transient errors never hop.',
            uk: 'Маршрутизація за наявністю на етапі pacing проти стрибків за permanent-помилками на відправці — і чому transient ніколи не стрибає.',
          },
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'The 429-fallback trap', uk: 'Пастка «fallback на 429»' },
          md: {
            en: 'The single most common bug in broadcast systems: treating throttling as failure. A 429 means "slow down", not "this person is unreachable". Hopping to SMS on 429 burns money, and doing it after a timeout risks the duplicate — the customer may already be reading the Telegram message. Classify errors into *permanent* / *transient* explicitly and let only the permanent class advance the chain.',
            uk: 'Найпоширеніший баг розсилок: сприймати тротлінг як відмову. 429 означає «повільніше», а не «людина недосяжна». Стрибок у SMS на 429 палить гроші, а стрибок після timeout ризикує дублем — клієнт, можливо, вже читає повідомлення в Telegram. Явно класифікуйте помилки на *permanent* / *transient* і дозволяйте рухати ланцюг лише permanent-класу.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'Never fan a campaign into per-recipient jobs: a pacer pulls cursor batches from the PG snapshot and keeps the queue footprint constant.',
      uk: 'Ніколи не розгортайте кампанію в jobs на одержувача: pacer тягне курсорні батчі зі snapshot’а в PG і тримає слід у черзі константним.',
    },
    {
      en: 'One queue per channel × sender identity turns provider caps into BullMQ’s per-queue limiter exactly; the SMS budget is shared and fair-shared across tenants.',
      uk: 'Одна черга на канал × ідентичність відправника точно відображає cap провайдера в per-queue limiter BullMQ; бюджет SMS — спільний і чесно ділиться між tenant’ами.',
    },
    {
      en: 'Transactional and marketing traffic are separate queues drained by one sender with strict tx-first precedence over a shared token bucket — OTP meets 5 s even mid-broadcast.',
      uk: 'Транзакційний і маркетинговий трафік — окремі черги, які зливає один sender зі строгим передуванням tx поверх спільного token bucket — OTP тримає 5 с навіть під час розсилки.',
    },
    {
      en: 'The fallback chain advances on permanent errors only; transient errors retry in place and end as skipped — that is the at-most-once contract in action.',
      uk: 'Fallback-ланцюг рухається лише на permanent-помилках; transient ретраяться на місці й закінчуються як skipped — це at-most-once контракт у дії.',
    },
    {
      en: 'Respect the provider’s 429/retry-after as the authoritative bucket state (worker.rateLimit + RateLimitError in BullMQ).',
      uk: 'Поважайте 429/retry-after провайдера як авторитетний стан bucket’а (worker.rateLimit + RateLimitError у BullMQ).',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Client-side sleep as a rate limiter', uk: 'Клієнтський sleep як rate limiter' },
      body: {
        en: 'A `sleep(33ms)` inside the sender dies with the sender, ignores parallel workers, and drifts under GC pauses. The budget must be enforced by the queue layer (limiter) or a shared bucket in Redis — a place that survives any single process.',
        uk: '`sleep(33ms)` усередині sender’а вмирає разом із ним, ігнорує паралельних workers і пливе під паузами GC. Бюджет має застосовувати шар черги (limiter) або спільний bucket у Redis — місце, що переживає будь-який окремий процес.',
      },
    },
    {
      title: { en: 'One global send queue for all channels', uk: 'Одна глобальна черга відправки на всі канали' },
      body: {
        en: 'A single queue with one limiter cannot express "30/s for THIS bot and 100/s for the shared SMS pipe" — either you throttle everything to the slowest cap or you burst over a per-bot limit. Budgets differ per identity, so queues do too.',
        uk: 'Одна черга з одним limiter’ом не виразить «30/с для ЦЬОГО бота і 100/с для спільної SMS-труби» — або все тротлиться під найповільніший cap, або пробивається ліміт бота. Бюджети різні на ідентичність — отже, і черги різні.',
      },
    },
    {
      title: { en: 'Rendering personalization in the sender', uk: 'Рендер персоналізації в sender’і' },
      body: {
        en: 'Rendering at send time re-reads recipient data at 70 msg/s, couples senders to the source tables, and delays template-bug discovery to full speed. Render at pacing time; ship final texts in the batch.',
        uk: 'Рендер на відправці перечитує дані одержувача на 70 msg/s, звʼязує sender’и з вихідними таблицями і відкладає виявлення багу шаблону до повної швидкості. Рендерте на pacing; кладіть у батч готові тексти.',
      },
    },
    {
      title: { en: 'Assuming BullMQ OSS can rate-limit groups inside one queue', uk: 'Припущення, що BullMQ OSS вміє rate limit груп в одній черзі' },
      body: {
        en: 'Group-level rate limits are a BullMQ Pro (paid) feature; OSS removed groupKey in v3. Designs that promise "one queue, per-tenant limits inside" quietly assume a license. The OSS-honest shape is one queue per budget.',
        uk: 'Ліміти на рівні груп — фіча платного BullMQ Pro; OSS прибрав groupKey у v3. Дизайни з обіцянкою «одна черга, а ліміти по tenant’ах усередині» мовчки передбачають ліцензію. OSS-чесна форма — одна черга на бюджет.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'OTP must leave in ≤5 s through the same Telegram bot that is mid-broadcast at 30 msg/s. Walk me through your options.',
        uk: 'OTP має піти за ≤5 с через того самого Telegram-бота, який посеред розсилки на 30 msg/s. Проведіть мене варіантами.',
      },
      a: {
        en: 'The 30/s is a shared budget per bot, so the answer is traffic classes over one bucket. Options: (1) one queue + BullMQ priorities — works for ordering but couples pause/retry semantics of the classes; (2) two queues (tx/mkt) with one sender spending the bucket tx-first — clean pause of marketing alone, per-class retries and metrics; (3) separate bots per class — cleanest isolation but a product decision (users see two senders). I’d take (2), and state that OTP volume is a sliver of the budget so marketing pace barely notices.',
        uk: '30/с — спільний бюджет бота, тож відповідь — класи трафіку поверх одного bucket’а. Варіанти: (1) одна черга + пріоритети BullMQ — впорядковує, але звʼязує семантику pause/retry класів; (2) дві черги (tx/mkt) з одним sender’ом, що витрачає bucket tx-першим — чиста пауза самого маркетингу, ретраї та метрики по класах; (3) окремі боти на клас — найчистіша ізоляція, але це продуктове рішення (користувач бачить двох відправників). Я обрав би (2) і зазначив, що обсяг OTP — скибочка бюджету, тож темп маркетингу цього майже не відчуває.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'When does your fallback chain advance to the next channel, and why not on timeout?',
        uk: 'Коли ваш fallback-ланцюг переходить до наступного каналу, і чому не на timeout?',
      },
      a: {
        en: 'Only on permanent, provider-confirmed errors (blocked, not found, invalid number). A timeout is ambiguous — the send may have succeeded — so hopping channels risks a duplicate, which for marketing is contractually worse than a loss; timeouts retry in place with a budget and end as skipped. This asymmetry is the reliability inversion of the task made operational.',
        uk: 'Лише на permanent-помилках, підтверджених провайдером (blocked, not found, недійсний номер). Timeout неоднозначний — відправка могла вдатися, — тож стрибок каналом ризикує дублем, який для маркетингу за контрактом гірший за втрату; timeout ретраїться на місці з бюджетом і закінчується як skipped. Ця асиметрія — операціоналізована інверсія надійності задачі.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'Ten tenants run campaigns simultaneously on Black Friday. Where exactly is fairness enforced?',
        uk: 'Десять tenant’ів одночасно запускають кампанії в Black Friday. Де саме забезпечується чесність?',
      },
      a: {
        en: 'TG/Viber budgets are per tenant identity (their own bots/accounts), so tenants can’t hurt each other there — pacing per campaign suffices. The only shared resource is the SMS gateway’s 100/s: its sender arbitrates with weighted round-robin across tenants (optionally weighted by plan), so a 500k campaign and a 5k campaign both make proportional progress. Fairness lives where sharing lives — nowhere else.',
        uk: 'Бюджети TG/Viber — на ідентичність tenant’а (власні боти/акаунти), там сусіди одне одному не зашкодять — досить темпу на кампанію. Єдиний спільний ресурс — 100/с SMS-шлюзу: його sender арбітрує зваженим round-robin між tenant’ами (за бажанням — з вагою тарифу), тож кампанія на 500 тис. і на 5 тис. просуваються пропорційно. Чесність живе там, де живе спільність, — і ніде більше.',
      },
      level: 'staff',
    },
  ],
  seeAlso: ['m3-broadcast-model', 'm5-broadcast-failures', 'm13-transport-matrix'],
  sources: [
    { title: 'BullMQ — rate limiting (per-queue limiter, worker.rateLimit, RateLimitError)', url: 'https://docs.bullmq.io/guide/rate-limiting' },
    { title: 'BullMQ — global rate limit (queue.setGlobalRateLimit)', url: 'https://docs.bullmq.io/guide/queues/global-rate-limit' },
    { title: 'BullMQ — prioritized jobs (1…2^21, lower = higher)', url: 'https://docs.bullmq.io/guide/jobs/prioritized' },
    { title: 'BullMQ Pro — group rate limiting (paid feature)', url: 'https://docs.bullmq.io/bullmq-pro/groups/rate-limiting' },
    { title: 'Telegram Bot API FAQ — broadcasting limits', url: 'https://core.telegram.org/bots/faq#broadcasting-to-users' },
    { title: 'Viber REST API — broadcast_message limits', url: 'https://developers.viber.com/docs/api/rest-bot-api/' },
  ],
};
