/*
 * transportProfiles.ts — the transport SSOT behind the Transport Compass (#/decide), the M13 Transport
 * Picker and the M13 matrix. // CHANGED (s7): new file (TRANSPORT-COMPASS-SPEC §4).
 *
 * Each of the 8 curated candidates ("shapes", not vendors) is a point in an 8-axis capability space,
 * plus the honest metadata a verdict needs: a one-line identity, a when-NOT counter-argument, authored
 * matrix cells (where a bare number can't carry the nuance) and deep links into the guide's modules.
 * One source of truth: the Compass scores against `axes`, the M13 matrix table is GENERATED from
 * `identity` + `cells` (see transportMatrixTable at the bottom), so the module and the picker can
 * never drift apart.
 *
 * Facts web-verified 2026-07-17: Redis 8.8 / Streams (XADD IDMP since 8.6, XNACK 8.8; no delay/priority;
 * trim-based retention only) · NATS server 2.14 / JetStream (native delayed scheduling since 2.12,
 * recurring in 2.14; pull-consumer priority GROUPS, still no per-MESSAGE priority) · SQS delay ≤ 15 min
 * (standard only) + 14-day retention, FIFO dedup 5 min, SNS fan-out; Pub/Sub seek/replay ≤ 31 days,
 * exactly-once regional · Temporal 1.31, durable timers + priority keys GA 2026-05, self-host = 4
 * services + DB vs Temporal Cloud · Kafka 4.2: KIP-932 share groups GA; KIP-349 / KIP-1277 (priority /
 * delay) still not adopted · RabbitMQ 4.3 (Streams = separate log-shaped queue type since 3.9) ·
 * BullMQ v5 (Node-first, official Python port). Sources: see m13-transport-matrix.ts `sources`.
 */
import type { Localized } from './types';

// ── Capability axes (≤ 8 — the cap is a guardrail, do not add without dropping one) ────────────────
export type CapAxisId =
  | 'durability' // ephemeral (0) ↔ durable/replicated (1)
  | 'perMessageControl' // none (0) ↔ delay+priority+rate built-in (1)
  | 'replayability' // gone on ack (0) ↔ full retained replay (1)
  | 'fanOut' // single consumer (0) ↔ many independent readers native (1)
  | 'ordering' // none (0) ↔ per-key (~0.5) ↔ total/global (1)
  | 'throughput' // low tens/s (0) ↔ 100k+/s (1)
  | 'opsCost' // nothing new (0) ↔ run a cluster (1)  [high = worse]
  | 'polyglotReach'; // node-only (0) ↔ any language / managed (1)

export const CAP_AXES: CapAxisId[] = [
  'durability',
  'perMessageControl',
  'replayability',
  'fanOut',
  'ordering',
  'throughput',
  'opsCost',
  'polyglotReach',
];

export const CAP_AXIS_LABEL: Record<CapAxisId, Localized> = {
  durability: { en: 'Durability / loss window', uk: 'Durability / вікно втрат' },
  perMessageControl: {
    en: 'Per-message delay · priority · rate',
    uk: 'Per-message delay · priority · rate',
  },
  replayability: { en: 'Replay / re-read history', uk: 'Replay / перечитати історію' },
  fanOut: { en: 'Fan-out to independent readers', uk: 'Fan-out до незалежних читачів' },
  ordering: { en: 'Ordering', uk: 'Порядок' },
  throughput: { en: 'Throughput ceiling', uk: 'Стеля throughput' },
  opsCost: { en: 'Ops cost (what you run)', uk: 'Ops-ціна (що тримаєш)' },
  polyglotReach: { en: 'Language reach', uk: 'Охоплення мов' },
};

// ── Shapes (the categorical layer the hard disqualifiers key on) ────────────────────────────────────
export type Shape = 'database' | 'work-queue' | 'broker' | 'log' | 'workflow';

export const SHAPE_LABEL: Record<Shape, Localized> = {
  database: { en: 'a database', uk: 'база даних' },
  'work-queue': { en: 'a work queue', uk: 'work queue' },
  broker: { en: 'a message broker', uk: 'message broker' },
  log: { en: 'an event log', uk: 'лог подій' },
  workflow: { en: 'a durable workflow', uk: 'durable workflow' },
};

// ── Profile contract ────────────────────────────────────────────────────────────────────────────────
export type TransportKey =
  | 'pg-redis'
  | 'bullmq'
  | 'rabbitmq'
  | 'kafka'
  | 'redis-streams'
  | 'nats-jetstream'
  | 'cloud-managed'
  | 'temporal';

export interface GuideLink {
  moduleId: string;
  topicId?: string;
  label: Localized; // short: where this claim is proven / felt
}

export interface TransportProfile {
  key: TransportKey;
  name: string; // display — a product/technical term, identical in both languages
  shape: Shape;
  /** CSS color token for the engine chip. */
  token: string;
  /** One honest line of identity (drives the matrix "What it is" row). */
  identity: Localized;
  blurb: Localized; // one line: why it sits where it sits
  axes: Record<CapAxisId, number>; // 0..1 each
  /** The counter-argument shipped with every recommendation of this transport. */
  whenNot: Localized;
  /** Authored matrix cells — used where a bare 0..1 can't carry the nuance (all axes authored here). */
  cells: Record<CapAxisId, Localized>;
  /** Deep links into the guide: where the reasoning is proven / can be felt live. */
  links: GuideLink[];
}

const L = (en: string, uk: string): Localized => ({ en, uk });

/**
 * The 8 curated candidates. Order is canonical: it is the deterministic tie-break for ranking and the
 * column order of the generated M13 matrix (core four first — the shapes this stack runs — then the
 * wider field). Deliberately excluded as near-duplicates: ActiveMQ, Pulsar, ZeroMQ, per-cloud variants
 * (SPEC §3). Outbox+CDC is a verdict MODIFIER, not a candidate — you never pick it instead of a
 * transport (SPEC §3, Q1).
 */
export const PROFILES: TransportProfile[] = [
  {
    key: 'pg-redis',
    name: 'PostgreSQL + Redis',
    shape: 'database',
    token: 'var(--e-postgres)',
    identity: L('A database (+ cache) — no broker at all', 'База даних (+ кеш) — взагалі без брокера'),
    blurb: L(
      'Rows, transactions, SKIP LOCKED as a queue, due_at as a scheduler — the stack you already run.',
      'Рядки, транзакції, SKIP LOCKED як черга, due_at як планувальник — стек, що вже працює.',
    ),
    axes: {
      durability: 0.9,
      perMessageControl: 0.35,
      replayability: 0.45,
      fanOut: 0.15,
      ordering: 0.9,
      throughput: 0.15,
      opsCost: 0.05,
      polyglotReach: 0.85,
    },
    whenNot: L(
      'Not when the stream is hot: thousands/s of churn, N independent live readers, or streaming replay — a table is not a firehose and not a log.',
      'Не тоді, коли потік гарячий: тисячі/с обороту, N незалежних живих читачів чи стрімінговий replay — таблиця не firehose і не лог.',
    ),
    cells: {
      durability: L('Committed row — ACID, WAL, replicas', 'Закомічений рядок — ACID, WAL, репліки'),
      perMessageControl: L('DIY — due_at + ORDER BY + token bucket', 'DIY — due_at + ORDER BY + token bucket'),
      replayability: L('Re-query the table (not a streaming replay)', 'Перечитати таблицю (не стрімінговий replay)'),
      fanOut: L('DIY — copy rows / LISTEN-NOTIFY nudges', 'DIY — копіювати рядки / LISTEN-NOTIFY'),
      ordering: L('ORDER BY / single sequence — even global', 'ORDER BY / один sequence — навіть глобальний'),
      throughput: L('DB-bound — tens–hundreds/s as a queue', 'Обмежена БД — десятки–сотні/с як черга'),
      opsCost: L('Nothing new', 'Нічого нового'),
      polyglotReach: L('Any language with a PG/Redis driver', 'Будь-яка мова з драйвером PG/Redis'),
    },
    links: [
      { moduleId: 'm9-booking-concurrency', label: L('M9 · the row that must not conflict', 'M9 · рядок, який не має конфліктувати') },
      { moduleId: 'm13-transport-matrix', topicId: 'pg-redis-is-often-enough', label: L('M13 · PG+Redis is often enough', 'M13 · PG+Redis часто досить') },
      { moduleId: 'm14-playground', topicId: 'pg-redis-stand', label: L('feel it: stand 04', 'відчути: стенд 04') },
    ],
  },
  {
    key: 'bullmq',
    name: 'BullMQ',
    shape: 'work-queue',
    token: 'var(--e-bullmq)',
    identity: L('A work queue — a library on the Redis you already run', 'Work queue — бібліотека на Redis, що вже працює'),
    blurb: L(
      'Delay, priorities and a built-in rate limiter per message — the queue superpowers, no new broker.',
      'Delay, priorities і вбудований rate limiter на повідомлення — суперсили черги без нового брокера.',
    ),
    axes: {
      durability: 0.45,
      perMessageControl: 1,
      replayability: 0.05,
      fanOut: 0.15,
      ordering: 0.2,
      throughput: 0.55,
      opsCost: 0.12,
      polyglotReach: 0.25,
    },
    whenNot: L(
      'Not for retained event history, many independent readers, or a polyglot shop — a queue destroys on ack and the contract is a Node library.',
      'Не для збереженої історії подій, багатьох незалежних читачів чи polyglot-команди — черга знищує на ack, а контракт — це Node-бібліотека.',
    ),
    cells: {
      durability: L('Redis RDB/AOF — weaker; keep truth elsewhere', 'Redis RDB/AOF — слабша; тримай істину деінде'),
      perMessageControl: L('Native — delayed, prioritized, built-in limiter', 'Native — delayed, prioritized, вбудований limiter'),
      replayability: L('No — acked = gone', 'Ні — acked = зникло'),
      fanOut: L('Awkward — copy into N queues', 'Незручно — копіювати в N черг'),
      ordering: L('Per-queue FIFO-ish; lost under concurrency', 'FIFO-подібний на чергу; губиться під конкуренцією'),
      throughput: L('Thousands/s comfortably on Redis', 'Тисячі/с комфортно на Redis'),
      opsCost: L('A library on Redis you already run', 'Бібліотека на Redis, що вже працює'),
      polyglotReach: L('Node-first (official Python port exists)', 'Node-first (є офіційний порт на Python)'),
    },
    links: [
      { moduleId: 'm4-broadcast-pipeline', label: L('M4 · pacing 500k under budgets', 'M4 · пейсинг 500k під бюджетами') },
      { moduleId: 'm13-transport-matrix', topicId: 'the-matrix', label: L('M13 · the matrix', 'M13 · матриця') },
      { moduleId: 'm14-playground', topicId: 'bullmq-stand', label: L('feel it: stand 01', 'відчути: стенд 01') },
    ],
  },
  {
    key: 'rabbitmq',
    name: 'RabbitMQ',
    shape: 'broker',
    token: 'var(--e-rabbitmq)',
    identity: L('A message broker — rich routing, competing consumers', 'Message broker — багатий routing, competing consumers'),
    blurb: L(
      'Exchanges route, quorum queues survive, priorities are native, AMQP clients exist everywhere.',
      'Exchanges маршрутизують, quorum queues переживають збої, priorities нативні, AMQP-клієнти є всюди.',
    ),
    axes: {
      durability: 0.8,
      perMessageControl: 0.65,
      replayability: 0.1,
      fanOut: 0.75,
      ordering: 0.3,
      throughput: 0.7,
      opsCost: 0.55,
      polyglotReach: 0.95,
    },
    whenNot: L(
      'Not when you must re-read history or feed evolving analytics — classic queues forget on ack; and not for what BullMQ does in-process on a Node-only team.',
      'Не тоді, коли треба перечитувати історію чи годувати аналітику, що росте, — класичні черги забувають на ack; і не для того, що BullMQ робить in-process у суто Node-команді.',
    ),
    cells: {
      durability: L('Quorum queues + confirms; DLX for poison', 'Quorum queues + confirms; DLX для poison'),
      perMessageControl: L('Priorities native; delay via plugin; rate via prefetch', 'Priorities нативно; delay через plugin; rate через prefetch'),
      replayability: L('No — acked = gone (Streams are a separate log type)', 'Ні — acked = зникло (Streams — окремий log-тип)'),
      fanOut: L('Fanout / topic exchanges — but no retained copy', 'Fanout / topic exchanges — але без retained-копії'),
      ordering: L('Per-queue; broken by competing consumers / requeue', 'На чергу; ламається під competing consumers / requeue'),
      throughput: L('Tens of thousands/s', 'Десятки тисяч/с'),
      opsCost: L('A broker to operate', 'Брокер в експлуатацію'),
      polyglotReach: L('AMQP clients in every language', 'AMQP-клієнти в кожній мові'),
    },
    links: [
      { moduleId: 'm13-transport-matrix', topicId: 'the-matrix', label: L('M13 · the matrix', 'M13 · матриця') },
      { moduleId: 'm14-playground', topicId: 'rabbitmq-stand', label: L('feel it: stand 02', 'відчути: стенд 02') },
    ],
  },
  {
    key: 'kafka',
    name: 'Kafka',
    shape: 'log',
    token: 'var(--c-dist)', // CHANGED (s7): --e-kafka is a light neutral (invisible on the light theme) — teal, the s6 card color
    identity: L('An event log — retained, replayable, N consumer groups', 'Лог подій — retained, replayable, N consumer groups'),
    blurb: L(
      'Sequential disk + partitions: history stays, readers own offsets, 100k+/s is home turf.',
      'Послідовний диск + партиції: історія лишається, читачі володіють offset-ами, 100k+/с — рідне поле.',
    ),
    axes: {
      durability: 0.95,
      perMessageControl: 0.05,
      replayability: 1,
      fanOut: 1,
      ordering: 0.55,
      throughput: 1,
      opsCost: 0.9,
      polyglotReach: 0.9,
    },
    whenNot: L(
      'Not for work that needs per-message delay/priority/rate (KIP-349/1277 are still proposals), and not as a first component at tens/s — the cluster bills you every day.',
      'Не для роботи, якій потрібні per-message delay/priority/rate (KIP-349/1277 досі пропозиції), і не як перший компонент на десятках/с — кластер виставляє рахунок щодня.',
    ),
    cells: {
      durability: L('Replicated committed log (acks=all)', 'Реплікований закомічений лог (acks=all)'),
      perMessageControl: L('None — offset order; share groups ≠ delay/priority', 'Немає — порядок offset; share groups ≠ delay/priority'),
      replayability: L('Yes — seek the offset; retention by age/size', 'Так — перемотати offset; retention за віком/розміром'),
      fanOut: L('Native — N consumer groups over one copy', 'Native — N consumer groups над однією копією'),
      ordering: L('Total within a partition (key→partition)', 'Повний у межах партиції (key→partition)'),
      throughput: L('100k+/s per node — linear across partitions/brokers', '100k+/с на вузол — лінійно через партиції/брокери'),
      opsCost: L('A cluster to operate (KRaft, still a cluster)', 'Кластер в експлуатацію (KRaft, але кластер)'),
      polyglotReach: L('First-class clients everywhere', 'Клієнти першого класу всюди'),
    },
    links: [
      { moduleId: 'm6-event-log', label: L('M6 · why a log, not a queue', 'M6 · чому лог, а не черга') },
      { moduleId: 'm7-consumers-replay', label: L('M7 · groups, offsets & replay', 'M7 · групи, offset-и й replay') },
      { moduleId: 'm14-playground', topicId: 'kafka-stand', label: L('feel it: stand 03', 'відчути: стенд 03') },
    ],
  },
  {
    key: 'redis-streams',
    name: 'Redis Streams',
    shape: 'log',
    token: 'var(--c-storage)', // CHANGED (s7): --e-redis collides with --e-bullmq in one view — storage violet
    identity: L('A log-lite on the Redis you already run', 'Log-lite на Redis, що вже працює'),
    blurb: L(
      'Consumer groups and a re-readable window without a cluster — history lives until you trim it.',
      'Consumer groups і вікно для перечитування без кластера — історія живе, доки її не обріжеш.',
    ),
    axes: {
      durability: 0.4,
      perMessageControl: 0.05,
      replayability: 0.6,
      fanOut: 0.8,
      ordering: 0.6,
      throughput: 0.6,
      opsCost: 0.12,
      polyglotReach: 0.85,
    },
    whenNot: L(
      'Not for a long, guaranteed archive or 100k+/s sustained fan-out — the stream lives in one node’s RAM behind RDB/AOF, and retention is whatever you trim.',
      'Не для довгого гарантованого архіву чи сталого fan-out на 100k+/с — stream живе в RAM одного вузла за RDB/AOF, а retention — це те, що ти сам натримав.',
    ),
    cells: {
      durability: L('RAM + RDB/AOF (everysec ≈ 1s loss window)', 'RAM + RDB/AOF (everysec ≈ вікно втрат 1с)'),
      perMessageControl: L('None — XADD IDMP (8.6) is dedup, not delay/priority', 'Немає — XADD IDMP (8.6) це dedup, не delay/priority'),
      replayability: L('Within the trimmed window — XRANGE / group SETID', 'У межах trim-вікна — XRANGE / SETID групи'),
      fanOut: L('Native — N consumer groups per stream', 'Native — N consumer groups на stream'),
      ordering: L('Total per stream (monotonic IDs); shard = per-key', 'Повний на stream (монотонні ID); шардинг = per-key'),
      throughput: L('~100k+/s on one node, memory-bound', '~100k+/с на вузол, обмежено памʼяттю'),
      opsCost: L('The Redis you already run', 'Redis, що вже працює'),
      polyglotReach: L('Any Redis client', 'Будь-який Redis-клієнт'),
    },
    links: [
      { moduleId: 'm13-transport-matrix', topicId: 'the-matrix', label: L('M13 · the matrix', 'M13 · матриця') },
      { moduleId: 'm6-event-log', topicId: 'queue-vs-log', label: L('M6 · queue vs log', 'M6 · черга проти логу') },
    ],
  },
  {
    key: 'nats-jetstream',
    name: 'NATS / JetStream',
    shape: 'broker',
    token: 'var(--c-query)',
    identity: L('A lightweight polyglot broker + stream', 'Легкий polyglot-брокер + stream'),
    blurb: L(
      'One small binary: pub/sub, queue groups, replayable streams, native delayed scheduling (2.12+).',
      'Один малий бінарник: pub/sub, queue groups, replay-придатні streams, нативний delayed scheduling (2.12+).',
    ),
    axes: {
      durability: 0.75,
      perMessageControl: 0.5,
      replayability: 0.85,
      fanOut: 0.9,
      ordering: 0.55,
      throughput: 0.75,
      opsCost: 0.35,
      polyglotReach: 0.95,
    },
    whenNot: L(
      'Not when the org already speaks Kafka or needs its ecosystem (connectors, exactly-once pipelines) — and per-message priority still does not exist here either.',
      'Не тоді, коли організація вже говорить Kafka чи потребує її екосистеми (конектори, exactly-once-пайплайни) — і per-message priority тут теж досі немає.',
    ),
    cells: {
      durability: L('File storage, Raft-replicated (R3/R5)', 'File storage, Raft-реплікація (R3/R5)'),
      perMessageControl: L('Delay native (2.12+); TTL; no per-message priority', 'Delay нативно (2.12+); TTL; без per-message priority'),
      replayability: L('By sequence/time within retention', 'За sequence/time у межах retention'),
      fanOut: L('N durable/ephemeral consumers + queue groups', 'N durable/ephemeral consumers + queue groups'),
      ordering: L('Stream order; per-subject preserved', 'Порядок stream; per-subject зберігається'),
      throughput: L('~0.5M/s publish, ~1M/s consume per node', '~0.5M/с publish, ~1M/с consume на вузол'),
      opsCost: L('A single small binary; clustering built in', 'Один малий бінарник; кластеринг вбудовано'),
      polyglotReach: L('45+ clients', '45+ клієнтів'),
    },
    links: [
      { moduleId: 'm13-transport-matrix', topicId: 'the-matrix', label: L('M13 · the matrix', 'M13 · матриця') },
      { moduleId: 'm6-event-log', topicId: 'queue-vs-log', label: L('M6 · queue vs log', 'M6 · черга проти логу') },
    ],
  },
  {
    key: 'cloud-managed',
    name: 'SQS / Pub/Sub',
    shape: 'work-queue',
    token: 'var(--c-analytics)',
    identity: L('A managed cloud queue/stream — someone else runs it', 'Managed-черга/потік у хмарі — тримає хтось інший'),
    blurb: L(
      'Zero servers, IAM and a bill: SQS/SNS or Cloud Pub/Sub buy you ops freedom, not capabilities.',
      'Нуль серверів, IAM і рахунок: SQS/SNS чи Cloud Pub/Sub купують свободу від ops, а не можливості.',
    ),
    axes: {
      durability: 0.85,
      perMessageControl: 0.3,
      replayability: 0.35,
      fanOut: 0.85,
      ordering: 0.45,
      throughput: 0.9,
      opsCost: 0.08,
      polyglotReach: 1,
    },
    whenNot: L(
      'Not off-cloud, not latency-critical on-prem, and not for rich replay or per-message priority — SQS cannot replay at all and delay caps at 15 minutes.',
      'Не поза хмарою, не для latency-критичного on-prem і не для багатого replay чи per-message priority — SQS взагалі не вміє replay, а delay обмежений 15 хвилинами.',
    ),
    cells: {
      durability: L('Managed replicated store; retention 14d / 31d', 'Managed-репліковане сховище; retention 14д / 31д'),
      perMessageControl: L('SQS delay ≤ 15 min (standard only); no priority', 'SQS delay ≤ 15 хв (лише standard); без priority'),
      replayability: L('SQS: no (DLQ redrive only) · Pub/Sub: seek ≤ 31d', 'SQS: ні (лише DLQ redrive) · Pub/Sub: seek ≤ 31д'),
      fanOut: L('SNS→SQS fan-out / N subscriptions per topic', 'SNS→SQS fan-out / N підписок на topic'),
      ordering: L('FIFO per MessageGroupId / ordering keys (slower)', 'FIFO per MessageGroupId / ordering keys (повільніше)'),
      throughput: L('Nearly unlimited (standard); FIFO is quota-bound', 'Майже без меж (standard); FIFO обмежений квотами'),
      opsCost: L('No servers — an IAM policy and a bill', 'Без серверів — IAM-політика і рахунок'),
      polyglotReach: L('Every SDK + plain HTTPS', 'Кожен SDK + звичайний HTTPS'),
    },
    links: [
      { moduleId: 'm13-transport-matrix', topicId: 'the-matrix', label: L('M13 · the matrix', 'M13 · матриця') },
      { moduleId: 'm5-broadcast-failures', topicId: 'trade-offs-and-alternatives', label: L('M5 · trade-offs & alternatives', 'M5 · trade-offs і альтернативи') },
    ],
  },
  {
    key: 'temporal',
    name: 'Temporal',
    shape: 'workflow',
    token: 'var(--c-commit)',
    identity: L('A durable workflow engine — the "message" is a process', 'Durable workflow engine — «повідомлення» є процесом'),
    blurb: L(
      'Durable execution: timers that sleep for months, retries, compensation — state survives anything.',
      'Durable execution: таймери, що сплять місяцями, retries, компенсації — стан переживає будь-що.',
    ),
    axes: {
      durability: 1,
      perMessageControl: 0.85,
      replayability: 0.7,
      fanOut: 0.3,
      ordering: 0.5,
      throughput: 0.35,
      opsCost: 0.8,
      polyglotReach: 0.8,
    },
    whenNot: L(
      'Not as a transport for plain jobs or event streams — every step is a DB write, and self-hosting is four services plus a database; reach for it when the process, not the message, is the hard part.',
      'Не як транспорт для звичайних job-ів чи потоків подій — кожен крок є записом у БД, а self-hosting це чотири сервіси плюс база; беріть його, коли складний саме процес, а не повідомлення.',
    ),
    cells: {
      durability: L('Every step persisted in the event history', 'Кожен крок збережено в event history'),
      perMessageControl: L('Durable timers (months) + priority keys (GA 2026)', 'Durable-таймери (місяці) + priority keys (GA 2026)'),
      replayability: L('Per-execution history replay (not a shared log)', 'Replay history на execution (не спільний лог)'),
      fanOut: L('Signals / child workflows — no pub/sub broadcast', 'Signals / child workflows — без pub/sub broadcast'),
      ordering: L('Strict, deterministic within one execution', 'Строгий, детермінований у межах execution'),
      throughput: L('Each action = DB writes; scale by sharding', 'Кожна дія = записи в БД; масштаб шардингом'),
      opsCost: L('4 services + DB self-hosted · or Temporal Cloud', '4 сервіси + БД self-hosted · або Temporal Cloud'),
      polyglotReach: L('7+ official SDKs (gRPC API)', '7+ офіційних SDK (gRPC API)'),
    },
    links: [
      { moduleId: 'm12-history-sync-gdpr', topicId: 'gdpr-delete-everywhere', label: L('M12 · a delete as a workflow', 'M12 · delete як workflow') },
      { moduleId: 'm13-transport-matrix', topicId: 'the-matrix', label: L('M13 · the matrix', 'M13 · матриця') },
    ],
  },
];

/** The four transports this platform actually runs — the M13 Transport Picker's candidate set. */
export const CORE_TRANSPORTS: TransportKey[] = ['pg-redis', 'bullmq', 'rabbitmq', 'kafka'];

export const ALL_TRANSPORTS: TransportKey[] = PROFILES.map((p) => p.key);

const byKey = new Map(PROFILES.map((p) => [p.key, p]));

export function getProfile(key: TransportKey): TransportProfile {
  const p = byKey.get(key);
  if (!p) throw new Error(`unknown transport profile: ${key}`);
  return p;
}

// ── M13 matrix generator (one SSOT → the module table can never drift) ─────────────────────────────
/**
 * Builds the `the-matrix` table block content for M13 from the profiles above: one identity row plus
 * one row per capability axis, a column per candidate. Keys default to the full curated 8.
 */
export function transportMatrixTable(keys: TransportKey[] = ALL_TRANSPORTS): {
  head: Localized[];
  rows: Localized[][];
} {
  const profs = keys.map(getProfile);
  const head: Localized[] = [
    { en: 'Axis', uk: 'Вісь' },
    ...profs.map((p) => ({ en: p.name, uk: p.name })),
  ];
  const rows: Localized[][] = [
    [{ en: 'What it is', uk: 'Що це' }, ...profs.map((p) => p.identity)],
    ...CAP_AXES.map((axis) => [CAP_AXIS_LABEL[axis], ...profs.map((p) => p.cells[axis])]),
  ];
  return { head, rows };
}
