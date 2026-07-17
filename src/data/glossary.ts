import type { GlossaryEntry } from './types';

/*
 * Bilingual glossary (terms stay English; the gloss is translated). Seeded with every term the
 * task brief calls out (idempotency, determinism, retry, durability, latency, retention,
 * compliance, fallback chain, delay, priority, pause, rate limit + abbreviations) plus the
 * vocabulary Section II introduces. Expanded as later sections are authored.
 */
export const glossary: GlossaryEntry[] = [
  {
    term: 'Idempotency',
    def: {
      en: 'The property that applying an operation twice has the same effect as once. In messaging: a redelivered job or webhook must not double its effect — achieved via claims, unique keys or upserts.',
      uk: 'Властивість, за якої повторне застосування операції дає той самий ефект, що й одне. У месенджингу: редоставлений job чи webhook не повинен подвоїти ефект — досягається через claims, унікальні ключі або upserts.',
    },
    seeAlso: ['At-least-once', 'At-most-once', 'Retry'],
  },
  {
    term: 'Determinism',
    def: {
      en: 'Same inputs → same outputs, every run. In campaigns: a frozen recipient snapshot makes progress, resume and reports reproducible; a live segment query does not.',
      uk: 'Однакові входи → однакові виходи, щоразу. У кампаніях: заморожений snapshot одержувачів робить прогрес, відновлення і звіти відтворюваними; живий запит сегмента — ні.',
    },
    seeAlso: ['Snapshot'],
  },
  {
    term: 'Retry',
    def: {
      en: 'Re-executing a failed operation, usually with backoff and a bounded attempt count. Safe only when the operation is idempotent or the duplicate is acceptable.',
      uk: 'Повторне виконання невдалої операції, зазвичай із backoff і обмеженою кількістю спроб. Безпечний лише коли операція ідемпотентна або дубль прийнятний.',
    },
    seeAlso: ['Backoff', 'Idempotency', 'DLQ'],
  },
  {
    term: 'Backoff',
    def: {
      en: 'Growing the delay between retries (often exponentially, with jitter) so a struggling dependency gets air instead of a stampede.',
      uk: 'Зростання затримки між ретраями (часто експоненційне, з jitter), щоб залежність у скруті отримала повітря, а не тисняву.',
    },
    seeAlso: ['Retry', 'Rate limit'],
  },
  {
    term: 'Durability',
    def: {
      en: 'The guarantee that acknowledged data survives crashes and restarts. PG gives it via WAL/fsync; Redis only as configured (AOF/RDB) — which is why the queue layer is designed rebuildable.',
      uk: 'Гарантія, що підтверджені дані переживають падіння і рестарти. PG дає її через WAL/fsync; Redis — лише як налаштовано (AOF/RDB), тому шар черги проєктується відновлюваним.',
    },
    seeAlso: ['Source of truth', 'WAL'],
  },
  {
    term: 'Latency',
    def: {
      en: 'Time from request to response (or event to effect). Stated as percentiles: p50 is typical, p99 is what angry users experience.',
      uk: 'Час від запиту до відповіді (або від події до ефекту). Виражається перцентилями: p50 — типовий, p99 — те, що відчувають розлючені користувачі.',
    },
    seeAlso: ['Throughput', 'SLA'],
  },
  {
    term: 'Throughput',
    def: {
      en: 'Operations per unit time the system sustains (msg/s here). Distinct from latency: a paced dispatcher deliberately trades peak throughput for stable latency and honored budgets.',
      uk: 'Кількість операцій за одиницю часу, яку система витримує (тут msg/s). Відмінна від latency: dispatcher із темпом свідомо міняє піковий throughput на стабільну latency і дотримані бюджети.',
    },
    seeAlso: ['Latency', 'Rate limit'],
  },
  {
    term: 'Retention',
    def: {
      en: 'How long data is kept before deletion or archival. Design it as a mechanism (partition drop, log retention window), not as a future cleanup script.',
      uk: 'Скільки дані живуть до видалення чи архівації. Проєктуйте як механізм (drop партиції, вікно retention логу), а не як «колись напишемо cleanup-скрипт».',
    },
    seeAlso: ['Partitioning (PG)'],
  },
  {
    term: 'Compliance',
    def: {
      en: 'Meeting external rules (GDPR, sector policies): audit archives, mandatory retention, deletion on request. In Task 2 it forbids event loss; in Task 4 it drives GDPR-delete across every layer.',
      uk: 'Відповідність зовнішнім правилам (GDPR, галузеві політики): аудиторські архіви, обовʼязковий retention, видалення на запит. У задачі 2 це забороняє втрату подій; у задачі 4 — жене GDPR-delete крізь усі шари.',
    },
    seeAlso: ['GDPR', 'PII', 'Retention'],
  },
  {
    term: 'Fallback chain',
    def: {
      en: 'An ordered list of channels tried per recipient (TG → Viber → SMS). Advances on channel absence or permanent errors only — never on transient errors, or you mint duplicates.',
      uk: 'Упорядкований список каналів на одержувача (TG → Viber → SMS). Рухається лише за відсутності каналу або на permanent-помилках — ніколи на transient, інакше карбуєте дублі.',
    },
    seeAlso: ['Permanent vs transient error'],
  },
  {
    term: 'Delay (delayed job)',
    def: {
      en: 'A job scheduled to become runnable at a future time. Native in BullMQ; on RabbitMQ requires the TTL+DLX pattern (the delay plugin is archived); absent in Kafka.',
      uk: 'Job, запланований стати виконуваним у майбутньому. Нативно в BullMQ; на RabbitMQ — через патерн TTL+DLX (delay-плагін заархівовано); відсутній у Kafka.',
    },
    seeAlso: ['DLX', 'TTL'],
  },
  {
    term: 'Priority',
    def: {
      en: 'Serving some work before other work. Expressible inside one queue (BullMQ 1…2^21, RabbitMQ per-queue levels) or — often cleaner — as separate queues per traffic class.',
      uk: 'Обслуговування однієї роботи раніше за іншу. Виражається всередині черги (BullMQ 1…2^21, рівні RabbitMQ) або — часто чистіше — окремими чергами на клас трафіку.',
    },
    seeAlso: ['Traffic class'],
  },
  {
    term: 'Pause / resume',
    def: {
      en: 'Stopping new work pickup while letting in-flight work finish. Queue-level in BullMQ; at campaign level implemented as state the pacer re-reads between batches.',
      uk: 'Зупинка взяття нової роботи з дозволом in-flight роботі завершитись. На рівні черги — у BullMQ; на рівні кампанії — стан, який pacer перечитує між батчами.',
    },
  },
  {
    term: 'Rate limit',
    def: {
      en: 'A cap on operations per time window, enforced by you (token bucket, queue limiter) or on you (provider 429). Design rule: treat provider limits as budgets spent server-side.',
      uk: 'Стеля операцій за вікно часу — або ваша (token bucket, limiter черги), або над вами (429 провайдера). Правило дизайну: ліміти провайдера — бюджети, що витрачаються на боці сервера.',
    },
    seeAlso: ['Token bucket', 'Throttling (429)'],
  },
  {
    term: 'Token bucket',
    def: {
      en: 'A rate-limiting algorithm: tokens refill at rate R up to capacity C; each send spends one. Allows short bursts to C while bounding the sustained rate to R.',
      uk: 'Алгоритм rate limiting: токени поповнюються зі швидкістю R до ємності C; кожна відправка витрачає один. Дозволяє короткі сплески до C, обмежуючи сталий темп до R.',
    },
    seeAlso: ['Rate limit'],
  },
  {
    term: 'Throttling (429)',
    def: {
      en: 'The provider telling you to slow down (HTTP 429, often with retry-after). It is flow control, not failure: honor the wait, never hop the fallback chain on it.',
      uk: 'Провайдер каже сповільнитись (HTTP 429, часто з retry-after). Це керування потоком, а не відмова: почекайте скільки сказано і ніколи не стрибайте fallback-ланцюгом через 429.',
    },
    seeAlso: ['Rate limit', 'Fallback chain'],
  },
  {
    term: 'Permanent vs transient error',
    def: {
      en: 'Permanent: retrying cannot help (bot blocked, invalid number) — fail fast, hop the chain. Transient: might succeed later (429, timeout, 5xx) — retry in place with backoff.',
      uk: 'Permanent: ретрай не допоможе (bot blocked, недійсний номер) — швидкий fail і стрибок ланцюгом. Transient: може вдатись пізніше (429, timeout, 5xx) — ретрай на місці з backoff.',
    },
    seeAlso: ['Fallback chain', 'Retry'],
  },
  {
    term: 'SLA',
    def: {
      en: 'Service Level Agreement — a promised bound ("OTP ≤ 5 s", "500k ≤ 2 h"). Every SLA in a task should map to a visible mechanism in the design.',
      uk: 'Service Level Agreement — обіцяна межа («OTP ≤ 5 с», «500 тис. ≤ 2 год»). Кожен SLA у задачі має відображатись у видимий механізм дизайну.',
    },
    seeAlso: ['Latency'],
  },
  {
    term: 'OTP',
    def: {
      en: 'One-Time Password — a transactional message with a hard latency SLA and at-least-once delivery: a lost OTP blocks a user; a duplicated one is merely odd.',
      uk: 'One-Time Password — транзакційне повідомлення з жорстким SLA на latency і доставкою at-least-once: втрачений OTP блокує користувача; задубльований — лише дивний.',
    },
    seeAlso: ['At-least-once', 'Traffic class'],
  },
  {
    term: 'Fan-out',
    def: {
      en: 'Turning one input into many outputs — one campaign into 500k sends, one event into four consumers. The design question is always: where does the multiplication happen, and what paces it?',
      uk: 'Перетворення одного входу на багато виходів — одна кампанія на 500 тис. відправок, одна подія на чотирьох споживачів. Питання дизайну незмінне: де відбувається множення і що задає йому темп?',
    },
    seeAlso: ['Pacer'],
  },
  {
    term: 'Pacer',
    def: {
      en: 'This guide’s name for the loop that feeds a big job into queues in small, cancellable, checkpointed batches — the component that makes 500k controllable.',
      uk: 'Назва (в цьому гайді) циклу, що згодовує велику роботу в черги маленькими, скасовуваними, checkpoint-нутими батчами — компонент, що робить 500 тис. керованими.',
    },
    seeAlso: ['Fan-out', 'Checkpoint'],
  },
  {
    term: 'Checkpoint',
    def: {
      en: 'A persisted position in a long process (the campaign cursor, a Kafka offset) from which work resumes after a crash — resume, not restart.',
      uk: 'Збережена позиція в довгому процесі (курсор кампанії, offset у Kafka), з якої робота продовжується після падіння — продовження, а не рестарт.',
    },
    seeAlso: ['Offset', 'Pacer'],
  },
  {
    term: 'Snapshot',
    def: {
      en: 'A frozen copy of a moving set taken at a defined moment — here, the campaign audience materialized at launch as the stable denominator for sending, progress and reports.',
      uk: 'Заморожена копія рухомої множини, знята у визначений момент, — тут аудиторія кампанії, матеріалізована на запуску як стабільний знаменник відправки, прогресу і звітів.',
    },
    seeAlso: ['Determinism'],
  },
  {
    term: 'At-most-once',
    def: {
      en: 'Delivery semantics that may lose but never duplicates (claim state before sending). The right contract for marketing, where a duplicate costs more than a loss.',
      uk: 'Семантика доставки, що може втратити, але ніколи не дублює (claim стану до відправки). Правильний контракт для маркетингу, де дубль коштує дорожче за втрату.',
    },
    seeAlso: ['At-least-once', 'Idempotency'],
  },
  {
    term: 'At-least-once',
    def: {
      en: 'Delivery semantics that never loses but may duplicate (send, then mark, retry on doubt). The default of every queue/log; consumers must be idempotent.',
      uk: 'Семантика доставки, що ніколи не втрачає, але може дублювати (send, потім mark, ретрай за сумніву). Default кожної черги/логу; споживачі мусять бути ідемпотентними.',
    },
    seeAlso: ['At-most-once', 'Exactly-once'],
  },
  {
    term: 'Exactly-once',
    def: {
      en: 'The marketing name for "at-least-once transport + idempotent effects". No broker delivers exactly-once side effects to an external API; you build it with claims/keys.',
      uk: 'Маркетингова назва для «at-least-once транспорт + ідемпотентні ефекти». Жоден брокер не доставляє exactly-once побічні ефекти до зовнішнього API; це будується claims/ключами.',
    },
    seeAlso: ['Idempotency', 'At-least-once'],
  },
  {
    term: 'DLQ',
    def: {
      en: 'Dead-Letter Queue — where messages/jobs go after exhausting retries, so poison work stops blocking the line and becomes inspectable. In RabbitMQ implemented via DLX.',
      uk: 'Dead-Letter Queue — куди потрапляють повідомлення/jobs після вичерпання ретраїв, щоб отруйна робота перестала блокувати лінію і стала оглядною. У RabbitMQ реалізується через DLX.',
    },
    seeAlso: ['DLX', 'Poison message'],
  },
  {
    term: 'DLX',
    def: {
      en: 'Dead-Letter Exchange — RabbitMQ’s mechanism that re-routes rejected/expired messages to another exchange; also half of the TTL+DLX delayed-delivery pattern.',
      uk: 'Dead-Letter Exchange — механізм RabbitMQ, що перенаправляє відхилені/протухлі повідомлення в інший exchange; також половина патерну відкладеної доставки TTL+DLX.',
    },
    seeAlso: ['DLQ', 'TTL'],
  },
  {
    term: 'Poison message',
    def: {
      en: 'A message/job that fails every processing attempt (bad payload, bug). Bounded retries + DLQ contain it; unbounded retries turn it into a queue-wide outage.',
      uk: 'Повідомлення/job, що фейлить кожну спробу обробки (битий payload, баг). Обмежені ретраї + DLQ його ізолюють; необмежені ретраї перетворюють на відмову всієї черги.',
    },
    seeAlso: ['DLQ', 'Retry'],
  },
  {
    term: 'Backpressure',
    def: {
      en: 'Resistance a system pushes back on producers when consumers lag (bounded queues, watermarks, pausing the pacer) — the alternative is unbounded memory and collapse.',
      uk: 'Опір, який система тисне назад на producers, коли consumers відстають (обмежені черги, watermarks, пауза pacer’а), — альтернатива це необмежена памʼять і колапс.',
    },
    seeAlso: ['Pacer'],
  },
  {
    term: 'Traffic class',
    def: {
      en: 'A group of messages sharing SLA and reliability semantics (transactional vs marketing). Classes share budgets but never queues, retries or pause switches.',
      uk: 'Група повідомлень зі спільними SLA і семантикою надійності (транзакційні проти маркетингових). Класи ділять бюджети, але ніколи — черги, ретраї чи перемикачі паузи.',
    },
    seeAlso: ['Priority', 'OTP'],
  },
  {
    term: 'Multi-tenancy',
    def: {
      en: 'One platform serving many isolated customers (~200 here). Every design must answer: which resources are per-tenant (bots) and which are shared with fairness (the SMS pipe).',
      uk: 'Одна платформа для багатьох ізольованих клієнтів (~200 тут). Кожен дизайн має відповісти: які ресурси per-tenant (боти), а які спільні з чесністю (SMS-труба).',
    },
    seeAlso: ['Noisy neighbor'],
  },
  {
    term: 'Noisy neighbor',
    def: {
      en: 'A tenant whose load degrades others on a shared resource. Cured by isolation (per-tenant budgets) or arbitration (weighted round-robin on the shared SMS rate).',
      uk: 'Tenant, чиє навантаження деградує інших на спільному ресурсі. Лікується ізоляцією (per-tenant бюджети) або арбітражем (зважений round-robin на спільному темпі SMS).',
    },
    seeAlso: ['Multi-tenancy', 'Rate limit'],
  },
  {
    term: 'Source of truth',
    def: {
      en: 'The single store whose contents win every disagreement (PG here). Queues, caches, counters and search indexes are projections — rebuildable from it, never authoritative.',
      uk: 'Єдине сховище, чий вміст виграє будь-яку суперечку (тут PG). Черги, кеші, лічильники і пошукові індекси — проєкції: відбудовувані з нього, ніколи не авторитетні.',
    },
    seeAlso: ['Durability', 'Derived store'],
  },
  {
    term: 'Derived store',
    def: {
      en: 'A specialized projection of the source of truth (search index, aggregates, ML feed). Loss = rebuild, not restore — which licenses cheaper durability and aggressive schemas.',
      uk: 'Спеціалізована проєкція source of truth (пошуковий index, агрегати, ML-фід). Втрата = rebuild, а не restore — що дозволяє дешевшу durability і агресивні схеми.',
    },
    seeAlso: ['Source of truth'],
  },
  {
    term: 'Outbox pattern',
    def: {
      en: 'Writing "what must be published" into a table in the SAME transaction as the state change, with a relay publishing it later — closes the dual-write gap between DB and broker.',
      uk: 'Запис «що треба опублікувати» в таблицю в ТІЙ САМІЙ транзакції, що й зміна стану, з relay, який публікує пізніше, — закриває розрив dual-write між БД і брокером.',
    },
    seeAlso: ['CDC', 'Source of truth'],
  },
  {
    term: 'CDC',
    def: {
      en: 'Change Data Capture — streaming a database’s change log (e.g. PG logical replication → Debezium) to downstream consumers; the heavier sibling of the outbox pattern.',
      uk: 'Change Data Capture — стрімінг журналу змін БД (напр., logical replication PG → Debezium) до споживачів нижче за течією; важчий родич патерну outbox.',
    },
    seeAlso: ['Outbox pattern'],
  },
  {
    term: 'Partitioning (PG)',
    def: {
      en: 'Splitting one logical table into physical chunks (here: attempts by month). Retention becomes DROP PARTITION; the planner prunes untouched months from queries.',
      uk: 'Поділ однієї логічної таблиці на фізичні шматки (тут: attempts по місяцях). Retention стає DROP PARTITION; planner відсікає незачеплені місяці з запитів.',
    },
    seeAlso: ['Retention'],
  },
  {
    term: 'Partition (Kafka)',
    def: {
      en: 'The unit of ordering and parallelism in a topic: strict order inside a partition, none across. Choosing the partition key (dialog_id in Task 2) IS choosing your ordering guarantee.',
      uk: 'Одиниця порядку і паралелізму в топіку: строгий порядок усередині партиції, жодного між ними. Вибір ключа партиції (dialog_id у задачі 2) І Є вибором вашої гарантії порядку.',
    },
    seeAlso: ['Offset', 'Consumer group'],
  },
  {
    term: 'Offset',
    def: {
      en: 'A consumer group’s bookmark in a partition. Committed by the reader, not the broker — which is why replay is just seeking the bookmark backwards.',
      uk: 'Закладка consumer group у партиції. Комітиться читачем, а не брокером — саме тому replay це просто перемотка закладки назад.',
    },
    seeAlso: ['Consumer group', 'Replay', 'Checkpoint'],
  },
  {
    term: 'Consumer group',
    def: {
      en: 'A named set of consumers sharing one bookmark over a topic; partitions are divided among members. Independent groups read the same log independently — the mechanism behind Task 2’s four consumers.',
      uk: 'Іменований набір consumers зі спільною закладкою по топіку; партиції діляться між учасниками. Незалежні групи читають той самий лог незалежно — механізм чотирьох споживачів задачі 2.',
    },
    seeAlso: ['Offset', 'Partition (Kafka)'],
  },
  {
    term: 'Replay',
    def: {
      en: 'Re-reading already-consumed history (offset rewind, a fresh consumer group) to recompute derived results — Task 2’s hard requirement for re-scoring 30 days without stopping live.',
      uk: 'Повторне читання вже спожитої історії (перемотка offset, свіжа consumer group) для перерахунку похідних результатів — тверда вимога задачі 2: перескорити 30 днів без зупинки live.',
    },
    seeAlso: ['Offset', 'Event log'],
  },
  {
    term: 'Event log',
    def: {
      en: 'An append-only, ordered, retained record of facts ("message.received") that consumers read at their own pace. Kafka’s model — memory, where a queue is delivery.',
      uk: 'Append-only, упорядкований, збережуваний запис фактів («message.received»), який consumers читають у власному темпі. Модель Kafka — памʼять, тоді як черга — доставка.',
    },
    seeAlso: ['Replay', 'Partition (Kafka)'],
  },
  {
    term: 'TTL',
    def: {
      en: 'Time To Live — an expiry attached to data or messages: a 5-minute booking hold in Redis, per-queue message expiry in RabbitMQ, cache entry lifetimes.',
      uk: 'Time To Live — термін життя даних чи повідомлень: 5-хвилинний hold броні в Redis, expiry повідомлень у черзі RabbitMQ, життя записів кешу.',
    },
    seeAlso: ['Hold', 'DLX'],
  },
  {
    term: 'Hold',
    def: {
      en: 'A short-lived exclusive reservation (slot held 5 min while the buyer confirms) that auto-expires if not converted. Best modelled as a bookings row with expires_at reusing the slot’s unique constraint — not a DB lock held open.',
      uk: 'Короткочасна ексклюзивна резервація (слот тримається 5 хв, поки покупець підтверджує), що само-спливає без підтвердження. Найкраще моделюється як рядок bookings з expires_at, що перевикористовує unique constraint слота, — а не відкрито висячий DB-lock.',
    },
    seeAlso: ['TTL', 'Sweeper', 'Unique constraint'],
  },
  {
    term: 'WAL',
    def: {
      en: 'Write-Ahead Log — PG appends every change here and fsyncs before acknowledging commit; the physical basis of durability and replication.',
      uk: 'Write-Ahead Log — PG дописує сюди кожну зміну і робить fsync до підтвердження commit; фізична основа durability і реплікації.',
    },
    seeAlso: ['Durability'],
  },
  {
    term: 'GDPR',
    def: {
      en: 'EU data-protection regulation. For design: personal data must be erasable on request within a deadline (≤ 30 days in Task 4) from every store it reached, including archives and exports.',
      uk: 'Регламент ЄС про захист даних. Для дизайну: персональні дані мають бути стирані на запит у межах дедлайну (≤ 30 днів у задачі 4) з кожного сховища, куди дійшли, включно з архівами й експортами.',
    },
    seeAlso: ['PII', 'Compliance'],
  },
  {
    term: 'PII',
    def: {
      en: 'Personally Identifiable Information (names, phones, message texts). Track where it flows: every copy — index, export, archive — is a place GDPR-delete must visit.',
      uk: 'Personally Identifiable Information (імена, телефони, тексти повідомлень). Відстежуйте, куди вона тече: кожна копія — index, експорт, архів — це місце, куди мусить дійти GDPR-delete.',
    },
    seeAlso: ['GDPR'],
  },
  {
    term: 'SSE / WebSocket',
    def: {
      en: 'Server push channels for the live dashboard (campaign progress, booking board). SSE is one-way and HTTP-simple; WebSocket is duplex — progress bars rarely need more than SSE.',
      uk: 'Канали server push для живого дашборда (прогрес кампанії, дошка бронювань). SSE — односторонній і простий поверх HTTP; WebSocket — дуплексний. Progress bar рідко потребує більшого за SSE.',
    },
  },
  {
    term: 'Webhook',
    def: {
      en: 'A provider calling YOUR endpoint on events (delivery status, inbound message). Assume redelivery, disorder and duplicates: verify signatures, respond fast, apply idempotently.',
      uk: 'Провайдер викликає ВАШ endpoint на подіях (статус доставки, вхідне повідомлення). Закладайтесь на редоставку, безлад і дублі: перевіряйте підписи, відповідайте швидко, застосовуйте ідемпотентно.',
    },
    seeAlso: ['Idempotency'],
  },
  // CHANGED (s2): playground vocabulary (M14 / stands 01–03).
  {
    term: 'Exchange',
    def: {
      en: 'RabbitMQ’s routing element: producers publish to an exchange, which forwards to queues by bindings. Types: direct (exact key), topic (wildcard patterns), fanout (everyone bound). The producer never names a queue.',
      uk: 'Елемент маршрутизації RabbitMQ: продюсери публікують в exchange, який пересилає в черги за bindings. Типи: direct (точний ключ), topic (wildcard-шаблони), fanout (усім підключеним). Продюсер ніколи не називає чергу.',
    },
    seeAlso: ['Binding'],
  },
  {
    term: 'Binding',
    def: {
      en: 'The exchange→queue routing rule (with a key or pattern: `order.*`, `#`). Topology is broker-side configuration you can inspect live in the management UI — routing changes without touching producer code.',
      uk: 'Правило маршрутизації exchange→черга (з ключем або шаблоном: `order.*`, `#`). Топологія — конфігурація на боці broker’а, яку видно наживо в management UI; маршрутизація змінюється без коду продюсера.',
    },
    seeAlso: ['Exchange'],
  },
  {
    term: 'Prefetch',
    def: {
      en: 'How many unacked messages a consumer may hold (AMQP basic.qos). Small = fair dispatch and backpressure; large = hoarding: one greedy consumer grabs a pile while others starve. The fairness/latency dial of broker consumption.',
      uk: 'Скільки unacked повідомлень може тримати consumer (AMQP basic.qos). Мало = чесний розподіл і backpressure; багато = скупчення: один жадібний consumer набирає купу, поки інші голодують. Регулятор чесності/латентності споживання.',
    },
    seeAlso: ['Backpressure'],
  },
  {
    term: 'Quorum queue',
    def: {
      en: 'RabbitMQ’s replicated (Raft-based) queue type — the modern default for durable work. Tracks x-delivery-count with a delivery limit (default 20 since 4.0, dead-letters past it) and, since 4.3, supports 32 strict priority levels.',
      uk: 'Реплікований (на Raft) тип черги RabbitMQ — сучасний дефолт для durable-роботи. Веде x-delivery-count з лімітом доставок (з 4.0 дефолт 20, далі — dead-letter) і з 4.3 підтримує 32 строгі рівні priority.',
    },
    seeAlso: ['DLX', 'Priority'],
  },
  {
    term: 'Stalled job',
    def: {
      en: 'BullMQ: a job whose worker stopped renewing the lock (crash or blocked event loop). The stalled checker returns it to waiting for re-processing — at-least-once in action; past maxStalledCount it is failed.',
      uk: 'BullMQ: job, чий worker перестав оновлювати lock (падіння або заблокований event loop). Stalled-checker повертає його у waiting на повторну обробку — at-least-once у дії; після maxStalledCount — failed.',
    },
    seeAlso: ['At-least-once', 'Idempotency'],
  },
  {
    term: 'Consumer lag',
    def: {
      en: 'High-water offset minus committed offset, per partition. Not an alarm but a health metric: for offline consumers (QC, archiver) steady-and-shrinking lag is normal operation — the log absorbing bursts.',
      uk: 'High-water offset мінус закомічений offset, по partition. Не тривога, а метрика здоров’я: для офлайн-споживачів (QC, архіватор) стабільний і танучий lag — нормальна робота; лог поглинає сплески.',
    },
    seeAlso: ['Offset', 'Consumer group'],
  },
  {
    term: 'KRaft',
    def: {
      en: 'Kafka’s built-in Raft-based metadata quorum, replacing ZooKeeper (removed in Kafka 4.0). One process can act as broker+controller — which is what lets the playground run a "cluster" in a single container.',
      uk: 'Вбудований у Kafka метадата-кворум на Raft, що замінив ZooKeeper (прибраний у Kafka 4.0). Один процес може бути broker+controller — саме це дозволяє playground’у тримати «кластер» в одному контейнері.',
    },
    seeAlso: ['Partition (Kafka)'],
  },
  {
    term: 'ACID',
    def: {
      en: 'Atomicity, Consistency, Isolation, Durability — the guarantees a SQL transaction provides. Task 3 leans on all four: the booking decision is one atomic write, kept consistent by a constraint, isolated from concurrent racers, and durable once committed.',
      uk: 'Atomicity, Consistency, Isolation, Durability — гарантії, які дає SQL-транзакція. Задача 3 спирається на всі чотири: рішення про бронь — один атомарний запис, консистентний завдяки constraint, ізольований від паралельних гонщиків і durable після commit.',
    },
    seeAlso: ['Isolation level', 'Durability', 'WAL'],
  },
  {
    term: 'Optimistic concurrency',
    def: {
      en: 'Assume no conflict, act, and let the write fail if you were wrong. For booking: skip the SELECT, INSERT … ON CONFLICT, and the loser gets an instant "taken" — no locks, no blocking. The recommended strategy when the invariant is a single row.',
      uk: 'Припусти, що конфлікту немає, дій, і хай запис впаде, якщо ти помилився. Для бронювання: пропусти SELECT, зроби INSERT … ON CONFLICT, і той, хто програв, миттєво отримує «зайнято» — без локів, без блокувань. Рекомендована стратегія, коли інваріант — один рядок.',
    },
    seeAlso: ['Pessimistic locking', 'Unique constraint', 'Idempotency'],
  },
  {
    term: 'Pessimistic locking',
    def: {
      en: 'Assume conflict and take a lock before acting, so racers serialize. SELECT … FOR UPDATE (a row lock) or pg_advisory_xact_lock (a key lock). Correct, but buyers queue — and holding the lock across a slow step blocks everyone.',
      uk: 'Припусти конфлікт і візьми лок до дії, тож гонщики серіалізуються. SELECT … FOR UPDATE (row lock) чи pg_advisory_xact_lock (key lock). Коректно, але покупці стають у чергу — а тримання локу через повільний крок блокує всіх.',
    },
    seeAlso: ['Optimistic concurrency', 'Row lock', 'Advisory lock'],
  },
  {
    term: 'Unique constraint',
    def: {
      en: 'A database rule that forbids duplicate values in a column set — the one place that can say "no" atomically under contention. A PARTIAL unique index (… WHERE status IN (held,confirmed)) scopes "one per slot" to occupying bookings so cancelled ones free the slot.',
      uk: 'Правило бази, що забороняє дублікати в наборі стовпців — єдине місце, здатне атомарно сказати «ні» під конкуренцією. ЧАСТКОВИЙ unique index (… WHERE status IN (held,confirmed)) обмежує «один на слот» займаючими бронями, тож скасовані звільняють слот.',
    },
    seeAlso: ['Optimistic concurrency', 'Exclusion constraint', 'Write skew'],
  },
  {
    term: 'Advisory lock',
    def: {
      en: 'A PostgreSQL lock on an arbitrary application-chosen key rather than a row. pg_advisory_xact_lock(key) is transaction-scoped (auto-released at commit) and needs no existing row — useful to serialize a critical section before the row it protects exists.',
      uk: 'Лок PostgreSQL за довільним ключем застосунку, а не за рядком. pg_advisory_xact_lock(key) діє в межах транзакції (авто-звільнення на commit) і не потребує наявного рядка — корисний, щоб серіалізувати критичну секцію ще до існування рядка, який вона захищає.',
    },
    seeAlso: ['Pessimistic locking', 'Row lock'],
  },
  {
    term: 'Row lock',
    def: {
      en: 'A lock on specific rows taken by SELECT … FOR UPDATE, released at transaction end. NOWAIT turns contention into an immediate error; SKIP LOCKED skips already-locked rows (queue-style dequeues). Needs the row to already exist.',
      uk: 'Лок на конкретні рядки, взятий SELECT … FOR UPDATE, звільняється в кінці транзакції. NOWAIT перетворює конкуренцію на негайну помилку; SKIP LOCKED пропускає вже залочені рядки (dequeue у стилі черги). Потребує, щоб рядок уже існував.',
    },
    seeAlso: ['Pessimistic locking', 'SKIP LOCKED', 'Advisory lock'],
  },
  {
    term: 'SKIP LOCKED',
    def: {
      en: 'A FOR UPDATE modifier that skips rows already locked by other transactions instead of waiting. The basis of “grab the next free item” queue patterns in SQL; not used for slot booking, where you want the constraint, not a scan.',
      uk: 'Модифікатор FOR UPDATE, що пропускає рядки, уже залочені іншими транзакціями, замість чекати. Основа патернів черги «хапни наступний вільний елемент» у SQL; не для бронювання слотів, де потрібен constraint, а не скан.',
    },
    seeAlso: ['Row lock'],
  },
  {
    term: 'TOCTOU',
    def: {
      en: 'Time-of-check-to-time-of-use — a race where a value is validated, then used, and something changes in between. Check-then-insert booking is the classic case: every racer’s SELECT sees "free", then every INSERT lands, overbooking the slot.',
      uk: 'Time-of-check-to-time-of-use — гонка, де значення перевіряють, потім використовують, а між тим щось змінюється. Check-then-insert у бронюванні — класичний випадок: SELECT кожного гонщика бачить «вільно», тоді кожен INSERT лягає, перебронюючи слот.',
    },
    seeAlso: ['Write skew', 'Optimistic concurrency'],
  },
  {
    term: 'Write skew',
    def: {
      en: 'An anomaly where two transactions each read a condition, then both write in a way that violates it together — invisible to REPEATABLE READ because they touch different rows. Only SERIALIZABLE (or a constraint) prevents it.',
      uk: 'Аномалія, де дві транзакції читають умову, а тоді обидві пишуть так, що разом її порушують — невидима для REPEATABLE READ, бо торкаються різних рядків. Лише SERIALIZABLE (або constraint) її запобігає.',
    },
    seeAlso: ['Isolation level', 'Unique constraint', 'TOCTOU'],
  },
  {
    term: 'Isolation level',
    def: {
      en: 'How much concurrent transactions may see of each other. PostgreSQL defaults to READ COMMITTED; REPEATABLE READ adds a stable snapshot; SERIALIZABLE (via SSI predicate locks) forbids all anomalies but can abort with a serialization error you must retry.',
      uk: 'Наскільки паралельні транзакції можуть бачити одна одну. PostgreSQL за замовчуванням READ COMMITTED; REPEATABLE READ додає стабільний snapshot; SERIALIZABLE (через SSI predicate locks) забороняє всі аномалії, та може відкотитися з serialization error, який треба ретраїти.',
    },
    seeAlso: ['Write skew', 'ACID'],
  },
  {
    term: 'Sweeper',
    def: {
      en: 'A small periodic job that enforces time-based state a constraint can’t: it expires past-due holds (UPDATE … WHERE expires_at < now()) and marks no-shows. Needed because an index predicate can’t reference now(); a stored TTL is inert until something acts on it.',
      uk: 'Маленький періодичний job, що застосовує стан за часом, який constraint не може: протерміновує прострочені hold’и (UPDATE … WHERE expires_at < now()) і позначає no-show. Потрібен, бо предикат index’а не може посилатися на now(); збережений TTL інертний, доки щось не подіє на нього.',
    },
    seeAlso: ['Hold', 'TTL'],
  },
  {
    term: 'Exclusion constraint',
    def: {
      en: 'A generalised uniqueness rule (EXCLUDE USING gist … WITH &&, via the btree_gist extension) that forbids rows whose ranges OVERLAP — the tool for "no two bookings on the same resource at overlapping times" when slots are variable-length rather than fixed 15-minute rows.',
      uk: 'Узагальнене правило унікальності (EXCLUDE USING gist … WITH &&, через розширення btree_gist), що забороняє рядки, чиї діапазони ПЕРЕКРИВАЮТЬСЯ — інструмент для «жодних двох броней на той самий ресурс у перекривні часи», коли слоти змінної довжини, а не фіксовані 15-хвилинні рядки.',
    },
    seeAlso: ['Unique constraint'],
  },
  // CHANGED (s5): Section V vocabulary (M11–M12 — search, sync, tiering, exports, GDPR).
  {
    term: 'Full-text search',
    def: {
      en: 'Searching document CONTENT by words and relevance, not by exact column match. In Postgres: to_tsvector/tsquery over a GIN index; in OpenSearch: an inverted index with BM25 ranking and per-language analyzers.',
      uk: 'Пошук по ВМІСТУ документів за словами й релевантністю, а не за точним збігом колонки. У Postgres: to_tsvector/tsquery над GIN-index’ом; у OpenSearch: inverted index із BM25-ранжуванням і analyzer’ами на мову.',
    },
    seeAlso: ['Inverted index', 'BM25 relevance'],
  },
  {
    term: 'Inverted index',
    def: {
      en: 'The core search data structure: a map from each term to the list of documents that contain it, so "which docs contain X" is a lookup instead of a full scan. The reason a search engine ranks billions of rows fast.',
      uk: 'Ключова структура пошуку: відображення кожного терма на список документів, що його містять, тож «які документи містять X» — це lookup, а не повний скан. Причина, чому пошуковий рушій швидко ранжує мільярди рядків.',
    },
    seeAlso: ['Full-text search'],
  },
  {
    term: 'Analyzer / tokenizer',
    def: {
      en: 'The text pipeline that turns raw text into searchable terms — lowercase, split, stem, drop stop-words — and is language-specific. Postgres ships no Ukrainian config; OpenSearch ships per-language analyzers, so ua and en are analyzed on separate sub-fields.',
      uk: 'Текстовий конвеєр, що перетворює сирий текст на пошукові терми — lowercase, split, stem, викидання stop-words — і залежить від мови. Postgres не має української конфігурації; OpenSearch має analyzer’и на мову, тож ua й en аналізуються на окремих sub-fields.',
    },
    seeAlso: ['Full-text search', 'Inverted index'],
  },
  {
    term: 'tsvector / tsquery',
    def: {
      en: 'Postgres full-text types: a document reduced to sorted lexemes (tsvector) matched against a parsed query (tsquery), indexed by GIN. websearch_to_tsquery parses raw user input without ever erroring; ts_rank orders hits (frequency, not BM25).',
      uk: 'Full-text типи Postgres: документ, зведений до відсортованих лексем (tsvector), зіставлений із розібраним запитом (tsquery), індексований GIN. websearch_to_tsquery парсить сирий ввід без помилок; ts_rank впорядковує збіги (частота, не BM25).',
    },
    seeAlso: ['Full-text search', 'Inverted index'],
  },
  {
    term: 'BM25 relevance',
    def: {
      en: 'The standard full-text ranking function (term frequency × inverse document frequency, normalized by document length) that OpenSearch uses by default. Postgres ts_rank is term-frequency only — the relevance gap that helps justify a dedicated search store.',
      uk: 'Стандартна функція ранжування повнотексту (частота терма × обернена документна частота, нормалізована за довжиною документа), яку OpenSearch використовує за замовчуванням. Postgres ts_rank — лише частота: саме цей розрив у relevance допомагає виправдати окреме пошукове сховище.',
    },
    seeAlso: ['Full-text search'],
  },
  {
    term: 'OpenSearch',
    def: {
      en: 'An open-source distributed search engine (an Elasticsearch fork): inverted index, BM25, per-language analyzers, and aggregations for facets. In Task 4 it is the derived, rebuildable search projection over Postgres — never the source of truth.',
      uk: 'Опенсорсний розподілений пошуковий рушій (форк Elasticsearch): inverted index, BM25, analyzer’и на мову й aggregations для facets. У Задачі 4 це похідна, відбудовувана пошукова проєкція над Postgres — ніколи не source of truth.',
    },
    seeAlso: ['Source of truth', 'Derived store'],
  },
  {
    term: 'Faceted search',
    def: {
      en: 'Returning counts per category (by channel, operator, tag, day) alongside the results so users can drill down. In OpenSearch these are aggregations returned in the same query; in Postgres they are a GROUP BY recomputed per query, with no facet engine.',
      uk: 'Повернення лічильників за категоріями (за channel, operator, tag, днем) поруч із результатами, щоб користувач фільтрував углиб. У OpenSearch це aggregations у тому самому запиті; у Postgres — GROUP BY, перерахований на кожен запит, без facet-рушія.',
    },
    seeAlso: ['OpenSearch'],
  },
  {
    term: 'Reindex / alias swap',
    def: {
      en: 'Rebuilding a search index into a fresh version and atomically repointing a read alias at it, so search cuts over with zero downtime. Safe precisely because the index is rebuildable from the source of truth — a bad mapping or corrupt shard becomes a routine reindex, not an incident.',
      uk: 'Відбудова пошукового index’а в нову версію й атомарне перемикання read-alias’а на неї, тож пошук перемикається без downtime. Безпечно саме тому, що index відбудовується з source of truth — поганий mapping чи зіпсований шард стає рутинним reindex’ом, а не інцидентом.',
    },
    seeAlso: ['OpenSearch', 'Source of truth'],
  },
  {
    term: 'Projection lag',
    def: {
      en: 'The delay between a write committing in the source of truth and appearing in a derived store (the search index). Bounded here to ≤30 s and drained by the indexer; expected under a broadcast wave, a problem only if it exceeds the SLA or never drains.',
      uk: 'Затримка між комітом запису в source of truth і його появою в похідному сховищі (пошуковому index’і). Тут обмежена ≤30 с і зливається indexer’ом; очікувана під розсилковою хвилею, проблема лише якщо перевищує SLA або не зливається.',
    },
    seeAlso: ['Derived store', 'Outbox pattern'],
  },
  {
    term: 'Index tiering (hot/warm/cold)',
    def: {
      en: 'Moving time-based indices across storage tiers by age — HOT (fast SSD, most queries) → WARM (cheaper, fewer replicas) → COLD (snapshot in S3) → delete — automated by OpenSearch ISM (min_index_age). Matches "fresh 3 months searched ~20× more" to the storage bill.',
      uk: 'Переміщення індексів за часом крізь storage-тіри за віком — HOT (швидкий SSD, більшість запитів) → WARM (дешевше, менше реплік) → COLD (snapshot у S3) → delete — автоматизоване OpenSearch ISM (min_index_age). Узгоджує «свіжі 3 місяці шукають ~20× частіше» з рахунком за сховище.',
    },
    seeAlso: ['OpenSearch', 'Retention'],
  },
  {
    term: 'Object storage (S3)',
    def: {
      en: 'A flat, HTTP key→blob store (Amazon S3; MinIO locally) for large, mostly-immutable objects: attachments, generated exports, and cold index snapshots. Cheap and durable, but not a database — no queries, no transactions, keys not rows.',
      uk: 'Пласке HTTP-сховище ключ→blob (Amazon S3; MinIO локально) для великих, здебільшого незмінних об’єктів: вкладення, згенеровані експорти й cold-snapshot’и index’а. Дешеве й довговічне, але не база даних — без запитів, без транзакцій, ключі, а не рядки.',
    },
    seeAlso: ['Durability'],
  },
  {
    term: 'search_after / PIT',
    def: {
      en: 'OpenSearch cursor pagination: a Point-in-Time (PIT) snapshot plus a sort-key cursor (search_after) to page deep result sets — like a 500k-row export — without the deep from/size limit (index.max_result_window, default 10k) that re-sorts every shard.',
      uk: 'Курсорна пагінація OpenSearch: Point-in-Time (PIT) snapshot плюс курсор за ключем сортування (search_after), щоб гортати глибокі набори результатів — як експорт на 500 тис. рядків — без ліміту глибокого from/size (index.max_result_window, типово 10k), що пересортовує кожен шард.',
    },
    seeAlso: ['OpenSearch'],
  },
  {
    term: 'Crypto-shredding',
    def: {
      en: 'Erasing data you cannot physically delete in time — an immutable S3 snapshot or archive — by encrypting each subject under a per-subject key and destroying the key, leaving the ciphertext permanently unreadable. A pragmatic GDPR right-to-erasure escape hatch.',
      uk: 'Стирання даних, які не можна фізично видалити вчасно — незмінний S3-snapshot чи архів — шляхом шифрування кожного суб’єкта під per-subject ключем і знищення ключа, лишаючи ciphertext назавжди нечитабельним. Прагматичний вихід для GDPR-права на стирання.',
    },
    seeAlso: ['GDPR', 'PII'],
  },
  // CHANGED (s6): terms surfaced by Section I (M1–M2) and Section VI (M13).
  {
    term: 'Work queue',
    def: {
      en: 'A transport where each message is a unit of work handled once by exactly one of N competing workers, then acknowledged and removed. The counterpart to an event log; BullMQ and RabbitMQ are work queues. Reach for it when the message is “do this, once”.',
      uk: 'Транспорт, де кожне повідомлення — одиниця роботи, яку раз обробляє рівно один з N конкурентних workers, після чого acknowledge і видалення. Протилежність логу подій; BullMQ і RabbitMQ — work queues. Береться, коли повідомлення — «зроби це, раз».',
    },
    seeAlso: ['Competing consumers', 'Event log', 'DLQ', 'Message broker'],
  },
  {
    term: 'Message broker',
    def: {
      en: 'Middleware that accepts, routes and buffers messages between producers and consumers, with delivery bookkeeping (acks, redelivery, DLX) as its product — RabbitMQ is the canonical example. Distinct from a library-on-Redis (BullMQ) and from a log (Kafka), which retains history rather than routing and forgetting.',
      uk: 'Проміжне ПЗ, що приймає, маршрутизує й буферизує повідомлення між producers і consumers, а його продукт — облік доставки (acks, redelivery, DLX); RabbitMQ — канонічний приклад. Відрізняється від бібліотеки-на-Redis (BullMQ) і від логу (Kafka), який зберігає історію, а не маршрутизує-й-забуває.',
    },
    seeAlso: ['Work queue', 'Exchange', 'Binding', 'Event log'],
  },
  {
    term: 'Competing consumers',
    def: {
      en: 'A queue pattern where N workers share one queue and each message is delivered to exactly one of them — load-balancing work across consumers. The opposite of a log’s consumer groups, where every group sees every message. `SELECT … FOR UPDATE SKIP LOCKED` gives the same pattern on a plain table.',
      uk: 'Патерн черги, де N workers ділять одну чергу, і кожне повідомлення доставляється рівно одному з них — балансування роботи між consumers. Протилежність consumer groups логу, де кожна група бачить кожне повідомлення. `SELECT … FOR UPDATE SKIP LOCKED` дає той самий патерн на звичайній таблиці.',
    },
    seeAlso: ['Work queue', 'Consumer group', 'SKIP LOCKED'],
  },
  {
    term: 'Pub/sub',
    def: {
      en: 'Publish–subscribe: a producer emits a message without knowing who (if anyone) will read it, and any number of subscribers receive it. A broker does this with a fanout/topic exchange (deliver-and-forget); a log generalizes it with retained, replayable history and independent offsets.',
      uk: 'Publish–subscribe: producer емітить повідомлення, не знаючи, хто (якщо взагалі) його прочитає, а будь-яка кількість підписників його отримує. Брокер робить це через fanout/topic exchange (доставив-і-забув); лог узагальнює це збереженою, replay-придатною історією й незалежними offsets.',
    },
    seeAlso: ['Fan-out', 'Event log', 'Exchange'],
  },
  {
    term: 'Delivery semantics',
    def: {
      en: 'The guarantee a transport gives about how many times a message is delivered: at-most-once (may lose, never duplicate), at-least-once (never lose, may duplicate), or exactly-once (an effect achieved by idempotency or a transaction, not a network mode). Chosen per message by which error is worse — a loss or a duplicate.',
      uk: 'Гарантія транспорту щодо того, скільки разів доставляється повідомлення: at-most-once (може втратити, ніколи дубль), at-least-once (ніколи не втратить, може дубль) чи exactly-once (ефект, досягнутий ідемпотентністю або транзакцією, а не мережевий режим). Обирається на кожне повідомлення тим, яка помилка гірша — втрата чи дубль.',
    },
    seeAlso: ['At-least-once', 'At-most-once', 'Exactly-once', 'Idempotency'],
  },
  {
    term: 'Back-of-the-envelope estimation',
    def: {
      en: 'Order-of-magnitude sizing done early — messages/second, gigabytes, dollars — that turns a vague adjective (“at scale”, “fast”) into a number, and the number into a component choice. The first move of the skeleton method: design against the peak the estimate reveals, not the average.',
      uk: 'Оцінка за порядком величини, зроблена рано — повідомлень/с, гігабайти, долари — що перетворює розпливчастий прикметник («на масштабі», «швидко») в число, а число — у вибір компонента. Перший хід методу-скелета: проєктувати проти піку, який показує оцінка, а не проти середнього.',
    },
    seeAlso: ['Throughput', 'Latency', 'SLA'],
  },
  // CHANGED (s7): the Transport Compass wider field — the four new candidate shapes + the workflow vocabulary.
  {
    term: 'Redis Streams',
    def: {
      en: 'A log-lite data type inside Redis: entries get monotonic IDs, consumer groups compete within and fan out across, and history stays re-readable until you trim it (XTRIM/MAXLEN — no time-based retention). No per-message delay or priority; the stream lives in one node’s RAM behind RDB/AOF. The honest middle ground when you want replay on the Redis you already run.',
      uk: 'Log-lite тип даних усередині Redis: записи отримують монотонні ID, consumer groups конкурують всередині й розгалужуються між собою, а історія лишається придатною до перечитування, доки її не обріжеш (XTRIM/MAXLEN — retention за часом немає). Без per-message delay чи priority; stream живе в RAM одного вузла за RDB/AOF. Чесна середина, коли потрібен replay на Redis, який уже працює.',
    },
    seeAlso: ['Event log', 'Work queue', 'Consumer lag'],
  },
  {
    term: 'NATS / JetStream',
    def: {
      en: 'A lightweight, polyglot messaging server (one small binary, 45+ clients): core NATS is at-most-once pub/sub; JetStream adds replicated, replayable streams with retention policies, queue groups for competing consumers, publish dedup by message id, and native delayed scheduling (since 2.12). Still no per-message priority. The low-ops broker+stream shape between Redis Streams and Kafka.',
      uk: 'Легкий polyglot-сервер повідомлень (один малий бінарник, 45+ клієнтів): core NATS — це at-most-once pub/sub; JetStream додає репліковані, replay-придатні streams із політиками retention, queue groups для competing consumers, dedup публікацій за id повідомлення та нативний delayed scheduling (з 2.12). Per-message priority досі немає. Низько-ops форма broker+stream між Redis Streams і Kafka.',
    },
    seeAlso: ['Message broker', 'Event log', 'Pub/sub'],
  },
  {
    term: 'Managed queue (SQS / Pub/Sub)',
    def: {
      en: 'A cloud provider’s queue/stream you rent instead of run: SQS (delay ≤ 15 min on standard, FIFO ordering per MessageGroupId with a 5-minute dedup window, retention ≤ 14 days, no replay after delete, SNS for fan-out) or Cloud Pub/Sub (ordering keys, seek/replay ≤ 31 days, regional exactly-once option). You buy ops freedom and elasticity, not capabilities — and the price is vendor coupling.',
      uk: 'Черга/потік хмарного провайдера, які ти орендуєш, а не тримаєш: SQS (delay ≤ 15 хв на standard, FIFO-порядок per MessageGroupId з 5-хвилинним вікном dedup, retention ≤ 14 днів, без replay після видалення, SNS для fan-out) або Cloud Pub/Sub (ordering keys, seek/replay ≤ 31 дня, регіональний exactly-once). Купуєш свободу від ops та еластичність, а не можливості — ціна ж — привʼязка до вендора.',
    },
    seeAlso: ['Work queue', 'Fan-out', 'Delivery semantics'],
  },
  {
    term: 'Durable execution (Temporal)',
    def: {
      en: 'A workflow engine’s core trick: every step of a long-running process is persisted to an event history, so after any crash the code replays deterministically to exactly where it stopped. Timers can sleep for months, retries and compensation are engine features, and the “message” is really a process. Costs: every action is a database write, and self-hosting means several services plus a DB.',
      uk: 'Головний трюк workflow-engine: кожен крок довготривалого процесу зберігається в event history, тож після будь-якого падіння код детерміновано відтворюється рівно до місця зупинки. Таймери можуть спати місяцями, retries і компенсації — фічі engine, а «повідомлення» насправді є процесом. Ціна: кожна дія — запис у базу, а self-hosting — це кілька сервісів плюс БД.',
    },
    seeAlso: ['Idempotency', 'Delivery semantics'],
  },
  {
    term: 'Saga / compensation',
    def: {
      en: 'The pattern for multi-step operations without a distributed transaction: each step has a compensating action, and on failure the saga runs the compensations backwards (cancel the hold, refund the charge). Needs durable state to survive crashes mid-flight — hand-rolled on a status column, or delegated to a durable-workflow engine. The guide’s GDPR-delete (M12) is a saga in the wild.',
      uk: 'Патерн для багатокрокових операцій без розподіленої транзакції: кожен крок має компенсуючу дію, і при збої saga виконує компенсації у зворотному порядку (зняти hold, повернути оплату). Потребує durable-стану, щоб пережити падіння посеред польоту — вручну на колонці статусу або делеговано durable-workflow engine. GDPR-delete у цьому гайді (M12) — saga в дикій природі.',
    },
    seeAlso: ['Durable execution (Temporal)', 'Idempotency'],
  },
];
