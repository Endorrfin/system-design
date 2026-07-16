import type { Module } from '../types';

/*
 * M13 · Queue vs broker vs log — the decision matrix (Section VI, part 1 of 2). The synthesis module:
 * it distils the transport choice made four times across Tasks 1–4 into one question ("what IS the
 * message?") and one table, and it hosts the ★ transport-picker sim (#/decide). Facts reused from the
 * already web-verified matrix of s1–s5 (BullMQ v5 delay/priority/limiter; RabbitMQ 4.3 native
 * priorities + the delayed-message plugin; Kafka has no per-message delay/priority; PG SKIP LOCKED +
 * LISTEN/NOTIFY as a queue; a derived store stays a rebuildable projection). See `sources`.
 */
export const m13: Module = {
  id: 'm13-transport-matrix',
  num: 13,
  section: 's5-tooling',
  order: 1,
  level: 'middle',
  signature: true,
  title: { en: 'Queue vs broker vs log: the decision matrix', uk: 'Черга проти брокера проти логу: матриця рішень' },
  tagline: {
    en: 'BullMQ, RabbitMQ, Kafka, plain PG+Redis — one table of “when which is honest”, distilled from all four tasks.',
    uk: 'BullMQ, RabbitMQ, Kafka, чистий PG+Redis — одна таблиця «коли що чесно», дистильована з чотирьох задач.',
  },
  readMins: 10,
  mentalModel: {
    en: 'Ask what the message IS: work to finish → queue; event that happened → log; row that must not conflict → database.',
    uk: 'Спитай, чим Є повідомлення: робота, яку треба завершити, → черга; подія, що сталася, → лог; рядок без конфліктів → база.',
  },
  topics: [
    {
      id: 'what-is-the-message',
      title: { en: 'The one question: what IS the message?', uk: 'Одне питання: чим Є повідомлення?' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'When engineers argue “Kafka or RabbitMQ?” they have usually skipped the only question that decides it: **what is this message?** Three answers, three homes. (1) A **unit of work to finish once** — send this SMS, resize this image, charge this card — belongs in a **queue**: one worker takes it, does it, acks it, and it is gone. (2) An **event that happened** — `message.received`, `order.placed` — that several readers may care about now *and* next month belongs in a **log**: it is written once, retained, and each reader keeps its own place. (3) A **row that must not conflict** with another row — one slot, one buyer; one account, one balance — is **not a message at all**; its home is a **database**, where a constraint or a transaction decides atomically. Everything people fight about next — delay, priority, replay, fan-out — is a *refinement within a branch*, never the branch itself. Pick the branch first and most “which broker?” debates evaporate.',
            uk: 'Коли інженери сперечаються «Kafka чи RabbitMQ?», вони зазвичай пропустили єдине питання, що це вирішує: **чим є це повідомлення?** Три відповіді, три домівки. (1) **Одиниця роботи, яку треба завершити раз** — надіслати цей SMS, зменшити це зображення, списати цю картку — належить **черзі**: один worker бере її, робить, робить ack, і її нема. (2) **Подія, що сталася** — `message.received`, `order.placed` — про яку кільком читачам може йтися зараз *і* наступного місяця, належить **логу**: записана раз, збережена, і кожен читач тримає власне місце. (3) **Рядок, який не має конфліктувати** з іншим рядком — один слот, один покупець; один рахунок, один баланс — це **взагалі не повідомлення**; його домівка — **база даних**, де constraint чи транзакція вирішують атомарно. Усе, за що потім б’ються — delay, priority, replay, fan-out — це *уточнення в межах гілки*, ніколи не сама гілка. Оберіть гілку першою — і більшість суперечок «який брокер?» випаровуються.',
          },
        },
        {
          kind: 'figure',
          fig: 'transport-decision',
          caption: {
            en: 'One question, three honest answers. Secondary needs (replay, per-message control, a UNIQUE constraint) only confirm the branch you already chose.',
            uk: 'Одне питання, три чесні відповіді. Вторинні потреби (replay, per-message control, UNIQUE constraint) лише підтверджують уже обрану гілку.',
          },
        },
        {
          kind: 'compare',
          a: { en: 'A message you finish (queue)', uk: 'Повідомлення, яке ти завершуєш (черга)' },
          b: { en: 'An event you remember (log)', uk: 'Подія, яку ти памʼятаєш (лог)' },
          rows: [
            [
              { en: 'The verb', uk: 'Дієслово' },
              { en: '“do this, once” — then forget it', uk: '«зроби це, раз» — і забудь' },
              { en: '“this happened” — remember it for whoever asks', uk: '«це сталося» — памʼятай для всіх, хто спитає' },
            ],
            [
              { en: 'A read', uk: 'Читання' },
              { en: 'Consumes — the ack deletes it', uk: 'Споживає — ack видаляє' },
              { en: 'Peeks — data stays, the offset moves', uk: 'Зазирає — дані лишаються, offset рухається' },
            ],
            [
              { en: 'Many readers', uk: 'Багато читачів' },
              { en: 'Awkward — copy to N queues', uk: 'Незручно — копія в N черг' },
              { en: 'Native — N consumer groups over one copy', uk: 'Нативно — N consumer groups над однією копією' },
            ],
            [
              { en: 'Per-message delay / priority', uk: 'Per-message delay / priority' },
              { en: 'A superpower (BullMQ / RabbitMQ)', uk: 'Суперсила (BullMQ / RabbitMQ)' },
              { en: 'Absent — offset order only', uk: 'Відсутня — лише порядок offset' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Start from what disqualifies, not what scores', uk: 'Починай з того, що дискваліфікує, а не що набирає бали' },
          md: {
            en: 'Two of the axes are not tie-breakers, they are *hard constraints* that cross a candidate off before any scoring: **“the message is a row that must not conflict”** rules out every broker (a log records that a double-book happened; only a constraint prevents it), and **“you must replay history later”** rules out both queues (a queue destroys on ack — there is nothing to replay). The senior habit is to apply the disqualifiers first: they usually leave one branch standing, and then throughput, ordering and ops merely pick *within* it. The picker below applies them in exactly that order — watch candidates get ruled out, not just outscored.',
            uk: 'Дві осі — не тай-брейкери, а *жорсткі обмеження*, що викреслюють кандидата до будь-якого підрахунку: **«повідомлення — це рядок, який не має конфліктувати»** вибиває кожен брокер (лог фіксує, що подвійне бронювання сталося; лише constraint йому завадить), а **«треба replay історії потім»** вибиває обидві черги (черга знищує на ack — replay-ити нічого). Сеньйорська звичка — застосовувати дискваліфікатори першими: вони зазвичай лишають одну гілку, а тоді throughput, порядок і ops лише обирають *усередині* неї. Picker нижче застосовує їх саме в цьому порядку — дивіться, як кандидати вибувають, а не просто програють за балами.',
          },
        },
      ],
    },
    {
      id: 'the-matrix',
      title: { en: 'The matrix — four candidates, one table', uk: 'Матриця — чотири кандидати, одна таблиця' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Here is the whole guide’s tooling track in one table. The four candidates are the ones a NestJS + PostgreSQL + Redis shop actually reaches for: **plain PG+Redis** (no broker — a job table with `SKIP LOCKED`, a `due_at` poller, Redis for hot state), **BullMQ** (a work queue that is a *library on the Redis you already run*), **RabbitMQ** (a real *message broker* with rich routing), and **Kafka** (an *event log*). Read it by **column** to learn a tool; decide by **row** — find the one capability your task truly requires and see who has it natively versus who fakes it by hand.',
            uk: 'Ось увесь tooling-трек гайду в одній таблиці. Чотири кандидати — ті, за якими справді тягнеться команда на NestJS + PostgreSQL + Redis: **чистий PG+Redis** (без брокера — таблиця job із `SKIP LOCKED`, poller за `due_at`, Redis для гарячого стану), **BullMQ** (work queue, що є *бібліотекою на Redis, який уже працює*), **RabbitMQ** (справжній *message broker* з багатим routing) і **Kafka** (*лог подій*). Читайте по **колонках**, щоб вивчити інструмент; вирішуйте по **рядках** — знайдіть ту єдину здатність, яку задача справді вимагає, і подивіться, у кого вона нативна, а хто підробляє її вручну.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'The transport matrix. “DIY” = you build it in application code; “native” = the tool does it for you. Facts web-verified 2026-07 (BullMQ v5, RabbitMQ 4.3, Kafka 4.x, PostgreSQL 18).',
            uk: 'Матриця транспортів. «DIY» = будуєш у коді застосунку; «native» = інструмент робить це за тебе. Факти звірені 2026-07 (BullMQ v5, RabbitMQ 4.3, Kafka 4.x, PostgreSQL 18).',
          },
          head: [
            { en: 'Axis', uk: 'Вісь' },
            { en: 'PG + Redis', uk: 'PG + Redis' },
            { en: 'BullMQ', uk: 'BullMQ' },
            { en: 'RabbitMQ', uk: 'RabbitMQ' },
            { en: 'Kafka', uk: 'Kafka' },
          ],
          rows: [
            [
              { en: 'What it is', uk: 'Що це' },
              { en: 'A database (+ cache)', uk: 'База даних (+ кеш)' },
              { en: 'A work queue on Redis', uk: 'Work queue на Redis' },
              { en: 'A message broker', uk: 'Message broker' },
              { en: 'An event log', uk: 'Лог подій' },
            ],
            [
              { en: 'Per-message delay', uk: 'Per-message delay' },
              { en: 'DIY — `due_at` + poller', uk: 'DIY — `due_at` + poller' },
              { en: 'Native — delayed jobs', uk: 'Native — delayed jobs' },
              { en: 'Plugin — delayed-message exchange', uk: 'Plugin — delayed-message exchange' },
              { en: 'None — offset order only', uk: 'Немає — лише порядок offset' },
            ],
            [
              { en: 'Per-message priority', uk: 'Per-message priority' },
              { en: 'DIY — `ORDER BY`', uk: 'DIY — `ORDER BY`' },
              { en: 'Native — prioritized jobs', uk: 'Native — prioritized jobs' },
              { en: 'Native — priority queues (few bands)', uk: 'Native — priority queues (кілька смуг)' },
              { en: 'None', uk: 'Немає' },
            ],
            [
              { en: 'Rate limit / pacing', uk: 'Rate limit / pacing' },
              { en: 'DIY — token bucket in Redis', uk: 'DIY — token bucket у Redis' },
              { en: 'Built-in limiter', uk: 'Вбудований limiter' },
              { en: 'App-side (prefetch)', uk: 'На боці застосунку (prefetch)' },
              { en: 'Consumer paces itself', uk: 'Consumer сам задає темп' },
            ],
            [
              { en: 'Retry / DLQ', uk: 'Retry / DLQ' },
              { en: 'DIY — `attempts` column', uk: 'DIY — колонка `attempts`' },
              { en: 'Built-in — attempts + failed set', uk: 'Вбудовано — attempts + failed set' },
              { en: 'DLX → dead-letter queue', uk: 'DLX → dead-letter queue' },
              { en: 'None classic · redelivery via share groups (KIP-932)', uk: 'Немає класично · redelivery через share groups (KIP-932)' },
            ],
            [
              { en: 'Fan-out to N independent readers', uk: 'Fan-out до N незалежних читачів' },
              { en: 'DIY — copy rows', uk: 'DIY — копіювати рядки' },
              { en: 'Awkward — N queues', uk: 'Незручно — N черг' },
              { en: 'Fanout / topic exchange', uk: 'Fanout / topic exchange' },
              { en: 'Native — N consumer groups', uk: 'Native — N consumer groups' },
            ],
            [
              { en: 'Replay / re-read history', uk: 'Replay / перечитати історію' },
              { en: 'Re-query the table', uk: 'Перечитати таблицю' },
              { en: 'No — acked = gone', uk: 'Ні — acked = зникло' },
              { en: 'No — acked = gone', uk: 'Ні — acked = зникло' },
              { en: 'Yes — seek the offset back', uk: 'Так — перемотати offset' },
            ],
            [
              { en: 'Ordering', uk: 'Порядок' },
              { en: '`ORDER BY` / per-key lock', uk: '`ORDER BY` / per-key lock' },
              { en: 'Per-queue (lost under competition)', uk: 'На чергу (губиться під конкуренцією)' },
              { en: 'Per-queue (same caveat)', uk: 'На чергу (те саме застереження)' },
              { en: 'Total within a partition', uk: 'Повний у межах партиції' },
            ],
            [
              { en: 'Retention', uk: 'Retention' },
              { en: 'As long as the row lives', uk: 'Поки живе рядок' },
              { en: 'Until processed (+ keep N)', uk: 'Доки не оброблено (+ тримати N)' },
              { en: 'Until acked (+ TTL / DLX)', uk: 'Доки не acked (+ TTL / DLX)' },
              { en: 'By age / size, regardless of reads', uk: 'За віком / розміром, незалежно від читань' },
            ],
            [
              { en: 'Throughput ceiling', uk: 'Стеля throughput' },
              { en: 'DB-bound (tens–hundreds/s)', uk: 'Обмежена БД (десятки–сотні/с)' },
              { en: 'Thousands/s', uk: 'Тисячі/с' },
              { en: 'Tens of thousands/s', uk: 'Десятки тисяч/с' },
              { en: '100k+/s', uk: '100k+/с' },
            ],
            [
              { en: 'Ops cost (what you run)', uk: 'Ops-ціна (що тримаєш)' },
              { en: 'Nothing new', uk: 'Нічого нового' },
              { en: 'A library on Redis', uk: 'Бібліотека на Redis' },
              { en: 'A broker to operate', uk: 'Брокер в експлуатацію' },
              { en: 'A cluster to operate', uk: 'Кластер в експлуатацію' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'The default reach, for THIS stack', uk: 'Дефолтний вибір для ЦЬОГО стека' },
          md: {
            en: 'Recommended starting points for a NestJS + PG + Redis platform, before any special requirement overrides them: a **row that must not conflict → PG+Redis** (Task 3, Task 4 writes); a **Node work queue with delay/priority/rate-limit → BullMQ** (Task 1 — no new broker to run); an **event stream with replay and many readers → Kafka** (Task 2); **complex routing or polyglot workers → RabbitMQ**. Reach past PG+Redis only when a row in the table forces you to — not by default.',
            uk: 'Рекомендовані стартові точки для платформи NestJS + PG + Redis, доки якась особлива вимога їх не перекриє: **рядок, який не має конфліктувати → PG+Redis** (Задача 3, записи Задачі 4); **Node work queue з delay/priority/rate-limit → BullMQ** (Задача 1 — жодного нового брокера); **потік подій з replay і багатьма читачами → Kafka** (Задача 2); **складний routing чи polyglot workers → RabbitMQ**. Виходьте за PG+Redis лише коли рядок таблиці змушує — не за замовчуванням.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Kafka is growing queue semantics (KIP-932) — the branch still holds', uk: 'Kafka відрощує queue-семантику (KIP-932) — гілка все одно тримається' },
          md: {
            en: 'Be current and precise: Kafka 4.x shipped **Share Groups** (KIP-932, GA) — queue-style consumption with per-message acknowledgement, redelivery, and many consumers sharing one partition. That genuinely narrows the log-vs-queue gap. But the two capabilities the matrix leans on it still does **not** have: **per-message priority and per-message delay** (KIP-349 and KIP-1277 remain proposals). So the branch logic is unchanged — if the message is work that needs delay/priority/rate-limit, a purpose-built queue is still the honest answer; reach for Kafka-as-queue only when you are already all-in on Kafka and would rather run one system than the best-fit one.',
            uk: 'Будьте точні й актуальні: Kafka 4.x випустила **Share Groups** (KIP-932, GA) — споживання в стилі черги з per-message acknowledgement, redelivery і багатьма consumers на одну партицію. Це справді звужує розрив log-проти-queue. Але двох здатностей, на які спирається матриця, у неї все ще **немає**: **per-message priority і per-message delay** (KIP-349 і KIP-1277 лишаються пропозиціями). Тож логіка гілки не змінилась — якщо повідомлення це робота, що потребує delay/priority/rate-limit, purpose-built черга досі чесна відповідь; тягніться до Kafka-як-черги лише коли ви вже повністю на Kafka й радше тримали б одну систему, ніж найкращу під задачу.',
          },
        },
        {
          kind: 'sim',
          sim: 'transport-picker',
          caption: {
            en: 'The matrix, made interactive. Load a task, step through the axes, and watch the ranking resolve — including the hard constraints that rule candidates out. Also lives at #/decide.',
            uk: 'Матриця в інтерактиві. Завантажте задачу, пройдіть осі й дивіться, як складається рейтинг — включно з жорсткими обмеженнями, що вибивають кандидатів. Також живе на #/decide.',
          },
        },
      ],
    },
    {
      id: 'pg-redis-is-often-enough',
      title: { en: 'PG + Redis is often enough', uk: 'PG + Redis часто достатньо' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Notice what the matrix quietly proves: **two of the four tasks touch no broker at all.** Booking (Task 3) is a row problem solved by a `UNIQUE` constraint; history writes (Task 4) are rows in the source-of-truth Postgres. The database you already run is a competent *work queue* and a competent *scheduler* until a specific pressure proves otherwise. `SELECT … FOR UPDATE SKIP LOCKED` turns a table into a **competing-consumer queue** — each worker grabs a different unlocked row, no double-processing, no new infrastructure. `LISTEN`/`NOTIFY` is a cheap wake-up so pollers do not busy-loop. A `due_at` column plus a poller is delayed jobs. And **Redis** carries the hot, ephemeral state the DB should not: rate-limit token buckets, hold TTLs, live counters, SSE fan-out. Most “we need a queue” moments are really “we need `SKIP LOCKED` and a Redis token bucket.”',
            uk: 'Зверніть увагу, що тихо доводить матриця: **дві з чотирьох задач не торкаються брокера взагалі.** Бронювання (Задача 3) — це проблема рядка, розвʼязана `UNIQUE` constraint; записи історії (Задача 4) — рядки в Postgres як source of truth. База, яку ви вже тримаєте, — компетентна *work queue* й компетентний *планувальник*, доки конкретний тиск не доведе інше. `SELECT … FOR UPDATE SKIP LOCKED` перетворює таблицю на **чергу competing-consumer** — кожен worker хапає інший незаблокований рядок, без подвійної обробки, без нової інфраструктури. `LISTEN`/`NOTIFY` — дешеве пробудження, щоб pollers не крутилися вхолосту. Колонка `due_at` плюс poller — це delayed jobs. А **Redis** несе гарячий, ефемерний стан, який не має нести БД: token buckets rate-limit, hold TTL, живі лічильники, SSE fan-out. Більшість моментів «нам потрібна черга» насправді «нам потрібні `SKIP LOCKED` і Redis token bucket».',
          },
        },
        {
          kind: 'code',
          lang: 'sql',
          code: `-- A Postgres table IS a competing-consumer work queue. No broker required.
-- Each worker atomically claims a different row; SKIP LOCKED steps over locked ones.
WITH job AS (
  SELECT id FROM outbound_jobs
  WHERE status = 'ready' AND run_after <= now()   -- run_after = delayed jobs, for free
  ORDER BY priority DESC, run_after                -- priority = ORDER BY, for free
  FOR UPDATE SKIP LOCKED                           -- the whole trick: no two workers grab the same row
  LIMIT 1
)
UPDATE outbound_jobs j SET status = 'sent', attempts = attempts + 1
FROM job WHERE j.id = job.id
RETURNING j.id;
-- LISTEN/NOTIFY wakes idle workers instead of a tight poll loop:
--   NOTIFY jobs_ready;   -- on insert (a trigger)
--   LISTEN jobs_ready;   -- in each worker`,
          note: {
            en: '`SKIP LOCKED` is the same primitive M9 used to make a booking safe — here it makes a queue. One tool, two jobs; that reuse is exactly why the DB is “often enough.”',
            uk: '`SKIP LOCKED` — той самий примітив, яким M9 робив бронювання безпечним; тут він робить чергу. Один інструмент, дві задачі; саме це перевикористання й робить БД «часто достатньою».',
          },
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'When the DB-as-queue actually breaks', uk: 'Коли БД-як-черга справді ламається' },
          md: {
            en: 'The honest limits, so you graduate on evidence not vibes: **high churn** (millions of short-lived rows/day) bloats the table with dead tuples and puts you at war with autovacuum; **sustained thousands/s** exceeds what one primary comfortably commits; **fan-out to many independent readers** or a **replay window** are things a table simply does not do. Hit any of those and it is time for a real transport — BullMQ or RabbitMQ for work, Kafka for a log. Below them, reaching for a broker is undifferentiated ops you will maintain forever.',
            uk: 'Чесні межі, щоб ви переростали на доказах, а не на відчуттях: **висока плинність** (мільйони короткоживучих рядків/день) роздуває таблицю мертвими кортежами й веде вас у війну з autovacuum; **сталі тисячі/с** перевищують те, що один primary спокійно комітить; **fan-out до багатьох незалежних читачів** чи **вікно replay** — це те, чого таблиця просто не робить. Впертися в будь-що з цього — час для справжнього транспорту: BullMQ чи RabbitMQ для роботи, Kafka для логу. Нижче цих меж тягнутися до брокера — це зайвий ops, який ви підтримуватимете вічно.',
          },
        },
      ],
    },
    {
      id: 'when-nosql-earns-its-place',
      title: { en: 'When NoSQL earns its place', uk: 'Коли NoSQL виправданий' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The mirror-image discipline: a **specialized store earns its place only when the primary store provably cannot do the job, and you can rebuild the specialized one from the source of truth.** Task 4 is the honest example. Postgres full-text search hits a real ceiling — no BM25 ranking, weak faceting, no built-in Ukrainian configuration, and heavy queries contending with OLTP (M11) — so a dedicated **OpenSearch** projection is justified. But it stays a **projection**: an outbox keeps it in sync (M12), it is tenant-filtered, and if it burns down you rebuild it from Postgres. **S3** similarly earns cold, cheap storage for blobs and old tiers. What is *not* justified is reaching for MongoDB or Elasticsearch as the **first** store “so we can scale later”: now you have two sources of truth, a dual-write correctness problem (M12’s whole subject), and a migration you did not need. The rule: **new store as a derived, rebuildable cache — never as the first source of truth.**',
            uk: 'Дзеркальна дисципліна: **спеціалізоване сховище виправдане лише коли первинне доведено не може зробити роботу, і ви можете відбудувати спеціалізоване з source of truth.** Задача 4 — чесний приклад. Повнотекстовий пошук Postgres упирається в реальну стелю — немає BM25-ранжування, слабке faceting, немає вбудованої української конфігурації, а важкі запити конкурують з OLTP (M11) — тож окрема проєкція **OpenSearch** виправдана. Але вона лишається **проєкцією**: outbox тримає її в синхроні (M12), вона фільтрована за tenant, і якщо згорить — ви відбудовуєте її з Postgres. **S3** так само заробляє холодне, дешеве сховище для blob’ів і старих tier’ів. Що *не* виправдано — тягнутися до MongoDB чи Elasticsearch як **першого** сховища «щоб потім масштабуватись»: тепер у вас два source of truth, проблема коректності dual-write (уся тема M12) і міграція, якої не було потреби. Правило: **нове сховище — як похідний, відбудовуваний кеш, ніколи як перший source of truth.**',
          },
        },
        {
          kind: 'compare',
          a: { en: 'Earns its place', uk: 'Виправдане' },
          b: { en: 'Premature (a smell)', uk: 'Передчасне (запах)' },
          rows: [
            [
              { en: 'Why', uk: 'Чому' },
              { en: 'The primary store provably cannot (BM25, facets, ua config)', uk: 'Первинне доведено не може (BM25, facets, ua config)' },
              { en: '“It scales” / “everyone uses it” — no measured limit', uk: '«Воно масштабується» / «усі юзають» — без виміряної межі' },
            ],
            [
              { en: 'Role', uk: 'Роль' },
              { en: 'A derived projection of the source of truth', uk: 'Похідна проєкція source of truth' },
              { en: 'A second source of truth (dual-write)', uk: 'Другий source of truth (dual-write)' },
            ],
            [
              { en: 'If it burns down', uk: 'Якщо згорить' },
              { en: 'Rebuild it from Postgres (M12 alias swap)', uk: 'Відбудувати з Postgres (M12 alias swap)' },
              { en: 'Data loss — it held the only copy', uk: 'Втрата даних — тримало єдину копію' },
            ],
            [
              { en: 'Consistency', uk: 'Консистентність' },
              { en: 'Eventual, via an outbox (M12)', uk: 'Eventual, через outbox (M12)' },
              { en: 'Two writes, no transaction spanning them', uk: 'Два записи, без транзакції поверх них' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'The source of truth is boring on purpose', uk: 'Source of truth нудний навмисно' },
          md: {
            en: 'Keep the invariant — the money, the booking, the “this actually happened” — in the store with transactions and constraints, which for this platform is Postgres. Every exciting store around it (a search index, a stream, a blob bucket, a cache) is allowed to be *eventually consistent and rebuildable* precisely because it is **not** the source of truth. That is what buys you the freedom to reindex, replay, tier and delete without fear. Choose boredom at the centre so you can afford excitement at the edges.',
            uk: 'Тримайте інваріант — гроші, бронювання, «це справді сталося» — у сховищі з транзакціями й constraint’ами, яким для цієї платформи є Postgres. Кожному яскравому сховищу навколо (пошуковий індекс, стрім, bucket blob’ів, кеш) дозволено бути *eventually consistent і відбудовуваним* саме тому, що воно **не** source of truth. Саме це купує вам свободу reindex, replay, tiering і видалення без страху. Обирайте нудьгу в центрі, щоб дозволити собі яскравість на краях.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'The transport follows the meaning of the message: work to finish → queue; event that happened → log; a row that must not conflict → database. Everything else (delay, priority, replay, fan-out) is a refinement within a branch.',
      uk: 'Транспорт іде за змістом повідомлення: робота на виконання → черга; подія, що сталася → лог; рядок без конфлікту → база. Усе інше (delay, priority, replay, fan-out) — уточнення в межах гілки.',
    },
    {
      en: 'Apply hard constraints before soft scores: a row rules out every broker; a replay clause rules out both queues. The disqualifiers usually leave one branch standing.',
      uk: 'Застосовуйте жорсткі обмеження перед мʼякими балами: рядок вибиває кожен брокер; пункт про replay вибиває обидві черги. Дискваліфікатори зазвичай лишають одну гілку.',
    },
    {
      en: 'Per-message delay/priority/rate-limit is the queue’s superpower and Kafka has none of it; replay + many independent readers is the log’s and a queue cannot fake it. Don’t ask one shape to be another.',
      uk: 'Per-message delay/priority/rate-limit — суперсила черги, а Kafka не має її зовсім; replay + багато незалежних читачів — суперсила логу, і черга її не підробить. Не просіть одну форму бути іншою.',
    },
    {
      en: 'Two of the four tasks need no broker: PG (SKIP LOCKED, LISTEN/NOTIFY, due_at) + Redis (hot state) is a competent queue and scheduler until churn, throughput, fan-out or replay prove otherwise.',
      uk: 'Дві з чотирьох задач не потребують брокера: PG (SKIP LOCKED, LISTEN/NOTIFY, due_at) + Redis (гарячий стан) — компетентна черга й планувальник, доки плинність, throughput, fan-out чи replay не доведуть інше.',
    },
    {
      en: 'A specialized/NoSQL store earns its place only as a rebuildable projection of a Postgres source of truth (Task 4’s OpenSearch), never as the first store reached for “to scale.”',
      uk: 'Спеціалізоване/NoSQL сховище виправдане лише як відбудовувана проєкція Postgres як source of truth (OpenSearch Задачі 4), ніколи як перше сховище, узяте «щоб масштабуватись».',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Starting from the tool, not the message', uk: 'Починати з інструмента, а не з повідомлення' },
      body: {
        en: '“Let’s use Kafka” before anyone has said what the message is. Name the message first — work, event, or row — and the branch (and half the argument) resolves itself. The tool is the last decision, not the first.',
        uk: '«Візьмемо Kafka» ще до того, як хтось сказав, чим є повідомлення. Спершу назвіть повідомлення — робота, подія чи рядок — і гілка (та половина суперечки) вирішиться сама. Інструмент — остання ухвала, не перша.',
      },
    },
    {
      title: { en: 'Using a log as a work queue', uk: 'Використовувати лог як work queue' },
      body: {
        en: 'Even after Share Groups (KIP-932) gave Kafka per-message ack and redelivery, it still has no per-message **priority or delay** — two things a control-heavy work queue is *made of*. Pushing “do this, but this one first, and that one in 10 minutes” through Kafka means rebuilding scheduling by hand. If the message is work that needs delay or priority, use a queue.',
        uk: 'Навіть після Share Groups (KIP-932), що дали Kafka per-message ack і redelivery, у неї все ще немає per-message **priority чи delay** — двох речей, з яких *складається* контроль-важка work queue. Пхати «зроби це, але це першим, а те за 10 хвилин» через Kafka — відбудовувати планування вручну. Якщо повідомлення — робота, що потребує delay чи priority, беріть чергу.',
      },
    },
    {
      title: { en: 'Using a queue where you needed a log', uk: 'Використовувати чергу там, де потрібен лог' },
      body: {
        en: 'Four fan-out queues feel fine until a “re-score the last 30 days” requirement lands and there is nothing to replay — the messages were acked away. If several readers each need the full history now and later, that was always a log.',
        uk: 'Чотири fan-out черги здаються нормальними, доки не прилетить вимога «перерахувати останні 30 днів», а replay-ити нічого — повідомлення зникли після ack. Якщо кільком читачам потрібна повна історія зараз і потім — це завжди був лог.',
      },
    },
    {
      title: { en: 'Premature NoSQL / premature broker', uk: 'Передчасний NoSQL / передчасний брокер' },
      body: {
        en: 'Adding a second store or a broker “to scale” before a measured limit forces it buys a dual-write correctness problem and permanent ops for throughput you do not have. Start on PG+Redis; graduate on evidence.',
        uk: 'Додавати друге сховище чи брокер «щоб масштабуватись» до того, як виміряна межа змусить, — купувати проблему коректності dual-write і постійний ops заради throughput, якого немає. Починайте на PG+Redis; переростайте на доказах.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: '“Kafka or RabbitMQ?” — how do you actually choose?',
        uk: '«Kafka чи RabbitMQ?» — як ви реально обираєте?',
      },
      a: {
        en: 'I refuse the framing and ask what the message is first. If it is work to finish once, it is a queue — and then RabbitMQ vs BullMQ is decided by stack (polyglot or complex routing → RabbitMQ; a Node shop already on Redis → BullMQ), not by throughput. If it is an event that several readers need now and on replay, it is a log — Kafka. RabbitMQ and Kafka are not competitors on the same axis; one is a broker that delivers-and-forgets, the other a log that remembers. The question “which broker?” only makes sense after you have decided you are in the queue branch at all.',
        uk: 'Я відмовляюсь від такої постановки й спершу питаю, чим є повідомлення. Якщо це робота на один раз — це черга, і тоді RabbitMQ проти BullMQ вирішує стек (polyglot чи складний routing → RabbitMQ; Node-команда вже на Redis → BullMQ), а не throughput. Якщо це подія, потрібна кільком читачам зараз і на replay — це лог, Kafka. RabbitMQ і Kafka — не конкуренти на одній осі; один — брокер, що доставляє-й-забуває, інший — лог, що памʼятає. Питання «який брокер?» має сенс лише після того, як ви взагалі вирішили, що ви в гілці черги.',
      },
      level: 'middle',
    },
    {
      q: {
        en: 'You inherit a design that routes booking confirmations through Kafka. Critique it.',
        uk: 'Вам дістається дизайн, що жене підтвердження бронювань через Kafka. Розкритикуйте.',
      },
      a: {
        en: 'A booking is a row that must not conflict — one slot, one buyer — and a log cannot enforce that; it can only record that a double-book already happened. The correctness lives in a `UNIQUE` constraint (or a transaction) in Postgres, decided atomically at commit. Routing confirmations through Kafka adds a moving part, at-least-once duplicates, and eventual consistency to an invariant that needs none of it, while still not preventing the overbook. I would put the invariant back in the database (M9), keep the confirmation synchronous, and use Kafka — if at all — only for the *derived* event stream that analytics or QC consume, downstream of the committed row.',
        uk: 'Бронювання — це рядок, який не має конфліктувати — один слот, один покупець — і лог цього не гарантує; він лише зафіксує, що подвійне бронювання вже сталося. Коректність — у `UNIQUE` constraint (чи транзакції) в Postgres, вирішена атомарно на commit. Гнати підтвердження через Kafka — додати рухому частину, at-least-once дублі й eventual consistency до інваріанта, якому нічого з цього не треба, і при цьому все одно не завадити овербуку. Я повернув би інваріант у базу (M9), лишив підтвердження синхронним, а Kafka — якщо взагалі — використав би лише для *похідного* потоку подій, який споживають аналітика чи QC, нижче за закомічений рядок.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'When is “just use Postgres” the wrong answer?',
        uk: 'Коли «просто візьми Postgres» — хибна відповідь?',
      },
      a: {
        en: 'When a measured limit forces the graduation. Postgres-as-queue degrades under high churn (dead tuples and autovacuum pressure from millions of short-lived rows), under sustained thousands of writes per second on one primary, when you need fan-out to many independent readers, or when a replay window is required — a table does none of those cleanly. At that point I move work to BullMQ or RabbitMQ and streams to Kafka. The skill is naming the threshold and pointing at the metric that crossed it, not dogma in either direction: PG+Redis by default, a broker or a log when the evidence demands it.',
        uk: 'Коли виміряна межа змушує перерости. Postgres-як-черга деградує під високою плинністю (мертві кортежі й тиск autovacuum від мільйонів короткоживучих рядків), під сталими тисячами записів/с на одному primary, коли потрібен fan-out до багатьох незалежних читачів, або коли потрібне вікно replay — таблиця нічого з цього не робить чисто. Тоді я переношу роботу в BullMQ чи RabbitMQ, а стріми — в Kafka. Майстерність — назвати поріг і показати на метрику, що його перетнула, а не догма в будь-який бік: PG+Redis за замовчуванням, брокер чи лог — коли докази вимагають.',
      },
      level: 'senior',
    },
  ],
  seeAlso: ['m5-broadcast-failures', 'm6-event-log', 'm9-booking-concurrency', 'm11-history-derived', 'm14-playground'],
  sources: [
    { title: 'BullMQ — prioritized jobs', url: 'https://docs.bullmq.io/guide/jobs/prioritized' },
    { title: 'BullMQ — delayed jobs', url: 'https://docs.bullmq.io/guide/jobs/delayed' },
    { title: 'BullMQ — rate limiting', url: 'https://docs.bullmq.io/guide/rate-limiting' },
    { title: 'RabbitMQ — priority queues', url: 'https://www.rabbitmq.com/docs/priority' },
    { title: 'RabbitMQ — delayed message exchange plugin', url: 'https://github.com/rabbitmq/rabbitmq-delayed-message-exchange' },
    { title: 'Apache Kafka — introduction (log, consumer groups, retention)', url: 'https://kafka.apache.org/intro' },
    { title: 'Kafka KIP-349: Priorities for Source Topics (priorities are NOT native)', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-349%3A+Priorities+for+Source+Topics' },
    { title: 'Kafka KIP-932: Queues for Kafka (share groups — per-message ack/redelivery, GA in 4.x)', url: 'https://cwiki.apache.org/confluence/display/KAFKA/KIP-932%3A+Queues+for+Kafka' },
    { title: 'Apache Kafka 4.2.0 release announcement (2026)', url: 'https://kafka.apache.org/blog/2026/02/17/apache-kafka-4.2.0-release-announcement/' },
    { title: 'PostgreSQL — SELECT … FOR UPDATE SKIP LOCKED', url: 'https://www.postgresql.org/docs/current/sql-select.html' },
    { title: 'PostgreSQL — LISTEN / NOTIFY', url: 'https://www.postgresql.org/docs/current/sql-notify.html' },
  ],
};
