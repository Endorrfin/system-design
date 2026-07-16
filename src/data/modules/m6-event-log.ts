import type { Module } from '../types';

/*
 * M6 · AI QC on an event log — why a log, not a queue (Task 2, part 1 of 3).
 * Facts web-verified 2026-07-16 (see `sources`): Kafka 4.0 is KRaft-only (ZooKeeper removed);
 * consumers default to enable.auto.commit=true with auto.commit.interval.ms=5000 (~5 s → at-least-once);
 * cleanup.policy=delete evicts WHOLE segments once their newest record is older than retention.ms
 * (per-segment, not per-message; segment.ms forces the roll). Aligns with playground stand 03.
 */
export const m6: Module = {
  id: 'm6-event-log',
  num: 6,
  section: 's2-event-log',
  order: 1,
  level: 'middle',
  title: { en: 'Why a log, not a queue', uk: 'Чому лог, а не черга' },
  tagline: {
    en: '200–2000 events/s, four independent consumers, replay as a hard requirement — the shape that demands Kafka.',
    uk: '200–2000 подій/с, чотири незалежні споживачі, replay як тверда вимога — форма, що вимагає Kafka.',
  },
  readMins: 12,
  mentalModel: {
    en: 'A queue destroys what it delivers; a log remembers — when several readers need the same history at their own pace, you need memory, not delivery.',
    uk: 'Черга знищує те, що доставила; лог памʼятає — коли кільком читачам потрібна та сама історія у власному темпі, потрібна памʼять, а не доставка.',
  },
  topics: [
    {
      id: 'queue-vs-log',
      title: { en: 'Queue vs log: delivery vs memory', uk: 'Черга проти логу: доставка проти памʼяті' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Task 1 reached for a queue because its job was to *get work done and forget*: a message delivered, acked, gone. Task 2 asks the opposite question — *what happened, and can four different readers each see all of it, now and a month from now?* That is not a delivery problem, it is a **memory** problem, and it is the whole reason Kafka enters this guide. A queue (BullMQ, RabbitMQ) is a **delivery mechanism**: the broker keeps a message only until a consumer acks it, then *destroys* it; the broker’s own bookkeeping — which message, to whom, acked or not — is the product. A log (Kafka) is an **append-only, ordered file**: a read consumes nothing; data sits on disk until *age or size* evicts it, and each reader carries its own **offset**, a bookmark into the file. Delivery is transient and singular; a log is durable and shareable. Everything else in this section is a consequence of that one difference.',
            uk: 'Задача 1 брала чергу, бо її робота — *зробити роботу й забути*: повідомлення доставлене, acked, зникло. Задача 2 питає протилежне — *що сталося, і чи можуть чотири різні читачі бачити все це, зараз і за місяць?* Це не проблема доставки, це проблема **памʼяті**, і саме тому Kafka зʼявляється в цьому гайді. Черга (BullMQ, RabbitMQ) — це **механізм доставки**: broker тримає повідомлення лише доки consumer не зробить ack, а тоді *знищує* його; власний облік broker’а — яке повідомлення, кому, acked чи ні — і є продуктом. Лог (Kafka) — це **append-only впорядкований файл**: читання нічого не споживає; дані лежать на диску, доки їх не витіснить *вік або розмір*, і кожен читач несе власний **offset** — закладку у файлі. Доставка транзієнтна й одинична; лог довговічний і спільний. Усе інше в цій секції — наслідок цієї єдиної різниці.',
          },
        },
        {
          kind: 'compare',
          a: { en: 'Queue (RabbitMQ / BullMQ)', uk: 'Черга (RabbitMQ / BullMQ)' },
          b: { en: 'Log (Kafka)', uk: 'Лог (Kafka)' },
          rows: [
            [
              { en: 'What a read does', uk: 'Що робить читання' },
              { en: 'Consumes — the ack deletes the message', uk: 'Споживає — ack видаляє повідомлення' },
              { en: 'Peeks — data stays, only the offset advances', uk: 'Зазирає — дані лишаються, рухається лише offset' },
            ],
            [
              { en: 'Who holds your position', uk: 'Хто тримає вашу позицію' },
              { en: 'The broker (per-message ack state)', uk: 'Broker (стан ack на повідомлення)' },
              { en: 'The consumer (an offset per partition)', uk: 'Consumer (offset на партицію)' },
            ],
            [
              { en: 'Many independent readers', uk: 'Багато незалежних читачів' },
              { en: 'Copy the message N times (or a fanout exchange)', uk: 'Копіювати повідомлення N разів (або fanout exchange)' },
              { en: 'N consumer groups over one copy', uk: 'N consumer groups над однією копією' },
            ],
            [
              { en: 'Re-read / replay', uk: 'Перечитати / replay' },
              { en: 'Gone after ack — no going back', uk: 'Зникло після ack — назад не можна' },
              { en: 'Seek the offset back; history is still there', uk: 'Перемотати offset назад; історія на місці' },
            ],
            [
              { en: 'Retention', uk: 'Retention' },
              { en: 'Until consumed (+ TTL / DLQ)', uk: 'Доки не спожито (+ TTL / DLQ)' },
              { en: 'By age or size, regardless of consumption', uk: 'За віком або розміром, незалежно від споживання' },
            ],
            [
              { en: 'Ordering', uk: 'Порядок' },
              { en: 'Per-queue, lost under competing consumers / requeues', uk: 'На чергу, губиться під конкурентними consumers / requeue' },
              { en: 'Total within a partition, and it stays', uk: 'Повний у межах партиції, і він лишається' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'The one-sentence test', uk: 'Тест на одне речення' },
          md: {
            en: 'If two teams would each need *their own copy* of the same stream, you want a log. If a message is a unit of work that exactly one worker should finish once, you want a queue. Task 2 has four teams and a replay clause — log. (Task 3 will have neither and reach for a plain database; the point is that the transport follows the meaning of the message, not fashion.)',
            uk: 'Якщо двом командам потрібна *власна копія* того самого потоку — вам потрібен лог. Якщо повідомлення — це одиниця роботи, яку рівно один worker має завершити один раз, — вам потрібна черга. У Задачі 2 чотири команди й пункт про replay — лог. (Задача 3 не матиме ні того, ні того й візьме звичайну базу; суть у тому, що транспорт іде за змістом повідомлення, а не за модою.)',
          },
        },
      ],
    },
    {
      id: 'four-independent-consumers',
      title: { en: 'Four readers that share nothing', uk: 'Чотири читачі, що не ділять нічого' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The event stream — `message.received`, `message.sent`, `dialog.closed`, at 200–2000 events/s — feeds **four readers that share nothing but the events**: **QC** (an LLM scores every dialog for compliance within 15 min), **dashboard** (live operator metrics, approximate, low-latency), **archiver** (writes the searchable history of Task 4), and **ML** (samples training data, offline, bursty). Each needs **100% of the events at its own pace**. Queue-land offers two bad options: publish every event four times into four queues — now the producer knows every consumer, and a fifth reader is a producer deploy — or a RabbitMQ **fanout exchange**, which broadcasts but still *delivers-and-forgets*, so a slow ML batch backs the exchange up or drops what it can’t keep up with, and *nobody* can replay last week. Log-land is **one topic, four consumer groups**: each group keeps independent offsets into the same partitions, the producer knows nothing about readers, and the fifth reader is a new group id — a *read*, never a write. The decoupling runs in **two dimensions at once**: in knowledge (producer ⟂ consumers) and in time (each consumer’s lag is its own business).',
            uk: 'Потік подій — `message.received`, `message.sent`, `dialog.closed`, 200–2000 подій/с — живить **чотирьох читачів, що не ділять нічого, крім подій**: **QC** (LLM оцінює кожен діалог на compliance за 15 хв), **dashboard** (живі метрики операторів, приблизні, з низькою latency), **archiver** (пише пошукову історію Задачі 4) і **ML** (семплить тренувальні дані, офлайн, сплесками). Кожному потрібні **100% подій у власному темпі**. Черговий світ дає два погані варіанти: публікувати кожну подію чотири рази в чотири черги — тепер producer знає кожного consumer’а, а пʼятий читач — це деплой producer’а — або RabbitMQ **fanout exchange**, який робить broadcast, але все одно *доставляє-й-забуває*, тож повільний ML-батч заторовує exchange або губить те, за чим не встигає, і *ніхто* не перечитає минулий тиждень. Лог-світ — це **один topic, чотири consumer groups**: кожна група тримає незалежні offsets у ті самі партиції, producer не знає про читачів нічого, а пʼятий читач — це новий group id, *читання*, ніколи не запис. Розчеплення йде у **двох вимірах одразу**: у знанні (producer ⟂ consumers) і в часі (лаг кожного consumer’а — його власна справа).',
          },
        },
        {
          kind: 'code',
          lang: 'typescript',
          code: `// One topic, four groups. Each group sees every event; the producer knows none of them.
const topic = 'dialog.events';
for (const groupId of ['qc', 'dashboard', 'archiver', 'ml']) {
  const c = kafka.consumer({ kafkaJS: { groupId, fromBeginning: false } });
  await c.connect();
  await c.subscribe({ topics: [topic] });
  await c.run({ eachMessage: async ({ message }) => handle(groupId, message) });
}
// A fifth reader next quarter = add 'fraud' to this list. No producer change, no new topic, no backfill script.
const producer = kafka.producer();               // the producer side, in full:
await producer.send({ topic, messages: [encode(event)] }); // …it has no subscriber list to maintain.`,
          note: {
            en: 'The producer is a single `send({ topic, messages })` with no list of subscribers. That absence — the producer cannot name a single consumer — is the decoupling made literal.',
            uk: 'Producer — це один `send({ topic, messages })` без списку підписників. Ця відсутність — producer не може назвати жодного consumer’а — і є розчепленням у буквальному вигляді.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Adding a consumer is a read, not a schema change', uk: 'Додати consumer’а — це читання, а не зміна схеми' },
          md: {
            en: 'This is the property that ages well. Six months in, “can we also feed a fraud model from dialogs?” is one new group id reading from `earliest`: it back-fills from whatever retention holds, then rides live. The same request against four hard-wired queues is a producer change, a new queue, a backfill script, and a deploy. Design for the readers you don’t know yet — the log lets them arrive without a migration.',
            uk: 'Саме ця властивість добре старіє. За півроку «а можна ще годувати fraud-модель діалогами?» — це один новий group id, що читає з `earliest`: він добирає з того, що тримає retention, а тоді їде live. Той самий запит проти чотирьох жорстко зашитих черг — це зміна producer’а, нова черга, backfill-скрипт і деплой. Проєктуйте під читачів, яких ще не знаєте, — лог дає їм прийти без міграції.',
          },
        },
      ],
    },
    {
      id: 'loss-vs-duplicates-here',
      title: { en: 'Loss vs duplicates: the contract inverts', uk: 'Втрата проти дублів: контракт інвертується' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Task 1 spent a whole module (M5) making sure a marketing message is **never sent twice**. Here the priority **inverts**. For the QC log a **lost** event is a dialog that never gets scored — a silent compliance hole — while a **duplicate** is the same dialog scored twice, which costs a few cents and is erased by writing the score keyed on the event id. So Task 2 runs **at-least-once**: Kafka durably stores acked, replicated writes, and a consumer commits its offset *after* it finishes the work; a crash between work and commit re-delivers a handful of events, and that is **fine because the consumers are idempotent**. The senior move is to notice the four readers do not share one contract, and to say so:',
            uk: 'Задача 1 витратила цілий модуль (M5), щоб маркетингове повідомлення **не пішло двічі**. Тут пріоритет **інвертується**. Для QC-логу **втрачена** подія — це діалог, який ніколи не оцінили, — тиха діра в compliance, тоді як **дубль** — це той самий діалог, оцінений двічі, що коштує кілька центів і стирається записом оцінки за ключем event id. Тож Задача 2 працює **at-least-once**: Kafka довговічно зберігає acked, репл/іковані записи, а consumer комітить offset *після* завершення роботи; падіння між роботою й комітом переставляє кілька подій, і це **нормально, бо consumers ідемпотентні**. Сеньйорський хід — помітити, що чотири читачі не ділять один контракт, і сказати це вголос:',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'One log, four contracts — each reader’s honest tolerance to loss and duplication.',
            uk: 'Один лог, чотири контракти — чесна толерантність кожного читача до втрати й дублювання.',
          },
          head: [
            { en: 'Reader', uk: 'Читач' },
            { en: 'Loss', uk: 'Втрата' },
            { en: 'Duplicate', uk: 'Дубль' },
            { en: 'Therefore', uk: 'Отже' },
          ],
          rows: [
            [
              { en: 'QC (compliance)', uk: 'QC (compliance)' },
              { en: 'Unacceptable — an unscored dialog is a gap', uk: 'Неприйнятна — неоцінений діалог це діра' },
              { en: 'Cheap — dedupe by event id / upsert', uk: 'Дешевий — dedupe за event id / upsert' },
              { en: 'at-least-once + idempotent upsert', uk: 'at-least-once + ідемпотентний upsert' },
            ],
            [
              { en: 'Dashboard (live)', uk: 'Dashboard (live)' },
              { en: 'Tolerable — a lost tick barely moves a gauge', uk: 'Терпима — втрачений tick майже не рухає індикатор' },
              { en: 'Tolerable — approximate by design', uk: 'Терпимий — приблизний за задумом' },
              { en: 'read latest, commit loosely', uk: 'читати найновіше, комітити вільно' },
            ],
            [
              { en: 'Archiver (history)', uk: 'Archiver (історія)' },
              { en: 'Unacceptable — it is the source of Task 4', uk: 'Неприйнятна — це джерело Задачі 4' },
              { en: 'Cheap — keyed writes are idempotent', uk: 'Дешевий — записи за ключем ідемпотентні' },
              { en: 'at-least-once, commit after the write', uk: 'at-least-once, коміт після запису' },
            ],
            [
              { en: 'ML (training)', uk: 'ML (тренування)' },
              { en: 'Tolerable — sampling anyway', uk: 'Терпима — все одно семплінг' },
              { en: 'Tolerable — dedupe in the dataset', uk: 'Терпимий — dedupe у датасеті' },
              { en: 'read when convenient, big lag is fine', uk: 'читати коли зручно, великий lag ок' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'Auto-commit is at-least-once with a ~5-second blast radius', uk: 'Auto-commit — це at-least-once з радіусом ~5 секунд' },
          md: {
            en: 'Kafka consumers default to `enable.auto.commit=true`, `auto.commit.interval.ms=5000` — offsets are flushed roughly every 5 s on `poll`. Crash after processing but before the flush and you reprocess up to ~5 s of events on restart. For Task 2 that is a feature: idempotent consumers make the duplicates harmless and you keep autocommit’s simplicity. The moment a consumer is *not* idempotent, you move that group to manual commit-after-write — never the reverse.',
            uk: 'Consumers Kafka за замовчуванням мають `enable.auto.commit=true`, `auto.commit.interval.ms=5000` — offsets скидаються приблизно щосекунди-пʼять на `poll`. Падіння після обробки, але до скидання — і після рестарту ви переобробляєте до ~5 с подій. Для Задачі 2 це фіча: ідемпотентні consumers роблять дублі нешкідливими, а ви лишаєте простоту autocommit. Щойно consumer *не* ідемпотентний — переводьте цю групу на ручний коміт-після-запису, ніколи не навпаки.',
          },
        },
      ],
    },
    {
      id: 'topics-and-retention',
      title: { en: 'Topics & retention: the replay window is a config', uk: 'Topics і retention: вікно replay — це конфіг' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The topic is a **decision**, so auto-create is off. `dialog.events` is created explicitly with **3 partitions** (M7’s parallelism budget — chosen now, lived with forever) and **`cleanup.policy=delete`** at **`retention.ms` = 30 days**, because *retention is the replay window*: “re-score the last month with a new model” is a **product** promise written as a broker config. Two subtleties separate a working topic from a demo. First, deletion is **per segment, not per message**: Kafka rolls the log into segment files (`segment.ms`) and drops a *whole* segment only once its **newest** record is older than `retention.ms` — so a 30-day retention on one huge segment can hold 45-day-old data until that segment finally rolls; size segments so retention is actually granular. Second, this is **`delete`, not `compact`**: compaction keeps the *latest value per key* and is for state (a snapshot topic), while an event log wants the full history, so `delete` by age is correct. Retention here is not a cleanup detail — it is the literal answer to “how far back can we replay,” and M7 spends that budget.',
            uk: 'Topic — це **рішення**, тож auto-create вимкнено. `dialog.events` створюється явно з **3 партиціями** (бюджет паралелізму M7 — обраний зараз, з ним жити завжди) і **`cleanup.policy=delete`** з **`retention.ms` = 30 днів**, бо *retention — це вікно replay*: «перерахувати минулий місяць новою моделлю» — це **продуктова** обіцянка, записана як конфіг broker’а. Дві тонкощі відділяють робочий topic від демо. Перша: видалення — **на сегмент, не на повідомлення**: Kafka згортає лог у сегментні файли (`segment.ms`) і викидає *цілий* сегмент лише коли його **найновіший** запис старший за `retention.ms` — тож 30-денний retention на одному величезному сегменті може тримати 45-денні дані, доки той сегмент нарешті не згорнеться; розмір сегментів робіть так, щоб retention був справді гранульованим. Друга: це **`delete`, а не `compact`**: compaction лишає *останнє значення на ключ* і потрібен для state (snapshot-topic), тоді як лог подій хоче повну історію, тож `delete` за віком — правильний. Retention тут не деталь прибирання — це буквальна відповідь на «наскільки назад ми можемо replay», і M7 витрачає цей бюджет.',
          },
        },
        {
          kind: 'code',
          lang: 'typescript',
          code: `// setup: topics are explicit — a log's shape is a design decision, not an accident of first write.
await admin.createTopics({
  topics: [{
    topic: 'dialog.events',
    numPartitions: 3,                 // M7: the parallelism ceiling of EVERY future consumer group
    replicationFactor: 3,             // durability: acked writes survive a broker loss (prod; the stand runs RF=1)
    configEntries: [
      { name: 'cleanup.policy', value: 'delete' },                    // events, not state → age them out
      { name: 'retention.ms',  value: String(30 * 24 * 3600 * 1000) }, // 30d = the replay window (M7 spends it)
      { name: 'segment.ms',    value: String(24 * 3600 * 1000) },      // daily roll → retention stays granular
    ],
  }],
});`,
          note: {
            en: 'The stand runs one node, RF=1, 3 partitions; production runs RF=3 and more partitions — but the *shape* (explicit, keyed, delete-by-age) is identical. Feel it live in playground stand 03 (`npm run setup`).',
            uk: 'Стенд — один вузол, RF=1, 3 партиції; продакшн — RF=3 і більше партицій, але *форма* (явна, за ключем, delete-за-віком) однакова. Відчуйте наживо у стенді 03 (`npm run setup`).',
          },
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'Retention is a product decision wearing an ops costume', uk: 'Retention — це продуктове рішення в костюмі ops' },
          md: {
            en: '“30 days” is not chosen by the platform team; it is chosen by whoever owns “how far back can we re-score, audit, or rebuild.” Longer retention is a longer replay window and a larger disk bill; shorter is cheaper storage and a shorter memory. Put the number in front of the product owner, not only the SRE — it is a promise, priced in gigabytes.',
            uk: '«30 днів» обирає не платформна команда; це обирає той, хто володіє «наскільки назад ми можемо перерахувати, зробити аудит чи відбудувати». Довший retention — довше вікно replay і більший рахунок за диск; коротший — дешевше сховище й коротша памʼять. Кладіть це число перед product owner’ом, а не лише перед SRE — це обіцянка, оцінена в гігабайтах.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'A queue delivers-and-forgets; a log remembers — reads don’t consume, each reader owns an offset, and data lives by age/size, not by acknowledgement. Task 2 is a memory problem, so it’s a log.',
      uk: 'Черга доставляє-й-забуває; лог памʼятає — читання не споживають, кожен читач володіє offset’ом, а дані живуть за віком/розміром, не за ack. Задача 2 — проблема памʼяті, тож це лог.',
    },
    {
      en: 'Four readers that each need 100% of events = one topic + four consumer groups; the producer knows no consumer, so a fifth reader is a new group id, not a producer change.',
      uk: 'Чотири читачі, кожному з яких треба 100% подій = один topic + чотири consumer groups; producer не знає жодного consumer’а, тож пʼятий читач — це новий group id, а не зміна producer’а.',
    },
    {
      en: 'Reliability inverts vs Task 1: here loss (an unscored dialog) is the expensive error and duplicates are cheap → at-least-once + idempotent consumers.',
      uk: 'Надійність інвертується проти Задачі 1: тут втрата (неоцінений діалог) — дорога помилка, а дублі дешеві → at-least-once + ідемпотентні consumers.',
    },
    {
      en: 'Auto-commit (default, ~5 s) makes at-least-once concrete: a crash reprocesses up to ~5 s of events — harmless because consumers are idempotent; drop autocommit only for a non-idempotent group.',
      uk: 'Auto-commit (за замовчуванням, ~5 с) робить at-least-once конкретним: падіння переобробляє до ~5 с подій — нешкідливо, бо consumers ідемпотентні; вимикайте autocommit лише для не-ідемпотентної групи.',
    },
    {
      en: 'The topic is explicit: partitions are the forever parallelism budget, and retention.ms is literally the replay window — a product decision, deleted per-segment by age.',
      uk: 'Topic явний: партиції — це вічний бюджет паралелізму, а retention.ms — буквально вікно replay — продуктове рішення, що видаляється посегментно за віком.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Modelling four readers as four queues', uk: 'Моделювати чотирьох читачів як чотири черги' },
      body: {
        en: 'Publishing every event 4× couples the producer to every consumer and forecloses replay; a fanout exchange broadcasts but still forgets after ack. Four consumer groups over one retained topic is the shape — one write, four independent offsets, replay for free.',
        uk: 'Публікація кожної події 4× звʼязує producer’а з кожним consumer’ом і закриває replay; fanout exchange робить broadcast, але все одно забуває після ack. Чотири consumer groups над одним retained topic — ось форма: один запис, чотири незалежні offsets, replay безкоштовно.',
      },
    },
    {
      title: { en: 'Importing Task 1’s at-most-once reflex', uk: 'Тягнути рефлекс at-most-once із Задачі 1' },
      body: {
        en: 'Treating a duplicate as the expensive error here makes you drop events to avoid double-scoring, creating invisible compliance gaps. In Task 2 duplicates are cheap and idempotently removable; loss is the costly one. Match the contract to what the message means.',
        uk: 'Вважати дубль дорогою помилкою тут — означає губити події, аби уникнути подвійної оцінки, створюючи невидимі діри в compliance. У Задачі 2 дублі дешеві й ідемпотентно усувні; дорога — втрата. Підганяйте контракт під те, що означає повідомлення.',
      },
    },
    {
      title: { en: '“Just set retention.ms” on one giant segment', uk: '«Просто постав retention.ms» на одному гігантському сегменті' },
      body: {
        en: 'Retention deletes whole segments by their newest record, so without a sane `segment.ms` old data lingers well past the window (or, mirror-image, tiny segments thrash the disk). Size `segment.ms` to the granularity the replay window actually needs.',
        uk: 'Retention видаляє цілі сегменти за їх найновішим записом, тож без притомного `segment.ms` старі дані висять далеко за вікном (або, дзеркально, крихітні сегменти молотять диск). Розмір `segment.ms` — під гранульованість, яку насправді потребує вікно replay.',
      },
    },
    {
      title: { en: 'Choosing compact when you mean delete', uk: 'Обрати compact, коли мали на увазі delete' },
      body: {
        en: 'Compaction keeps the last value per key and quietly eats your event history — fatal for a log whose whole point is the full sequence. An event stream is `cleanup.policy=delete`; `compact` is for state/snapshot topics (a keyed “current value” store).',
        uk: 'Compaction лишає останнє значення на ключ і тихо зʼїдає вашу історію подій — фатально для логу, чия суть у повній послідовності. Потік подій — це `cleanup.policy=delete`; `compact` — для state/snapshot-topic (сховище «поточного значення» за ключем).',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'Task 2 has four consumers that each need every event, plus a 30-day replay clause. Why not a RabbitMQ fanout exchange?',
        uk: 'У Задачі 2 чотири consumer’и, кожному потрібна кожна подія, плюс пункт про 30-денний replay. Чому не RabbitMQ fanout exchange?',
      },
      a: {
        en: 'Fanout gives “everyone gets everything,” but it still delivers-and-forgets: once each bound queue acks, the event is gone, so a 30-day replay is impossible without a second store. It also re-couples you operationally — a slow ML consumer backs its queue up or you drop, and a fifth reader is a new binding + queue. A log gives all four independent offsets over one retained copy; replay is seeking an offset back, and the fifth reader is a new group id. The replay clause alone decides it.',
        uk: 'Fanout дає «кожен отримує все», але все одно доставляє-й-забуває: щойно кожна привʼязана черга зробила ack, подія зникла, тож 30-денний replay неможливий без другого сховища. Він також знову звʼязує вас операційно — повільний ML consumer заторовує свою чергу або ви губите, а пʼятий читач — це новий binding + черга. Лог дає всім чотирьом незалежні offsets над однією retained копією; replay — це перемотати offset назад, а пʼятий читач — новий group id. Сам пункт про replay це й вирішує.',
      },
      level: 'middle',
    },
    {
      q: {
        en: 'You said Task 2 is at-least-once while Task 1 was at-most-once. Defend the flip.',
        uk: 'Ви кажете, що Задача 2 — at-least-once, а Задача 1 була at-most-once. Захистіть цей переворот.',
      },
      a: {
        en: 'The cost function flipped, not my mood. In Task 1 a duplicate is a second marketing message or a double OTP — user-visible, sometimes money — so at-most-once. In Task 2 a duplicate is scoring one dialog twice, erased by an upsert keyed on the event id, while a loss is a dialog never checked — an invisible compliance gap. When loss is the expensive error and duplicates are cheap and idempotently removable, at-least-once is correct. Same company, opposite contract, because the messages mean different things.',
        uk: 'Перевернулась cost-функція, а не мій настрій. У Задачі 1 дубль — це друге маркетингове повідомлення чи подвійний OTP — видимий користувачу, іноді гроші — тож at-most-once. У Задачі 2 дубль — це діалог, оцінений двічі, стертий upsert’ом за ключем event id, а втрата — це діалог, який ніколи не перевірили, — невидима діра в compliance. Коли втрата — дорога помилка, а дублі дешеві й ідемпотентно усувні, at-least-once — правильний. Та сама компанія, протилежний контракт, бо повідомлення означають різне.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'A consumer crashes mid-batch under default auto-commit. Exactly what does the next instance see, and when is that a bug?',
        uk: 'Consumer падає посеред батча за замовчуваного auto-commit. Що саме бачить наступний інстанс і коли це баг?',
      },
      a: {
        en: 'Auto-commit flushes offsets about every 5 s on poll, so on restart the group resumes from the last committed offset — up to ~5 s of already-processed events are redelivered. For QC/archiver that’s harmless: the score/write is idempotent, so reprocessing converges. It becomes a bug the instant a consumer has a non-idempotent side effect — charging money, sending a message, incrementing a non-keyed counter — because now the duplicate is real. The fix isn’t “turn off redelivery” (you can’t; it’s the durability model) — it’s make the effect idempotent, or move that group to commit-after-write with smaller batches. Design the effect, not the delivery.',
        uk: 'Auto-commit скидає offsets приблизно щоп’ять секунд на poll, тож після рестарту група продовжує з останнього закоміченого offset — переставляється до ~5 с уже оброблених подій. Для QC/archiver це нешкідливо: оцінка/запис ідемпотентні, тож переобробка сходиться. Це стає багом щойно consumer має не-ідемпотентний side effect — списати гроші, надіслати повідомлення, інкрементувати лічильник без ключа — бо тепер дубль справжній. Фікс не «вимкнути передоставку» (не можна; це модель довговічності) — це зробити ефект ідемпотентним або перевести групу на коміт-після-запису з меншими батчами. Проєктуйте ефект, а не доставку.',
      },
      level: 'senior',
    },
  ],
  seeAlso: ['m5-broadcast-failures', 'm7-consumers-replay', 'm13-transport-matrix'],
  sources: [
    { title: 'Apache Kafka 4.0 release announcement (KRaft-only; ZooKeeper removed)', url: 'https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/' },
    { title: 'Apache Kafka — topic configs (cleanup.policy, retention.ms, segment.ms)', url: 'https://kafka.apache.org/documentation/#topicconfigs' },
    { title: 'Confluent — Kafka retention explained (delete by age/size)', url: 'https://www.confluent.io/learn/kafka-retention/' },
    { title: 'Strimzi — Kafka storage internals: segments, rolling & retention (per-segment deletion)', url: 'https://strimzi.io/blog/2021/12/17/kafka-segment-retention/' },
    { title: 'Confluent — consumer configs (enable.auto.commit, auto.commit.interval.ms=5000)', url: 'https://docs.confluent.io/platform/current/installation/configuration/consumer-configs.html' },
  ],
};
