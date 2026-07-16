import type { Module } from '../types';

/*
 * M1 · The platform: Task A in five minutes (Section I, part 1 of 2). The context every later task
 * builds on — the inbound→outbound messaging core (Task A), the tenancy/channel model, the numbers
 * that size everything, and how Tasks 1–4 are satellites of this core. Beginner level, deliberately
 * short: it is orientation, not a deep dive. Numbers are the task brief's requirements, cited as such.
 */
export const m1: Module = {
  id: 'm1-platform-context',
  num: 1,
  section: 's0-context',
  order: 1,
  level: 'beginner',
  title: { en: 'The platform: Task A in five minutes', uk: 'Платформа: задача A за пʼять хвилин' },
  tagline: {
    en: 'Multi-tenant messaging (TG/Viber/IG/Email), an AI agent, operators — the context every task builds on.',
    uk: 'Multi-tenant месенджинг (TG/Viber/IG/Email), AI-агент, оператори — контекст, на якому стоять усі задачі.',
  },
  readMins: 8,
  mentalModel: {
    en: 'One inbound pipeline, one source of truth, many channels — every later task is a satellite of this core.',
    uk: 'Один inbound-пайплайн, один source of truth, багато каналів — кожна наступна задача є супутником цього ядра.',
  },
  topics: [
    {
      id: 'task-a-flow',
      title: { en: 'The flow: webhook → truth → reply', uk: 'Потік: webhook → істина → відповідь' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Everything in this guide hangs off one flow, called **Task A**: a retail customer writes on Telegram, Viber, Instagram or email; that message must land in one system, get answered — by an AI agent or a human operator — and the reply must go back out on the *same* channel. Concretely: a channel’s **webhook** hits our ingress, which **normalizes** the provider’s payload into our shape and writes it to **PostgreSQL, the source of truth** (the dialog, the message). From there the dialog is **routed**: the **AI agent** handles it first (it can *tool-call* into the retailer’s OMS/CRM to check an order), and on low confidence, repeated failure, or an explicit “I want a human,” it **escalates** to the **operator panel**, where a person sees the whole dialog — bot turns included. The answer flows **outbound** back into the originating channel, with the bot’s first reply expected in **≤ 5 s**. That single loop — *in, persist, decide, out* — is the spine; the four tasks each pick one hard part of it and go deep.',
            uk: 'Усе в цьому гайді тримається на одному потоці, який ми звемо **Задача A**: клієнт ритейлу пише в Telegram, Viber, Instagram чи на email; це повідомлення має потрапити в одну систему, отримати відповідь — від AI-агента чи живого оператора — і відповідь має піти назад тим *самим* каналом. Конкретно: **webhook** каналу б’є в наш ingress, який **нормалізує** payload провайдера у нашу форму й пише в **PostgreSQL — source of truth** (діалог, повідомлення). Звідти діалог **маршрутизується**: **AI-агент** бере його першим (він може *tool-call*-ити в OMS/CRM ритейлера, щоб перевірити замовлення), і за низького confidence, повторних невдач чи явного «хочу людину» — **ескалує** в **панель оператора**, де людина бачить увесь діалог, включно з ботовими репліками. Відповідь іде **outbound** назад у канал походження, і першу відповідь бота чекають за **≤ 5 с**. Ця єдина петля — *увійшло, зберегли, вирішили, вийшло* — і є хребтом; кожна з чотирьох задач бере одну складну її частину й занурюється.',
          },
        },
        {
          kind: 'figure',
          fig: 'platform-architecture',
          caption: {
            en: 'Task A — the platform core. Channels → idempotent webhook ingress → PostgreSQL (source of truth) → AI agent or operator → outbound back to the same channel. The four tasks are satellites of this loop.',
            uk: 'Задача A — ядро платформи. Канали → idempotent webhook ingress → PostgreSQL (source of truth) → AI-агент або оператор → outbound назад у той самий канал. Чотири задачі — супутники цієї петлі.',
          },
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'Webhooks retry — so ingress must be idempotent', uk: 'Webhooks ретраять — тож ingress має бути idempotent' },
          md: {
            en: 'Every messenger re-delivers a webhook if it does not get a fast `200`. So the ingress must dedupe on the provider’s message id: **losing an inbound message is unacceptable; processing one twice must be harmless.** That single rule — write keyed on the provider id, ignore a duplicate — shows up again in every task, because the whole platform is built on channels that retry.',
            uk: 'Кожен месенджер передоставляє webhook, якщо не отримав швидкого `200`. Тож ingress має робити dedupe за id повідомлення провайдера: **втратити вхідне повідомлення неприпустимо; обробити його двічі має бути нешкідливо.** Це єдине правило — запис за ключем id провайдера, ігнорувати дубль — зʼявляється знову в кожній задачі, бо вся платформа стоїть на каналах, що ретраять.',
          },
        },
      ],
    },
    {
      id: 'tenancy-and-channels',
      title: { en: 'Tenancy & channels', uk: 'Тенантність і канали' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'This is a **multi-tenant SaaS**: ~200 retailer companies (**tenants**) share one platform, and a tenant *never* sees another tenant’s data — isolation is a hard rule, enforced as a tenant filter on every query, not a hope. One retailer can own several brands, so several Telegram bots or Viber accounts **map to one tenant**. Four channels are in scope from day one — **Telegram, Viber, Instagram DMs (Meta Graph API), and email/SMS** — and the product promise is that **a new channel can be added “in a week,”** which is a design constraint, not marketing: it means channel specifics (auth, payload shape, rate limits) must live behind one adapter interface, so the core flow never learns a provider’s quirks. Keep the *core* channel-agnostic and push every provider difference to the edge.',
            uk: 'Це **multi-tenant SaaS**: ~200 компаній-ритейлерів (**tenants**) ділять одну платформу, і tenant *ніколи* не бачить даних іншого — ізоляція це жорстке правило, що впроваджується як tenant-фільтр на кожному запиті, а не надія. Один ритейлер може володіти кількома брендами, тож кілька Telegram-ботів чи Viber-акаунтів **мапляться в один tenant**. Чотири канали в scope з першого дня — **Telegram, Viber, Instagram DMs (Meta Graph API) і email/SMS** — а продуктова обіцянка, що **новий канал додається «за тиждень»**, — це проєктне обмеження, не маркетинг: воно означає, що специфіка каналу (auth, форма payload, rate limits) має жити за одним інтерфейсом-адаптером, щоб ядро потоку ніколи не вчило примх провайдера. Тримайте *ядро* канало-незалежним і виштовхуйте кожну різницю провайдера на край.',
          },
        },
        {
          kind: 'callout',
          tone: 'security',
          title: { en: 'Tenant isolation is an invariant, not a WHERE clause you remember', uk: 'Ізоляція tenant — це інваріант, а не WHERE, який ти памʼятаєш' },
          md: {
            en: 'A cross-tenant leak is the worst bug this platform can ship — one retailer reading another’s customer chats. “Remember to add `tenant_id`” does not survive contact with a hurried Friday. Inject the tenant filter at a layer nobody can forget it (a scoped repository, row-level security, a server-set search filter), so a query that omits it is impossible, not merely discouraged. Task 4 revisits this as the *noisy-neighbor* problem when one tenant is 40% of the data.',
            uk: 'Міжтенантний витік — найгірший баг, який ця платформа може випустити: один ритейлер читає чужі чати клієнтів. «Не забудь додати `tenant_id`» не переживає гарячої пʼятниці. Впроваджуйте tenant-фільтр на шарі, де його неможливо забути (scoped repository, row-level security, серверний search-фільтр), щоб запит без нього був неможливим, а не лише небажаним. Задача 4 повертається до цього як до проблеми *noisy-neighbor*, коли один tenant — 40% даних.',
          },
        },
      ],
    },
    {
      id: 'numbers-that-matter',
      title: { en: 'The numbers that matter', uk: 'Числа, що мають значення' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'System design is sizing before it is components, so pin the numbers first — they are what make each task’s answer *different*. The platform runs a modest **~50 msg/s average**, but two things distort that calm baseline: **seasonal spikes of ×10–20** (Black Friday, holidays) and **broadcast waves** — after a mass send (Task 1), a burst of replies arrives within minutes (Task A must not fall over under it). At peak there are up to **10k concurrent dialogs** for the busiest tenant and **~300 operators** online for it (up to ~5k across the platform). History is retained **2 years** with search (Task 4). None of these is huge on its own; the design tension is that they *coincide* — a spike, a broadcast wave, and transactional traffic all at once.',
            uk: 'System design — це спершу sizing, а тоді компоненти, тож закріпіть числа першими — саме вони роблять відповідь кожної задачі *різною*. Платформа тримає скромні **~50 msg/с у середньому**, але дві речі викривлюють цей спокій: **сезонні піки ×10–20** (Black Friday, свята) і **розсилкові хвилі** — після масової відправки (Задача 1) сплеск відповідей приходить за хвилини (Задача A не має впасти під ним). У піку — до **10k одночасних діалогів** у найзавантаженішого tenant’а й **~300 операторів** онлайн у нього (до ~5k по платформі). Історія зберігається **2 роки** з пошуком (Задача 4). Жодне з цих чисел не велике саме по собі; напруга дизайну в тому, що вони *збігаються* — пік, розсилкова хвиля й транзакційний трафік водночас.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'The platform at a glance — the requirements the four tasks size against (task brief).',
            uk: 'Платформа коротко — вимоги, під які розмірюються чотири задачі (з умови).',
          },
          head: [
            { en: 'Dimension', uk: 'Вимір' },
            { en: 'Number', uk: 'Число' },
            { en: 'Why it shapes a design', uk: 'Чому це формує дизайн' },
          ],
          rows: [
            [
              { en: 'Tenants', uk: 'Tenants' },
              { en: '~200 companies', uk: '~200 компаній' },
              { en: 'Isolation + noisy-neighbor (one = 40% of data)', uk: 'Ізоляція + noisy-neighbor (один = 40% даних)' },
            ],
            [
              { en: 'Average load', uk: 'Середнє навантаження' },
              { en: '~50 msg/s', uk: '~50 msg/с' },
              { en: 'Baseline — small; PG+Redis handles it', uk: 'База — мала; PG+Redis тягне' },
            ],
            [
              { en: 'Peaks', uk: 'Піки' },
              { en: '×10–20 + broadcast waves', uk: '×10–20 + розсилкові хвилі' },
              { en: 'Design for the spike, not the average', uk: 'Проєктуй під пік, не під середнє' },
            ],
            [
              { en: 'Concurrent dialogs', uk: 'Одночасних діалогів' },
              { en: 'up to 10k (busiest tenant)', uk: 'до 10k (найзавантаженіший tenant)' },
              { en: 'Operator routing & live updates', uk: 'Маршрутизація операторів і живі оновлення' },
            ],
            [
              { en: 'First-reply SLA (bot)', uk: 'SLA першої відповіді (бот)' },
              { en: '≤ 5 s', uk: '≤ 5 с' },
              { en: 'Transactional traffic can’t wait behind a broadcast', uk: 'Транзакційний трафік не чекає за розсилкою' },
            ],
            [
              { en: 'History retention', uk: 'Зберігання історії' },
              { en: '2 years, searchable', uk: '2 роки, з пошуком' },
              { en: 'Task 4: derived search store + tiering', uk: 'Задача 4: похідне пошукове сховище + tiering' },
            ],
          ],
        },
      ],
    },
    {
      id: 'what-tasks-reuse',
      title: { en: 'What the four tasks reuse', uk: 'Що перевикористовують чотири задачі' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The four design tasks are **not four systems** — they are four satellites of Task A, each reusing its core. Task 1 (broadcasting) sends *through the same outbound* that Task A replies with, and shares its channel rate-limits. Task 2 (QC) reads the *same event stream* Task A produces. Task 3 (booking) is triggered from a bot dialog and sends reminders *through Task A’s outbound*. Task 4 (history) is the *searchable memory* of every Task A message. Reading them as satellites keeps you from re-deriving the platform four times — and it is why the guide teaches the shared skeleton (M2) before any single task.',
            uk: 'Чотири задачі проєктування — це **не чотири системи**, а чотири супутники Задачі A, кожен перевикористовує її ядро. Задача 1 (розсилки) шле *через той самий outbound*, яким Задача A відповідає, і ділить її rate-limits каналів. Задача 2 (QC) читає *той самий потік подій*, який продукує Задача A. Задача 3 (бронювання) стартує з ботового діалогу й шле нагадування *через outbound Задачі A*. Задача 4 (історія) — це *пошукова памʼять* кожного повідомлення Задачі A. Читати їх як супутники — не виводити платформу заново чотири рази; і саме тому гайд вчить спільний скелет (M2) перед будь-якою окремою задачею.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'Each task is a satellite — what it reuses from the Task A core, and the one hard part it owns.',
            uk: 'Кожна задача — супутник: що вона перевикористовує з ядра Задачі A і яку одну складну частину тримає.',
          },
          head: [
            { en: 'Task', uk: 'Задача' },
            { en: 'Reuses from Task A', uk: 'Перевикористовує з Задачі A' },
            { en: 'Its one hard part', uk: 'Її одна складна частина' },
          ],
          rows: [
            [
              { en: '1 · Broadcasting', uk: '1 · Розсилки' },
              { en: 'Outbound + channel rate-limits', uk: 'Outbound + rate-limits каналів' },
              { en: 'Pace 500k to the limits; OTP can’t wait (a queue)', uk: 'Розігнати 500k до лімітів; OTP не чекає (черга)' },
            ],
            [
              { en: '2 · AI QC', uk: '2 · AI QC' },
              { en: 'The event stream Task A emits', uk: 'Потік подій, що емітить Задача A' },
              { en: 'Four consumers + 30-day replay (a log)', uk: 'Чотири consumers + 30-денний replay (лог)' },
            ],
            [
              { en: '3 · Booking', uk: '3 · Бронювання' },
              { en: 'Bot dialog + outbound reminders', uk: 'Ботовий діалог + outbound-нагадування' },
              { en: 'One slot, one buyer under contention (ACID)', uk: 'Один слот, один покупець під конкуренцією (ACID)' },
            ],
            [
              { en: '4 · History & search', uk: '4 · Історія й пошук' },
              { en: 'Every Task A message (source of truth)', uk: 'Кожне повідомлення Задачі A (source of truth)' },
              { en: 'Full-text over 2 years + GDPR (derived store)', uk: 'Повнотекст за 2 роки + GDPR (похідне сховище)' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Read the platform once; solve each task as a delta', uk: 'Прочитай платформу раз; розвʼязуй кожну задачу як дельту' },
          md: {
            en: 'The fastest way through a multi-part system-design interview (or a real roadmap) is to establish the shared core *once* — tenancy, channels, source of truth, outbound — and then present each feature as *what it adds*. It shows the interviewer you see a platform, not a pile of features, and it stops you re-explaining the same webhook four times. M2 turns this into a repeatable method.',
            uk: 'Найшвидший шлях крізь багаточастинну співбесіду з system design (чи реальний roadmap) — встановити спільне ядро *раз*: тенантність, канали, source of truth, outbound — а тоді подавати кожну фічу як *те, що вона додає*. Це показує інтервʼюеру, що ви бачите платформу, а не купу фіч, і рятує від пояснення того самого webhook чотири рази. M2 перетворює це на повторюваний метод.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'Task A is the spine: channel webhook → idempotent ingress → PostgreSQL (source of truth) → AI agent or human operator → outbound back to the same channel, bot first reply ≤5 s.',
      uk: 'Задача A — це хребет: webhook каналу → idempotent ingress → PostgreSQL (source of truth) → AI-агент або оператор → outbound назад у той самий канал, перша відповідь бота ≤5 с.',
    },
    {
      en: 'Multi-tenant (~200 companies): a tenant never sees another’s data; several brands/bots map to one tenant; a new channel must be addable in a week, so provider quirks live behind one adapter.',
      uk: 'Multi-tenant (~200 компаній): tenant не бачить чужих даних; кілька брендів/ботів мапляться в один tenant; новий канал додається за тиждень, тож примхи провайдера живуть за одним адаптером.',
    },
    {
      en: 'Size for the spike, not the average: ~50 msg/s baseline but ×10–20 peaks and broadcast reply-waves that coincide with transactional traffic.',
      uk: 'Розмір під пік, не під середнє: база ~50 msg/с, але піки ×10–20 і розсилкові хвилі відповідей, що збігаються з транзакційним трафіком.',
    },
    {
      en: 'Webhooks retry: losing an inbound message is unacceptable, processing one twice must be harmless — dedupe on the provider id. This idempotency rule recurs in every task.',
      uk: 'Webhooks ретраять: втратити вхідне неприпустимо, обробити двічі має бути нешкідливо — dedupe за id провайдера. Це правило ідемпотентності повторюється в кожній задачі.',
    },
    {
      en: 'The four tasks are satellites of Task A — each reuses the core (outbound, event stream, source of truth) and owns one hard part; solve each as a delta, not a new system.',
      uk: 'Чотири задачі — супутники Задачі A: кожна перевикористовує ядро (outbound, потік подій, source of truth) і тримає одну складну частину; розвʼязуйте кожну як дельту, не як нову систему.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Designing for the average load', uk: 'Проєктувати під середнє навантаження' },
      body: {
        en: '“~50 msg/s, easy” misses the point — the system exists for the ×10–20 spike and the post-broadcast reply wave, when transactional OTPs still need ≤5 s. Always design against the peak the brief hands you, not the calm baseline.',
        uk: '«~50 msg/с, легко» — повз суть: система існує заради піку ×10–20 і хвилі відповідей після розсилки, коли транзакційні OTP усе ще потребують ≤5 с. Завжди проєктуйте проти піку з умови, а не проти спокійної бази.',
      },
    },
    {
      title: { en: 'Letting the channel leak into the core', uk: 'Пускати канал у ядро' },
      body: {
        en: 'Hard-coding Telegram’s payload or rate limits into the main flow makes “add a channel in a week” impossible. Every provider difference belongs behind one adapter; the core speaks a single normalized message shape.',
        uk: 'Зашивати payload чи rate limits Telegram у головний потік робить «додати канал за тиждень» неможливим. Кожна різниця провайдера — за одним адаптером; ядро говорить єдиною нормалізованою формою повідомлення.',
      },
    },
    {
      title: { en: 'Treating tenant isolation as a reminder', uk: 'Вважати ізоляцію tenant нагадуванням' },
      body: {
        en: 'Relying on developers to add `tenant_id` to every query guarantees the one query that forgets. Enforce the filter structurally (scoped repo, RLS, server-set filter) so a cross-tenant read is impossible, not just unlikely.',
        uk: 'Покладатися, що розробники додадуть `tenant_id` у кожен запит, гарантує той один запит, що забуде. Впроваджуйте фільтр структурно (scoped repo, RLS, серверний фільтр), щоб міжтенантне читання було неможливим, а не лише малоймовірним.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'A messenger delivers the same inbound webhook twice. Walk me through what your ingress does.',
        uk: 'Месенджер доставляє той самий вхідний webhook двічі. Проведіть мене, що робить ваш ingress.',
      },
      a: {
        en: 'It dedupes on the provider’s message id. The write that persists an inbound message is keyed (a unique constraint / upsert on `(channel, provider_message_id)`), so the second delivery is a no-op that still returns `200` fast — which is what stops the provider retrying further. The contract is deliberate: losing an inbound message is unacceptable (a customer said something and we dropped it), while processing one twice must be harmless. That is at-least-once delivery made safe by idempotency, and it is the same shape every downstream task reuses.',
        uk: 'Він робить dedupe за id повідомлення провайдера. Запис, що зберігає вхідне, — за ключем (unique constraint / upsert на `(channel, provider_message_id)`), тож друга доставка — це no-op, який усе одно швидко повертає `200`, і саме це спиняє подальші ретраї провайдера. Контракт свідомий: втратити вхідне неприпустимо (клієнт щось сказав, а ми загубили), тоді як обробити двічі має бути нешкідливо. Це at-least-once доставка, зроблена безпечною через ідемпотентність, і це та сама форма, яку перевикористовує кожна задача нижче.',
      },
      level: 'beginner',
    },
    {
      q: {
        en: 'Why insist the four tasks share one core instead of designing each independently?',
        uk: 'Чому наполягати, що чотири задачі ділять одне ядро, а не проєктувати кожну окремо?',
      },
      a: {
        en: 'Because they physically share resources and data, and pretending otherwise creates bugs. Broadcasting and transactional replies compete for the *same* channel rate-limits, so they must be designed together or a promo starves an OTP. QC, the archiver and ML read the *same* event stream, so it has to be a log, not four private queues. Booking and reminders ride Task A’s outbound. And history is just Task A’s messages, searchable. Establishing the shared core once lets each task be a small, honest delta — and it mirrors how you would actually build and staff this, one platform with features, not four systems.',
        uk: 'Бо вони фізично ділять ресурси й дані, і вдавати інше — плодити баги. Розсилки й транзакційні відповіді конкурують за *ті самі* rate-limits каналів, тож їх треба проєктувати разом, інакше промо заморить OTP. QC, архіватор і ML читають *той самий* потік подій, тож це має бути лог, а не чотири приватні черги. Бронювання й нагадування їдуть на outbound Задачі A. А історія — це просто повідомлення Задачі A з пошуком. Встановити спільне ядро раз дозволяє кожній задачі бути малою чесною дельтою — і це віддзеркалює, як ви це справді будували б і укомплектовували: одна платформа з фічами, а не чотири системи.',
      },
      level: 'middle',
    },
  ],
  seeAlso: ['m2-method', 'm3-broadcast-model', 'm13-transport-matrix'],
  sources: [
    { title: 'Telegram Bot API (webhooks, updates)', url: 'https://core.telegram.org/bots/api' },
    { title: 'Viber REST Bot API', url: 'https://developers.viber.com/docs/api/rest-bot-api/' },
    { title: 'Meta — Instagram messaging via the Messenger Platform (Graph API)', url: 'https://developers.facebook.com/docs/messenger-platform/instagram/' },
  ],
};
