import type { Module } from '../types';

/*
 * M3 · Smart Broadcasting — the problem, entities and schema (Task 1, part 1 of 3).
 * Golden chapter of the guide. Facts web-verified 2026-07-16 (see `sources`):
 * Telegram ~30 msg/s free broadcast cap (+ paid broadcasts up to 1000/s), Viber broadcast_message
 * hard limits (300 recipients/request, 500 requests/10 s), BullMQ state lives in Redis.
 * Numbers that come from the task brief (500k ≤ 2 h, SMS 100 msg/s platform-wide, OTP ≤ 5 s,
 * pause ≤ 30 s) are treated as requirements, not external facts.
 */
export const m3: Module = {
  id: 'm3-broadcast-model',
  num: 3,
  section: 's1-broadcasting',
  order: 1,
  level: 'middle',
  title: {
    en: 'Smart Broadcasting: the problem & the model',
    uk: 'Smart Broadcasting: задача та модель',
  },
  tagline: {
    en: '500k personalized messages, three rate-limited channels, one marketer with a pause button.',
    uk: '500 тис. персоналізованих повідомлень, три канали з лімітами, один маркетолог із кнопкою паузи.',
  },
  readMins: 12,
  mentalModel: {
    en: 'A campaign is not "send 500k messages" — it is a snapshot of recipients drained through per-channel budgets, with progress you can trust and a stop you can honor in 30 seconds.',
    uk: 'Кампанія — це не «відправ 500 тис. повідомлень», а snapshot одержувачів, який зливається крізь поканальні бюджети, з прогресом, якому віриш, і стопом, який спрацьовує за 30 секунд.',
  },
  topics: [
    {
      id: 'the-problem',
      title: { en: 'The problem, restated as constraints', uk: 'Задача, переформульована в обмеження' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'A retailer on our multi-tenant platform (~200 tenants, channels TG/Viber/SMS) wants campaigns: pick a segment of up to **500k buyers**, personalize a template (`{name}`, `{bonuses}`), send through a **fallback chain** (no Telegram → Viber → SMS), start on schedule, watch live progress, **pause or cancel**, and get a report. Restated as an engineer sees it: this is a **paced fan-out problem**. The hard parts are not the 500k rows — PostgreSQL yawns at that — but the **external rate limits** you must never exceed, the **transactional traffic (OTP, receipts)** that shares the same channels and must never wait, and the **inverted reliability contract**: for marketing, a *duplicate* ("−30% today only!" twice) is worse than a *loss*; 0.1% silently dropped is invisible, a double-send generates complaints and unsubscribes.',
            uk: 'Ритейлер на нашій multi-tenant платформі (~200 tenants, канали TG/Viber/SMS) хоче кампанії: обрати сегмент до **500 тис. покупців**, персоналізувати шаблон (`{імʼя}`, `{бонуси}`), відправити через **fallback-ланцюг** (нема Telegram → Viber → SMS), запустити за розкладом, бачити живий прогрес, **поставити на паузу чи скасувати** — і отримати звіт. Мовою інженера: це задача **paced fan-out** (розгін розсилки з контрольованим темпом). Складність не в 500 тис. рядків — PostgreSQL таким не здивуєш, — а в **зовнішніх rate limits**, які не можна перевищувати, у **транзакційному трафіку (OTP, чеки)**, що ділить ті самі канали і не може чекати, та в **інвертованому контракті надійності**: для маркетингу *дубль* («−30% лише сьогодні!» двічі) гірший за *втрату*; 0.1% тихо загублених ніхто не помітить, а подвійна відправка — це скарги й відписки.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'The non-functional requirements that actually shape the design.',
            uk: 'Нефункціональні вимоги, які реально формують дизайн.',
          },
          head: [
            { en: 'Constraint', uk: 'Обмеження' },
            { en: 'Value', uk: 'Значення' },
            { en: 'Design consequence', uk: 'Наслідок для дизайну' },
          ],
          rows: [
            [
              { en: 'Campaign size / SLA', uk: 'Розмір кампанії / SLA' },
              { en: '≤ 500k recipients, delivered in ≤ 2 h at an even pace', uk: '≤ 500 тис. одержувачів, рівним темпом за ≤ 2 год' },
              { en: '~70 msg/s sustained — a pacing problem, not a throughput problem', uk: '~70 msg/s стабільно — задача темпу, а не пропускної здатності' },
            ],
            [
              { en: 'Telegram limit', uk: 'Ліміт Telegram' },
              { en: '~30 msg/s per bot (free tier); ~1 msg/s per chat', uk: '~30 msg/s на бота (безкоштовно); ~1 msg/s на чат' },
              { en: 'Token bucket per bot; a tenant’s bots are isolated budgets', uk: 'Token bucket на бота; боти tenant’а — ізольовані бюджети' },
            ],
            [
              { en: 'Viber limit', uk: 'Ліміт Viber' },
              { en: 'broadcast API: ≤ 300 recipients/request, ≤ 500 requests / 10 s', uk: 'broadcast API: ≤ 300 одержувачів/запит, ≤ 500 запитів / 10 с' },
              { en: 'Batch-friendly; still budgeted per account', uk: 'Дружній до батчів; усе одно бюджетується на акаунт' },
            ],
            [
              { en: 'SMS gateway', uk: 'SMS-шлюз' },
              { en: '100 msg/s for the WHOLE platform; every message costs money', uk: '100 msg/s на ВСЮ платформу; кожне повідомлення коштує грошей' },
              { en: 'Shared budget → fair-share across tenants; SMS is the last fallback, never the default', uk: 'Спільний бюджет → fair-share між tenant’ами; SMS — останній fallback, ніколи не default' },
            ],
            [
              { en: 'Transactional SLA', uk: 'SLA транзакційних' },
              { en: 'OTP / receipts ≤ 5 s, always — even mid-broadcast', uk: 'OTP / чеки ≤ 5 с, завжди — навіть під час розсилки' },
              { en: 'Two traffic classes on one budget; OTP preempts marketing', uk: 'Два класи трафіку на одному бюджеті; OTP витісняє маркетинг' },
            ],
            [
              { en: 'Reliability inversion', uk: 'Інверсія надійності' },
              { en: 'Marketing: duplicate ≫ loss. Transactional: loss is unacceptable', uk: 'Маркетинг: дубль ≫ втрата. Транзакційні: втрата неприпустима' },
              { en: 'Marketing sends are at-most-once; OTP is at-least-once + retries', uk: 'Маркетингові відправки — at-most-once; OTP — at-least-once + retries' },
            ],
            [
              { en: 'Control', uk: 'Керованість' },
              { en: 'Pause/cancel take effect ≤ 30 s; crash resumes, not restarts', uk: 'Пауза/скасування діють ≤ 30 с; після падіння — продовження, не рестарт' },
              { en: 'Checkpointed cursor; batches sized ≤ 30 s of work', uk: 'Checkpoint-курсор; батчі розміром ≤ 30 с роботи' },
            ],
            [
              { en: 'Peaks & retention', uk: 'Піки та retention' },
              { en: 'Black Friday: ~10 concurrent campaigns; statuses 90 d, aggregates forever', uk: 'Black Friday: ~10 паралельних кампаній; статуси 90 днів, агрегати — назавжди' },
              { en: 'Per-tenant isolation; monthly partitions dropped after 90 d', uk: 'Ізоляція tenant’ів; місячні партиції, drop після 90 днів' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Do the arithmetic before the architecture', uk: 'Спершу арифметика, потім архітектура' },
          md: {
            en: '500,000 messages / 7,200 s ≈ **70 msg/s**. One Telegram bot alone gives 30/s, Viber adds tens per second, SMS adds up to 100/s (shared). The budget exists — the design problem is *shaping* traffic to it: never bursting over a per-channel cap, never starving OTP, and never letting ten Black-Friday campaigns fight unfairly over the shared SMS pipe. Whenever a system-design task quotes limits, your first move is division, not a component diagram.',
            uk: '500 000 повідомлень / 7 200 с ≈ **70 msg/s**. Один Telegram-бот дає 30/с, Viber додає десятки на секунду, SMS — до 100/с (спільні). Бюджет існує — задача дизайну в тому, щоб *сформувати* трафік під нього: не перевищити поканальний cap, не заморити OTP і не дати десяти кампаніям Black Friday нечесно битися за спільну SMS-трубу. Коли в задачі наведено ліміти, перший крок — ділення, а не діаграма компонентів.',
          },
        },
      ],
    },
    {
      id: 'entities-and-snapshot',
      title: { en: 'Entities: why the segment becomes a snapshot', uk: 'Сутності: чому сегмент стає snapshot’ом' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The core entities: **campaign** (template, channels, schedule, state machine), **campaign_recipient** (one row per person *in this campaign*), **message attempt** (one row per actual send on a concrete channel, with delivery status), and **campaign counters** (running aggregates). The decision that separates a junior design from a senior one is what "segment" means at launch. A segment is a *query* ("women in Kyiv with ≥ 500 bonuses"); people enter and leave it constantly. If workers re-run the query while sending, you get **non-determinism**: progress percentages that move backwards, people who qualified at launch but never got the message, and — after a crash-resume — people who get it **twice** because the query returned different pages. So at launch we **materialize the segment once** into `campaign_recipients` (the snapshot) and never consult the live segment again. The snapshot *is* the campaign’s denominator: progress, resume-after-crash and the final report all iterate the same frozen list by primary key.',
            uk: 'Ключові сутності: **campaign** (шаблон, канали, розклад, state machine), **campaign_recipient** (рядок на людину *в цій кампанії*), **message attempt** (рядок на фактичну відправку конкретним каналом, зі статусом доставки) і **campaign counters** (лічильники-агрегати). Рішення, що відрізняє senior-дизайн від junior-дизайну, — що означає «сегмент» у момент запуску. Сегмент — це *запит* («жінки в Києві з ≥ 500 бонусів»); люди входять і виходять із нього постійно. Якщо workers перевиконують запит під час відправки, отримуєте **недетермінізм**: прогрес, що їде назад; людей, які підпадали на старті, але нічого не отримали; і — після crash-resume — людей, які отримали **двічі**, бо запит повернув інші сторінки. Тому на запуску ми **матеріалізуємо сегмент один раз** у `campaign_recipients` (snapshot) і більше не звертаємось до живого сегмента. Snapshot і *є* знаменником кампанії: прогрес, відновлення після падіння та фінальний звіт ітерують той самий заморожений список за primary key.',
          },
        },
        {
          kind: 'table',
          caption: { en: 'The entities and their single responsibility.', uk: 'Сутності та їхня єдина відповідальність.' },
          head: [
            { en: 'Entity', uk: 'Сутність' },
            { en: 'Owns', uk: 'Відповідає за' },
            { en: 'Lives', uk: 'Живе' },
          ],
          rows: [
            [
              { en: '`campaigns`', uk: '`campaigns`' },
              { en: 'State machine (draft → scheduled → running → paused/canceled/done), template, channel order, cursor checkpoint', uk: 'State machine (draft → scheduled → running → paused/canceled/done), шаблон, порядок каналів, checkpoint-курсор' },
              { en: 'Forever (small)', uk: 'Назавжди (маленька)' },
            ],
            [
              { en: '`campaign_recipients`', uk: '`campaign_recipients`' },
              { en: 'The launch-time snapshot: who, which channels they have, personalization variables, per-recipient send state', uk: 'Snapshot на момент запуску: хто, які має канали, змінні персоналізації, стан відправки по одержувачу' },
              { en: 'Until campaign done + report closed (then archivable)', uk: 'До завершення кампанії і закриття звіту (далі — архів)' },
            ],
            [
              { en: '`message_attempts`', uk: '`message_attempts`' },
              { en: 'One physical send: channel, provider message id, status timeline (sent → delivered → read / failed)', uk: 'Одна фізична відправка: канал, provider message id, таймлайн статусу (sent → delivered → read / failed)' },
              { en: '90 days (monthly partitions, dropped)', uk: '90 днів (місячні партиції, drop)' },
            ],
            [
              { en: '`campaign_counters`', uk: '`campaign_counters`' },
              { en: 'sent / delivered / read / failed / skipped totals — the report and the live progress bar', uk: 'Підсумки sent / delivered / read / failed / skipped — звіт і живий progress bar' },
              { en: 'Forever (one row per campaign × channel)', uk: 'Назавжди (рядок на кампанію × канал)' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'Snapshot ≠ stale personalization', uk: 'Snapshot ≠ застаріла персоналізація' },
          md: {
            en: 'Freeze the *audience* at launch, but decide consciously when to freeze the *variables*. `{name}` is stable; `{bonuses}` drifts. Copying variables into the snapshot makes sends cheap and deterministic but can show yesterday’s bonus balance; rendering at send time is fresh but adds a read per message and can leak a mid-campaign balance change into an A/B comparison. Default: copy at launch, re-read only fields the tenant marks as "live". Say this trade-off out loud in an interview — it shows you see data freshness as a *choice*, not an accident.',
            uk: 'Заморожуйте *аудиторію* на запуску, але свідомо вирішуйте, коли заморожувати *змінні*. `{імʼя}` стабільне; `{бонуси}` пливуть. Копіювання змінних у snapshot робить відправки дешевими й детермінованими, але може показати вчорашній баланс бонусів; рендер у момент відправки — свіжий, але додає читання на кожне повідомлення і може влити зміну балансу посеред кампанії в A/B-порівняння. Default: копіювати на запуску, перечитувати лише поля, які tenant позначив як «live». Проговоріть цей trade-off на співбесіді — це показує, що свіжість даних для вас *вибір*, а не випадковість.',
          },
        },
      ],
    },
    {
      id: 'postgres-schema',
      title: { en: 'The PostgreSQL schema', uk: 'Схема в PostgreSQL' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'PostgreSQL is the **source of truth**; Redis (next module) is only the pacing/queue layer and can be rebuilt from PG at any time. Three schema decisions matter. **(1) The snapshot table is keyed `(campaign_id, recipient_id)`** with a monotonically increasing `id` used as the resume **cursor** — a crashed campaign continues from `WHERE id > cursor`, never from zero. **(2) `message_attempts` is partitioned by month**: the 90-day retention becomes `DROP PARTITION` (instant, no vacuum storm) instead of `DELETE FROM … WHERE created_at < …` (hours of dead tuples at this volume). **(3) Counters are a separate tiny table updated incrementally** — the progress bar must never run `SELECT count(*)` over half a million rows on every poll.',
            uk: 'PostgreSQL — **source of truth**; Redis (наступний модуль) — лише шар темпу/черг, і його можна перебудувати з PG будь-коли. Важливі три рішення в схемі. **(1) Snapshot-таблиця з ключем `(campaign_id, recipient_id)`** і монотонним `id`, який слугує **курсором** відновлення — кампанія після падіння продовжується з `WHERE id > cursor`, ніколи з нуля. **(2) `message_attempts` партиціонована по місяцях**: retention 90 днів — це `DROP PARTITION` (миттєво, без vacuum-шторму), а не `DELETE FROM … WHERE created_at < …` (години мертвих кортежів на таких обсягах). **(3) Лічильники — окрема крихітна таблиця з інкрементальним оновленням** — progress bar ніколи не має виконувати `SELECT count(*)` по пів мільйона рядків на кожен poll.',
          },
        },
        {
          kind: 'code',
          lang: 'sql',
          code: `-- Tenant-scoped campaign with a state machine and a resume cursor.
CREATE TABLE campaigns (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  tenant_id      bigint      NOT NULL REFERENCES tenants(id),
  name           text        NOT NULL,
  template       jsonb       NOT NULL,             -- body + variable slots
  channel_order  text[]      NOT NULL,             -- e.g. '{telegram,viber,sms}'
  status         text        NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','scheduled','running','paused','canceled','done')),
  scheduled_at   timestamptz,
  started_at     timestamptz,
  finished_at    timestamptz,
  cursor_id      bigint      NOT NULL DEFAULT 0,   -- resume checkpoint (see M5)
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- The launch-time snapshot. id is the pacing/resume cursor.
CREATE TABLE campaign_recipients (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  campaign_id   bigint NOT NULL REFERENCES campaigns(id),
  recipient_id  bigint NOT NULL,                   -- platform-wide person id
  channels      jsonb  NOT NULL,                   -- {"telegram":"12345","viber":null,"sms":"+380..."}
  variables     jsonb  NOT NULL,                   -- {"name":"Olena","bonuses":540}
  send_state    text   NOT NULL DEFAULT 'pending'
    CHECK (send_state IN ('pending','sending','sent','failed','skipped')),
  UNIQUE (campaign_id, recipient_id)               -- a person enters a campaign once
);
CREATE INDEX ON campaign_recipients (campaign_id, id)
  WHERE send_state = 'pending';                    -- the pacer's working set`,
          note: {
            en: 'The partial index keeps the pacer’s "next batch" scan cheap for the whole campaign lifetime — it shrinks as recipients leave the pending state.',
            uk: 'Частковий index тримає скан «наступного батча» дешевим упродовж усієї кампанії — він стискається в міру виходу одержувачів зі стану pending.',
          },
        },
        {
          kind: 'code',
          lang: 'sql',
          code: `-- One row per physical send. Monthly partitions => retention is DROP PARTITION.
CREATE TABLE message_attempts (
  id            bigint GENERATED ALWAYS AS IDENTITY,
  campaign_id   bigint NOT NULL,
  recipient_id  bigint NOT NULL,
  channel       text   NOT NULL,                   -- telegram | viber | sms
  provider_msg_id text,                            -- for webhook correlation
  status        text   NOT NULL DEFAULT 'sent'
    CHECK (status IN ('sent','delivered','read','failed')),
  error_code    text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (id, created_at)
) PARTITION BY RANGE (created_at);

CREATE TABLE message_attempts_2026_07
  PARTITION OF message_attempts
  FOR VALUES FROM ('2026-07-01') TO ('2026-08-01');
-- retention job: create next month ahead; DROP the partition older than 90 days.

-- Aggregates survive the raw statuses. One row per campaign × channel.
CREATE TABLE campaign_counters (
  campaign_id bigint NOT NULL,
  channel     text   NOT NULL,
  sent        bigint NOT NULL DEFAULT 0,
  delivered   bigint NOT NULL DEFAULT 0,
  read        bigint NOT NULL DEFAULT 0,
  failed      bigint NOT NULL DEFAULT 0,
  skipped     bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (campaign_id, channel)
);`,
          note: {
            en: 'Statuses arrive from provider webhooks for hours after a send — the attempts table absorbs them idempotently by provider_msg_id (M5 covers the webhook path).',
            uk: 'Статуси приходять із webhooks провайдерів ще години після відправки — таблиця attempts приймає їх ідемпотентно за provider_msg_id (шлях webhook’ів — у M5).',
          },
        },
      ],
    },
    {
      id: 'api-and-control-surface',
      title: { en: 'The API & control surface', uk: 'API та поверхня керування' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The marketer’s controls map to a small REST surface plus one WebSocket/SSE stream. The contract that matters: **pause and cancel are *requests*, not RPCs into workers.** They flip the campaign row’s `status`; the pacing loop (M4) re-reads that status between batches, which is what makes the "≤ 30 s to take effect" promise honest — a batch is sized to at most ~30 s of sending. Progress streams from Redis counters (cheap, ~1 s freshness) and is periodically reconciled against `campaign_counters` in PG, so a Redis restart can never invent or lose a percent.',
            uk: 'Керування маркетолога — це невеликий REST + один WebSocket/SSE-потік. Головний контракт: **пауза та скасування — це *запити*, а не RPC у workers.** Вони перемикають `status` у рядку кампанії; цикл темпу (M4) перечитує статус між батчами — саме це робить обіцянку «діє ≤ 30 с» чесною: батч розрахований максимум на ~30 с відправки. Прогрес стрімиться з лічильників Redis (дешево, свіжість ~1 с) і періодично звіряється з `campaign_counters` у PG, тож рестарт Redis не може ані вигадати, ані загубити відсоток.',
          },
        },
        {
          kind: 'table',
          caption: { en: 'Control endpoints and their semantics.', uk: 'Endpoint’и керування та їх семантика.' },
          head: [
            { en: 'Endpoint', uk: 'Endpoint' },
            { en: 'Semantics', uk: 'Семантика' },
            { en: 'Latency promise', uk: 'Обіцянка латентності' },
          ],
          rows: [
            [
              { en: '`POST /campaigns` → `POST /campaigns/:id/launch`', uk: '`POST /campaigns` → `POST /campaigns/:id/launch`' },
              { en: 'Create draft; launch = materialize snapshot + set status=running (or scheduled)', uk: 'Створити draft; launch = матеріалізувати snapshot + status=running (або scheduled)' },
              { en: 'Launch of 500k snapshot: seconds (single INSERT…SELECT)', uk: 'Запуск snapshot’а на 500 тис.: секунди (один INSERT…SELECT)' },
            ],
            [
              { en: '`POST /campaigns/:id/pause` / `resume`', uk: '`POST /campaigns/:id/pause` / `resume`' },
              { en: 'Flip status; pacer honors it at the next batch boundary; OTP traffic untouched', uk: 'Перемкнути status; pacer поважає його на межі наступного батча; OTP не зачіпається' },
              { en: '≤ 30 s (batch ≤ 30 s of work)', uk: '≤ 30 с (батч ≤ 30 с роботи)' },
            ],
            [
              { en: '`POST /campaigns/:id/cancel`', uk: '`POST /campaigns/:id/cancel`' },
              { en: 'Terminal; queued batches drain as no-ops (they re-check status), snapshot kept for the report', uk: 'Термінальний; черги батчів зливаються як no-op (перечитують status), snapshot лишається для звіту' },
              { en: '≤ 30 s', uk: '≤ 30 с' },
            ],
            [
              { en: '`GET /campaigns/:id/progress` + WS/SSE', uk: '`GET /campaigns/:id/progress` + WS/SSE' },
              { en: 'sent/delivered/read/failed/skipped + % — from Redis counters, reconciled with PG', uk: 'sent/delivered/read/failed/skipped + % — з лічильників Redis, звірених із PG' },
              { en: '~1 s freshness', uk: 'свіжість ~1 с' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'Scheduled start is a solved problem — do not build a cron', uk: 'Відкладений старт — розвʼязана задача, не будуйте cron' },
          md: {
            en: 'A campaign "at 09:00 Saturday" is one **delayed job** (BullMQ supports delayed jobs natively) whose only work is flipping the campaign to `running` and kicking the pacer. Resist inventing a scheduler table + polling loop; you would be rebuilding, worse, what the queue already guarantees — including surviving a restart.',
            uk: 'Кампанія «в суботу о 09:00» — це один **delayed job** (BullMQ підтримує відкладені jobs нативно), чия єдина робота — перевести кампанію в `running` і штовхнути pacer. Утримайтесь від винаходу таблиці-планувальника з polling-циклом: ви гірше перебудуєте те, що черга вже гарантує, — включно з переживанням рестарту.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: '500k in 2 h is ~70 msg/s — the task is pacing under external per-channel budgets, not raw throughput.',
      uk: '500 тис. за 2 год — це ~70 msg/s: задача про темп під зовнішні поканальні бюджети, а не про сиру пропускну здатність.',
    },
    {
      en: 'Materialize the segment into a snapshot at launch: it is the campaign’s denominator, resume list and report base — determinism beats freshness here.',
      uk: 'Матеріалізуйте сегмент у snapshot на запуску: це знаменник кампанії, список відновлення і база звіту — детермінізм тут важливіший за свіжість.',
    },
    {
      en: 'PG is the source of truth; Redis/queues are a rebuildable pacing layer. Statuses live 90 days in monthly partitions (retention = DROP PARTITION); aggregates live forever.',
      uk: 'PG — source of truth; Redis/черги — відновлюваний шар темпу. Статуси живуть 90 днів у місячних партиціях (retention = DROP PARTITION); агрегати — назавжди.',
    },
    {
      en: 'Pause/cancel flip a status the pacer re-reads between ≤30 s batches — control is state, not RPC into workers.',
      uk: 'Пауза/скасування перемикають статус, який pacer перечитує між батчами ≤30 с — керування це стан, а не RPC у workers.',
    },
    {
      en: 'Marketing sends are at-most-once by contract (duplicate ≫ loss); the inversion versus OTP drives the whole delivery design in M4–M5.',
      uk: 'Маркетингові відправки за контрактом at-most-once (дубль ≫ втрата); ця інверсія відносно OTP визначає весь дизайн доставки в M4–M5.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Fanning out 500k queue jobs at launch', uk: 'Розгортання 500 тис. jobs у чергу на запуску' },
      body: {
        en: 'Enqueueing one job per recipient at launch floods Redis with hundreds of MB of job state, makes cancel a mass-delete, and moves your denominator into the queue. The snapshot lives in PG; the queue carries small *batch* jobs (M4).',
        uk: 'Один job на одержувача на старті заливає Redis сотнями МБ стану, перетворює cancel на масове видалення і переносить знаменник у чергу. Snapshot живе в PG; черга носить маленькі *батч*-jobs (M4).',
      },
    },
    {
      title: { en: 'Progress by COUNT(*) on demand', uk: 'Прогрес через COUNT(*) на вимогу' },
      body: {
        en: 'A dashboard polling `SELECT count(*) FROM campaign_recipients WHERE …` every second across ten Black-Friday campaigns is a self-inflicted load test. Increment counters at write time; reconcile periodically.',
        uk: 'Дашборд, що щосекунди виконує `SELECT count(*) FROM campaign_recipients WHERE …` по десяти кампаніях Black Friday, — це самозаподіяний load test. Інкрементуйте лічильники на записі; звіряйте періодично.',
      },
    },
    {
      title: { en: 'Re-running the segment query during sending', uk: 'Перевиконання запиту сегмента під час відправки' },
      body: {
        en: 'Live-segment paging is non-deterministic: moved rows are skipped or sent twice, and progress loses its denominator. Snapshot once; iterate by primary key.',
        uk: 'Пейджинг живого сегмента недетермінований: рядки, що змістилися, пропускаються або відправляються двічі, а прогрес втрачає знаменник. Один snapshot; ітерація за primary key.',
      },
    },
    {
      title: { en: 'Keeping raw statuses forever "just in case"', uk: 'Зберігання сирих статусів назавжди «про всяк випадок»' },
      body: {
        en: 'At ~70 msg/s a year of attempts is ~2 billion rows nobody queries. The requirement is explicit: 90 days raw, aggregates forever. Partitions make honoring it a one-line job.',
        uk: 'На ~70 msg/s рік attempts — це ~2 млрд рядків, які ніхто не читає. Вимога явна: 90 днів сирих, агрегати назавжди. З партиціями її дотримання — одна команда.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'Why snapshot the segment at launch instead of querying it live while sending?',
        uk: 'Чому сегмент матеріалізується snapshot’ом на запуску, а не читається живим під час відправки?',
      },
      a: {
        en: 'Determinism: a frozen audience gives a stable denominator for progress, an exact resume list after a crash (cursor over snapshot ids), and a reproducible report. A live query’s membership drifts, so paging it concurrently yields skips and duplicates — and for marketing a duplicate is the worst outcome by contract.',
        uk: 'Детермінізм: заморожена аудиторія дає стабільний знаменник прогресу, точний список відновлення після падіння (курсор по id snapshot’а) і відтворюваний звіт. Членство в живому запиті пливе, тому конкурентний пейджинг дає пропуски й дублі — а для маркетингу дубль за контрактом найгірший результат.',
      },
      level: 'middle',
    },
    {
      q: {
        en: 'Your retention is 90 days for delivery statuses. DELETE with an index or partitioning — and why?',
        uk: 'Retention статусів доставки — 90 днів. DELETE з index’ом чи партиціонування — і чому?',
      },
      a: {
        en: 'Monthly RANGE partitions. DELETE of ~180M rows/quarter bloats the table and WAL, burns vacuum for days and still holds locks; DROP PARTITION is metadata-fast, reclaims space immediately and leaves live partitions untouched. Retention requirements at volume are a partitioning smell almost by definition.',
        uk: 'Місячні RANGE-партиції. DELETE ~180 млн рядків/квартал роздуває таблицю і WAL, днями палить vacuum і все одно тримає locks; DROP PARTITION — швидкий на рівні метаданих, миттєво повертає місце і не чіпає живі партиції. Retention на обсягах — майже за визначенням запах партиціонування.',
      },
      level: 'senior',
    },
  ],
  seeAlso: ['m2-method', 'm4-broadcast-pipeline', 'm5-broadcast-failures', 'm13-transport-matrix'],
  sources: [
    { title: 'Telegram Bot API FAQ — broadcasting limits (~30 msg/s free)', url: 'https://core.telegram.org/bots/faq#broadcasting-to-users' },
    { title: 'Telegram Bot API changelog — paid broadcasts (up to 1000 msg/s)', url: 'https://core.telegram.org/bots/api-changelog#october-31-2024' },
    { title: 'Viber REST API — broadcast_message limits (300 rcpt/req, 500 req/10 s)', url: 'https://developers.viber.com/docs/api/rest-bot-api/' },
    { title: 'BullMQ — architecture (queue state lives in Redis)', url: 'https://docs.bullmq.io/guide/architecture' },
    { title: 'BullMQ — delayed jobs', url: 'https://docs.bullmq.io/guide/jobs/delayed' },
    { title: 'PostgreSQL — table partitioning (DROP PARTITION retention)', url: 'https://www.postgresql.org/docs/current/ddl-partitioning.html' },
  ],
};
