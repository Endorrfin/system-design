/*
 * transportCompass.ts — pure, deterministic engine for the ★ Transport Compass (#/decide) AND the M13
 * Transport Picker (which runs the same brain over the core-4 subset — see lib/transportPicker.ts).
 * // CHANGED (s7): new engine (TRANSPORT-COMPASS-SPEC §5–§7), factored out of the s6 picker.
 *
 * The model (two channels + a hard layer, mirroring and extending the API Styles guide's picker):
 *   1. FIT — each answered option implies targets on the 8 capability axes (data/transportProfiles.ts);
 *      targets merge as a per-axis mean; fit = 100 · (1 − mean |profile − target|) over the set axes.
 *   2. ADJUSTMENTS — named boosts/penalties with a bilingual reason: the deal-makers and deal-breakers
 *      geometry can't see ("the contract is a Node library", "SQS can't replay at all").
 *   3. DISQUALIFIERS — an explicit boolean layer (kept from s6, its best teaching asset): a shape rule
 *      or a structural axis floor rules a candidate OUT with a reason, and it sinks below every
 *      in-the-running candidate regardless of score.
 *
 * Everything is a pure function of (answers, candidate keys): the step-reveal is prefix evaluation
 * (state at step k = the engine run on questions 0..k−1), so `step()` replays byte-identically and the
 * golden test (scripts/test-transport-compass.ts) can assert the whole surface. No randomness, no DOM.
 */
import type { Localized } from '../data/types';
import {
  ALL_TRANSPORTS,
  CAP_AXES,
  getProfile,
  type CapAxisId,
  type TransportKey,
  type TransportProfile,
} from '../data/transportProfiles';

const L = (en: string, uk: string): Localized => ({ en, uk });

// ── Questions (≤ 8 — the guardrail; generic, plain-language, ZERO task coupling) ────────────────────
export type QuestionId =
  | 'message'
  | 'history'
  | 'control'
  | 'consumers'
  | 'ordering'
  | 'failure'
  | 'throughput'
  | 'ops';

/** Fixed application order — most decisive first, so the elimination reads as a lesson. */
export const QUESTION_ORDER: QuestionId[] = [
  'message',
  'history',
  'control',
  'consumers',
  'ordering',
  'failure',
  'throughput',
  'ops',
];

export interface Adjustment {
  key: TransportKey;
  delta: number; // score points on top of fit (negative = penalty)
  text: Localized; // the argument — every moved point carries a reason
}

export interface CompassOption {
  id: string;
  label: Localized; // short — control chip
  /** targets this answer implies on the capability axes (merged across questions as a per-axis mean) */
  targets?: Partial<Record<CapAxisId, number>>;
  adjust?: Adjustment[];
}

export interface CompassQuestion {
  id: QuestionId;
  prompt: Localized; // the full question
  options: CompassOption[];
}

export const QUESTIONS: CompassQuestion[] = [
  {
    id: 'message',
    prompt: { en: 'What is the message, fundamentally?', uk: 'Чим є повідомлення, по суті?' },
    options: [
      {
        id: 'work',
        label: { en: 'work to finish', uk: 'робота на виконання' },
        targets: { replayability: 0.15, fanOut: 0.2, perMessageControl: 0.6 },
        adjust: [
          { key: 'bullmq', delta: 8, text: L('a job to run once by one worker IS a work queue', 'робота, яку раз виконує один worker, — це і є work queue') },
          { key: 'rabbitmq', delta: 6, text: L('competing consumers finish each job exactly once', 'competing consumers завершують кожен job рівно раз') },
          { key: 'cloud-managed', delta: 4, text: L('a managed queue is the same shape with the ops outsourced', 'managed-черга — та сама форма з відданим назовні ops') },
          { key: 'pg-redis', delta: 4, text: L('a job table + SKIP LOCKED is a real queue at small scale', 'таблиця job + SKIP LOCKED — справжня черга на малих обсягах') },
          { key: 'kafka', delta: -6, text: L('a log’s native shape is not a work queue — share groups (KIP-932) add acks, still no delay/priority', 'рідна форма логу — не work queue: share groups (KIP-932) додають ack, але не delay/priority') },
          { key: 'temporal', delta: -4, text: L('a workflow engine for a plain job is a crane lifting a letter', 'workflow engine для звичайного job — кран, що піднімає листа') },
        ],
      },
      {
        id: 'event',
        label: { en: 'event that happened', uk: 'подія, що сталася' },
        targets: { replayability: 0.7, fanOut: 0.7, durability: 0.7 },
        adjust: [
          { key: 'kafka', delta: 6, text: L('a retained, replayable, ordered event — that is a log', 'збережена, replay-придатна, впорядкована подія — це лог') },
          { key: 'redis-streams', delta: 4, text: L('a log-lite on the Redis you already run', 'log-lite на Redis, що вже працює') },
          { key: 'nats-jetstream', delta: 4, text: L('a stream with replay behind one small binary', 'stream із replay за одним малим бінарником') },
          { key: 'bullmq', delta: -4, text: L('a queue consumes on ack; it is not built to retain event history', 'черга споживає на ack; вона не створена тримати історію подій') },
          { key: 'temporal', delta: -3, text: L('events want a log to fan out from, not an orchestrator', 'подіям потрібен лог для fan-out, а не оркестратор') },
        ],
      },
      {
        id: 'row',
        label: { en: 'a row that must not conflict', uk: 'рядок, що не має конфліктувати' },
        targets: { durability: 0.9 },
        adjust: [
          { key: 'pg-redis', delta: 8, text: L('one row, one owner — a UNIQUE constraint in a transaction decides atomically', 'один рядок, один власник — UNIQUE constraint у транзакції вирішує атомарно') },
        ],
      },
      {
        id: 'process',
        label: { en: 'a long-running process', uk: 'довготривалий процес' },
        targets: { durability: 0.9, perMessageControl: 0.7, replayability: 0.6 },
        adjust: [
          { key: 'temporal', delta: 12, text: L('durable execution: state, timers, retries and compensation survive any restart', 'durable execution: стан, таймери, retries і компенсації переживають будь-який рестарт') },
          { key: 'pg-redis', delta: 2, text: L('a status column + a due_at poller is the honest DIY orchestrator for simple flows', 'колонка статусу + poller за due_at — чесний DIY-оркестратор для простих флоу') },
          { key: 'bullmq', delta: -4, text: L('flows of jobs exist, but you hand-roll the state machine and compensation', 'flow із job-ів можливі, але state machine і компенсації крутиш вручну') },
          { key: 'kafka', delta: -4, text: L('a log carries facts; it will not wait 30 days and resume step 7', 'лог носить факти; він не чекатиме 30 днів, щоб продовжити крок 7') },
          { key: 'rabbitmq', delta: -3, text: L('sagas over a broker mean hand-written orchestration state', 'saga через брокер — це рукописний стан оркестрації') },
          { key: 'redis-streams', delta: -3, text: L('a stream remembers messages, not where your process paused', 'stream памʼятає повідомлення, а не де спинився ваш процес') },
        ],
      },
    ],
  },
  {
    id: 'history',
    prompt: { en: 'Must you re-read history later?', uk: 'Чи треба перечитувати історію потім?' },
    options: [
      { id: 'no', label: { en: 'no', uk: 'ні' } },
      {
        id: 'window',
        label: { en: 'a recent window', uk: 'нещодавнє вікно' },
        targets: { replayability: 0.6 },
        adjust: [
          { key: 'redis-streams', delta: 4, text: L('a capped stream replays the recent window with no new infrastructure', 'обмежений stream відтворює нещодавнє вікно без нової інфраструктури') },
          { key: 'nats-jetstream', delta: 3, text: L('retention by age/size and replay by time come built in', 'retention за віком/розміром і replay за часом — з коробки') },
          { key: 'kafka', delta: 2, text: L('a window is trivially a short retention on the log', 'вікно — це просто короткий retention на лозі') },
        ],
      },
      {
        id: 'full',
        label: { en: 'the full history', uk: 'повна історія' },
        targets: { replayability: 1, durability: 0.85 },
        adjust: [
          { key: 'kafka', delta: 6, text: L('seek an offset back — retention IS the replay window; every reader owns its offset', 'перемотати offset назад — retention І Є вікном replay; кожен читач володіє своїм offset-ом') },
          { key: 'nats-jetstream', delta: 3, text: L('DeliverByStartSequence/Time replays the stream within retention', 'DeliverByStartSequence/Time відтворює stream у межах retention') },
          { key: 'cloud-managed', delta: -3, text: L('SQS cannot replay at all; only Pub/Sub can seek, and only within 31 days', 'SQS взагалі не вміє replay; лише Pub/Sub робить seek, і лише в межах 31 дня') },
          { key: 'pg-redis', delta: 1, text: L('you can re-query a table — but that is not a streaming replay to N consumers', 'таблицю можна перечитати — але це не стрімінговий replay до N consumers') },
        ],
      },
    ],
  },
  {
    id: 'control',
    prompt: {
      en: 'Per-message delay / priority / rate-limit?',
      uk: 'Per-message delay / priority / rate-limit?',
    },
    options: [
      { id: 'none', label: { en: 'not needed', uk: 'не треба' } },
      {
        id: 'some',
        label: { en: 'some of it', uk: 'частково' },
        targets: { perMessageControl: 0.6 },
        adjust: [
          { key: 'bullmq', delta: 3, text: L('delay, priority and a limiter are all first-class here', 'delay, priority і limiter тут першокласні') },
          { key: 'nats-jetstream', delta: 2, text: L('native delayed scheduling since 2.12 covers the delay half', 'нативний delayed scheduling з 2.12 закриває половину з delay') },
          { key: 'rabbitmq', delta: 2, text: L('priorities are native; delay comes via the delayed-message plugin', 'priorities нативні; delay — через delayed-message plugin') },
        ],
      },
      {
        id: 'heavy',
        label: { en: 'heavy — it drives the design', uk: 'сильно — це основа дизайну' },
        targets: { perMessageControl: 1 },
        adjust: [
          { key: 'bullmq', delta: 6, text: L('delayed jobs, priorities and a built-in rate limiter — per message, out of the box', 'delayed jobs, priorities і вбудований rate limiter — per message, з коробки') },
          { key: 'rabbitmq', delta: 3, text: L('native priorities + the delayed-message plugin + prefetch pacing', 'нативні priorities + delayed-message plugin + пейсинг через prefetch') },
          { key: 'temporal', delta: 3, text: L('durable timers sleep for months; priority keys are GA (2026)', 'durable-таймери сплять місяцями; priority keys — GA (2026)') },
          { key: 'kafka', delta: -6, text: L('no per-message delay or priority — a log delivers in offset order, full stop (KIP-349/1277 remain proposals)', 'жодних per-message delay чи priority — лог видає в порядку offset, крапка (KIP-349/1277 досі пропозиції)') },
          { key: 'redis-streams', delta: -4, text: L('a stream has no delay or priority either — IDs only ever grow', 'stream теж не має delay чи priority — ID лише зростають') },
          { key: 'cloud-managed', delta: -3, text: L('SQS delay caps at 15 minutes (standard only); priority does not exist', 'delay у SQS обмежений 15 хвилинами (лише standard); priority не існує') },
        ],
      },
    ],
  },
  {
    id: 'consumers',
    prompt: { en: 'Who consumes it?', uk: 'Хто це споживає?' },
    options: [
      {
        id: 'one-of-n',
        label: { en: 'one of N workers', uk: 'один з N workers' },
        targets: { fanOut: 0.2 },
        adjust: [
          { key: 'bullmq', delta: 3, text: L('competing consumers: each message to exactly one worker', 'competing consumers: кожне повідомлення рівно одному worker') },
          { key: 'rabbitmq', delta: 3, text: L('competing consumers with prefetch — the classic work-sharing model', 'competing consumers з prefetch — класична модель розподілу роботи') },
          { key: 'pg-redis', delta: 2, text: L('SELECT … FOR UPDATE SKIP LOCKED turns a table into a competing-consumer queue', 'SELECT … FOR UPDATE SKIP LOCKED робить із таблиці чергу competing-consumer') },
          { key: 'kafka', delta: -2, text: L('a consumer group balances by partition, not by message — coarser', 'consumer group балансує по партиціях, не по повідомленнях — грубіше') },
        ],
      },
      {
        id: 'few-fixed',
        label: { en: 'a few fixed readers', uk: 'кілька фіксованих читачів' },
        targets: { fanOut: 0.6 },
        adjust: [
          { key: 'rabbitmq', delta: 3, text: L('a fanout/topic exchange broadcasts to bound queues', 'fanout/topic exchange робить broadcast у привʼязані черги') },
          { key: 'nats-jetstream', delta: 2, text: L('subjects and a couple of consumers — the natural small fan-out', 'subjects і пара consumers — природний малий fan-out') },
          { key: 'kafka', delta: 2, text: L('a consumer group each; add one without touching the producer', 'по consumer group на кожного; додати без змін producer') },
        ],
      },
      {
        id: 'many-evolving',
        label: { en: 'many, independent / evolving', uk: 'багато, незалежні / зростають' },
        targets: { fanOut: 1, replayability: 0.7 },
        adjust: [
          { key: 'kafka', delta: 6, text: L('N consumer groups over one retained copy; a new reader is a group id, not a producer change', 'N consumer groups над однією retained-копією; новий читач — це group id, а не зміна producer') },
          { key: 'nats-jetstream', delta: 3, text: L('durable or ephemeral consumers appear without touching publishers', 'durable чи ephemeral consumers зʼявляються без дотику до publishers') },
          { key: 'redis-streams', delta: 2, text: L('consumer groups fan the stream out — within one node’s budget', 'consumer groups розгалужують stream — у межах бюджету одного вузла') },
          { key: 'bullmq', delta: -5, text: L('copying to N queues couples the producer to every consumer — the anti-pattern', 'копіювання в N черг звʼязує producer з кожним consumer — анти-патерн') },
          { key: 'pg-redis', delta: -3, text: L('a table does not fan a live stream out to many independent readers', 'таблиця не роздає живий потік багатьом незалежним читачам') },
        ],
      },
    ],
  },
  {
    id: 'ordering',
    prompt: { en: 'Ordering guarantee?', uk: 'Гарантія порядку?' },
    options: [
      { id: 'none', label: { en: 'none needed', uk: 'не потрібна' } },
      {
        id: 'per-key',
        label: { en: 'per key / entity', uk: 'на ключ / сутність' },
        targets: { ordering: 0.55 },
        adjust: [
          { key: 'kafka', delta: 4, text: L('key→partition keeps an entity’s events in sequence — total order within a partition', 'key→partition тримає події сутності в послідовності — повний порядок у межах партиції') },
          { key: 'redis-streams', delta: 2, text: L('one stream is totally ordered; shard by key to scale', 'один stream повністю впорядкований; шардуй за ключем для масштабу') },
          { key: 'nats-jetstream', delta: 2, text: L('per-subject order holds within the stream', 'порядок per-subject тримається в межах stream') },
          { key: 'cloud-managed', delta: 2, text: L('FIFO MessageGroupId / ordering keys give per-key order (at lower throughput)', 'FIFO MessageGroupId / ordering keys дають порядок на ключ (ціною throughput)') },
          { key: 'rabbitmq', delta: -2, text: L('order survives only one queue + one consumer; competition or requeue breaks it', 'порядок живе лише з однією чергою + одним consumer; конкуренція чи requeue його ламають') },
        ],
      },
      {
        id: 'strict-global',
        label: { en: 'strict global', uk: 'строгий глобальний' },
        targets: { ordering: 1 },
        adjust: [
          { key: 'pg-redis', delta: 4, text: L('a single writer / sequence gives one global order — at the price of parallelism', 'один writer / sequence дає один глобальний порядок — ціною паралелізму') },
          { key: 'kafka', delta: -3, text: L('global order needs one partition — which kills parallelism; usually the requirement is wrong', 'глобальний порядок вимагає однієї партиції — що вбиває паралелізм; зазвичай вимога хибна') },
          { key: 'rabbitmq', delta: -3, text: L('a strict global order fights the broker’s whole scaling model', 'строгий глобальний порядок воює з усією моделлю масштабування брокера') },
          { key: 'bullmq', delta: -3, text: L('concurrent workers cannot preserve one global order', 'конкурентні workers не збережуть один глобальний порядок') },
        ],
      },
    ],
  },
  {
    id: 'failure',
    prompt: { en: 'Which failure is worse?', uk: 'Яка помилка гірша?' },
    options: [
      {
        id: 'loss',
        label: { en: 'a loss', uk: 'втрата' },
        targets: { durability: 0.9 },
        adjust: [
          { key: 'kafka', delta: 3, text: L('replicated, acks=all, at-least-once — pair with idempotent consumers', 'репліковано, acks=all, at-least-once — у парі з ідемпотентними consumers') },
          { key: 'rabbitmq', delta: 2, text: L('quorum queues + publisher confirms make loss hard', 'quorum queues + publisher confirms роблять втрату складною') },
          { key: 'pg-redis', delta: 2, text: L('a committed row does not vanish', 'закомічений рядок не зникає') },
          { key: 'bullmq', delta: -3, text: L('Redis persistence is weaker — fine only if the source of truth is elsewhere', 'персистентність Redis слабша — ок лише якщо source of truth деінде') },
          { key: 'redis-streams', delta: -3, text: L('AOF everysec still means an up-to-1s loss window', 'AOF everysec усе ще означає вікно втрат до 1с') },
        ],
      },
      {
        id: 'duplicate',
        label: { en: 'a duplicate', uk: 'дубль' },
        adjust: [
          { key: 'bullmq', delta: 2, text: L('dedupe by jobId; the real fix is an idempotent effect', 'dedupe за jobId; справжній фікс — ідемпотентний ефект') },
          { key: 'cloud-managed', delta: 2, text: L('FIFO dedup window / Pub/Sub exactly-once take the sting out', 'вікно dedup у FIFO / exactly-once у Pub/Sub знімають гостроту') },
          { key: 'nats-jetstream', delta: 2, text: L('publish dedup by Nats-Msg-Id within the duplicate window', 'dedup публікацій за Nats-Msg-Id у межах duplicate window') },
        ],
      },
      {
        id: 'both',
        label: { en: 'both are catastrophic', uk: 'обидві катастрофічні' },
        targets: { durability: 0.95 },
        adjust: [
          { key: 'pg-redis', delta: 6, text: L('“exactly one” is a database property: a UNIQUE constraint inside a transaction', '«рівно один» — властивість бази: UNIQUE constraint усередині транзакції') },
          { key: 'temporal', delta: 4, text: L('effectively-once steps: deduped, retried, compensated by the engine', 'effectively-once кроки: dedup, retries і компенсації робить engine') },
          { key: 'bullmq', delta: -3, text: L('a queue can only promise at-least-once — the effect must dedupe itself', 'черга обіцяє лише at-least-once — ефект мусить дедуплікуватися сам') },
          { key: 'rabbitmq', delta: -3, text: L('redelivery is a feature here, not a bug — exactly-one lives elsewhere', 'redelivery тут фіча, а не баг — exactly-one живе деінде') },
          { key: 'redis-streams', delta: -2, text: L('PEL redelivery means duplicates by design', 'redelivery через PEL означає дублі за задумом') },
          { key: 'cloud-managed', delta: -2, text: L('a 5-minute dedup window is not a constraint', '5-хвилинне вікно dedup — це не constraint') },
        ],
      },
    ],
  },
  {
    id: 'throughput',
    prompt: { en: 'Sustained throughput?', uk: 'Стала пропускна здатність?' },
    options: [
      {
        id: 'tens',
        label: { en: 'tens/s', uk: 'десятки/с' },
        targets: { throughput: 0.15 },
        adjust: [
          { key: 'pg-redis', delta: 3, text: L('at tens/s a table + Redis is plenty; a broker is undifferentiated ops', 'на десятках/с таблиця + Redis з головою; брокер — зайвий ops') },
        ],
      },
      {
        id: 'thousands',
        label: { en: 'thousands/s', uk: 'тисячі/с' },
        targets: { throughput: 0.6 },
        adjust: [
          { key: 'pg-redis', delta: -3, text: L('a database-as-queue strains at thousands/s of churn', 'база-як-черга напружується на тисячах/с обороту') },
        ],
      },
      {
        id: 'hundred-k',
        label: { en: '100k+/s', uk: '100k+/с' },
        targets: { throughput: 1 },
        adjust: [
          { key: 'kafka', delta: 4, text: L('sequential disk + partitions eat 100k+/s — the log home turf', 'послідовний диск + партиції їдять 100k+/с — рідне поле логу') },
          { key: 'cloud-managed', delta: 2, text: L('quota-bound but effectively elastic — the provider scales it', 'обмежено квотами, але фактично еластично — масштабує провайдер') },
          { key: 'pg-redis', delta: -6, text: L('a database is not a firehose', 'база — не firehose') },
          { key: 'temporal', delta: -4, text: L('every action is a DB write — orchestrate the flow, don’t pump the firehose through it', 'кожна дія — запис у БД: оркеструй процес, а не пропускай крізь нього firehose') },
          { key: 'redis-streams', delta: -2, text: L('one node’s RAM and CPU cap the sustained stream', 'RAM і CPU одного вузла обмежують сталий потік') },
          { key: 'bullmq', delta: -2, text: L('Redis memory + per-job overhead cap sustained 100k+/s', 'памʼять Redis + накладні на job обмежують сталі 100k+/с') },
        ],
      },
    ],
  },
  {
    id: 'ops',
    prompt: {
      en: 'Operational appetite / what do you already run?',
      uk: 'Операційний апетит / що вже працює у вас?',
    },
    options: [
      {
        id: 'minimal',
        label: { en: 'minimal — PG+Redis we already run', uk: 'мінімальний — наявні PG+Redis' },
        targets: { opsCost: 0.1 },
        adjust: [
          { key: 'pg-redis', delta: 4, text: L('nothing new to deploy at all', 'взагалі нічого нового деплоїти') },
          { key: 'bullmq', delta: 3, text: L('a library on the Redis you already run — no new broker to operate', 'бібліотека на Redis, що вже працює — жодного нового брокера в експлуатацію') },
          { key: 'redis-streams', delta: 3, text: L('a data type inside the Redis you already run', 'тип даних усередині Redis, що вже працює') },
          { key: 'kafka', delta: -6, text: L('a cluster on the payroll for a team that wanted “nothing new”', 'кластер на утриманні для команди, що хотіла «нічого нового»') },
          { key: 'temporal', delta: -5, text: L('self-hosted Temporal is four services plus a database', 'self-hosted Temporal — це чотири сервіси плюс база даних') },
          { key: 'rabbitmq', delta: -4, text: L('a whole broker to run for what a library could do', 'цілий брокер в експлуатацію заради того, що зробила б бібліотека') },
          { key: 'cloud-managed', delta: -3, text: L('“managed” still means a cloud account, IAM and a bill — not nothing if you are not there', '«managed» усе одно означає хмарний акаунт, IAM і рахунок — не «нічого», якщо вас там немає') },
          { key: 'nats-jetstream', delta: -2, text: L('small, but still a new component with its own on-call page', 'малий, але все ж новий компонент зі своєю сторінкою on-call') },
        ],
      },
      {
        id: 'broker-ok',
        label: { en: 'will run a broker', uk: 'готові тримати брокер' },
        targets: { opsCost: 0.5 },
        adjust: [
          { key: 'rabbitmq', delta: 3, text: L('a battle-tested broker is exactly what you budgeted for', 'перевірений боєм брокер — саме те, на що закладено бюджет') },
          { key: 'nats-jetstream', delta: 3, text: L('one small binary buys broker + stream in a single component', 'один малий бінарник купує брокер + stream в одному компоненті') },
        ],
      },
      {
        id: 'cloud',
        label: { en: 'already on AWS / GCP', uk: 'вже на AWS / GCP' },
        targets: { opsCost: 0.2 },
        adjust: [
          { key: 'cloud-managed', delta: 6, text: L('SQS/Pub/Sub are one IAM policy away — someone else’s on-call', 'SQS/Pub/Sub — за одну IAM-політику звідси; on-call у когось іншого') },
          { key: 'temporal', delta: 2, text: L('Temporal Cloud removes the four-services-and-a-DB tax', 'Temporal Cloud знімає податок «чотири сервіси плюс база»') },
          { key: 'kafka', delta: 1, text: L('managed Kafka (MSK/Confluent) narrows the ops gap — at a price', 'managed Kafka (MSK/Confluent) звужує ops-розрив — за окрему ціну') },
        ],
      },
      {
        id: 'have-kafka',
        label: { en: 'already run Kafka', uk: 'вже тримаємо Kafka' },
        adjust: [
          { key: 'kafka', delta: 5, text: L('the log is already paid for operationally — reuse it', 'лог уже оплачений операційно — перевикористайте його') },
        ],
      },
      {
        id: 'polyglot',
        label: { en: 'a polyglot shop', uk: 'polyglot-команда' },
        targets: { polyglotReach: 0.9 },
        adjust: [
          { key: 'rabbitmq', delta: 3, text: L('battle-tested AMQP clients in every language', 'перевірені AMQP-клієнти в кожній мові') },
          { key: 'nats-jetstream', delta: 3, text: L('45+ clients and a tiny footprint — built for many-language shops', '45+ клієнтів і крихітний footprint — створено для багатомовних команд') },
          { key: 'kafka', delta: 1, text: L('first-class clients everywhere too', 'клієнти першого класу теж усюди') },
          { key: 'bullmq', delta: -6, text: L('the contract is a Node library; other languages are second-class citizens', 'контракт — це Node-бібліотека; інші мови — другосортні') },
        ],
      },
    ],
  },
];

export type Answers = Partial<Record<QuestionId, string>>;

// ── Hard disqualifiers (the explicit layer — shape rules + structural axis floors) ──────────────────
/**
 * A rule keys on (question, option) and rules out every candidate matching `out`, with a reason.
 * Floors are STRUCTURAL: `history=full` kills candidates whose replayability < 0.3 — "consumed = gone"
 * (BullMQ, RabbitMQ classic queues) — while sparing log-shaped and seek-capable candidates. That
 * reproduces the s6 lesson ("a replay clause rules out both queues") without wrongly killing
 * NATS/JetStream or Pub/Sub, which a naive shape rule would.
 */
interface DisqualifierRule {
  question: QuestionId;
  option: string;
  out: (p: TransportProfile) => boolean;
  reason: Localized;
}

const REPLAY_FLOOR = 0.3;

export const DISQUALIFIERS: DisqualifierRule[] = [
  {
    question: 'message',
    option: 'row',
    out: (p) => p.shape !== 'database',
    reason: L(
      'this is not a message — it is a row; only a constraint / transaction prevents the conflict, a transport can merely report it',
      'це не повідомлення, це рядок; лише constraint / транзакція завадить конфлікту — транспорт може хіба повідомити про нього',
    ),
  },
  {
    question: 'history',
    option: 'full',
    out: (p) => p.axes.replayability < REPLAY_FLOOR,
    reason: L(
      'consumed = gone: it structurally cannot replay history without a second store',
      'спожито = зникло: структурно не може відтворити історію без другого сховища',
    ),
  },
];

// ── Evaluation (pure) ───────────────────────────────────────────────────────────────────────────────
export interface ReasonEntry {
  question: QuestionId;
  delta: number; // adjustment points (0 for pure-fit movement)
  text: Localized;
  eliminates?: boolean;
}

export interface RankedTransport {
  key: TransportKey;
  profile: TransportProfile;
  /** axis fit 0..100 for the answered prefix (100 when nothing implies an axis — the neutral state) */
  fit: number;
  /** fit + Σ adjustment deltas — the ranking key (unclamped so a boost is never erased by the cap) */
  raw: number;
  /** clamped 0..100 for display bars */
  score: number;
  reasons: ReasonEntry[];
  /** the question that first ruled this candidate out, or null while it is in the running */
  outAt: QuestionId | null;
}

function optionFor(qid: QuestionId, a: Answers): CompassOption | undefined {
  const oid = a[qid];
  if (!oid) return undefined;
  return QUESTIONS.find((q) => q.id === qid)?.options.find((o) => o.id === oid);
}

export function answeredCount(a: Answers): number {
  return QUESTION_ORDER.filter((qid) => optionFor(qid, a)).length;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

/**
 * Evaluate the first `upTo` questions (default: all 8) of `answers` over `keys`.
 * Pure and total; the step-reveal is literally this function at successive prefixes.
 */
export function evaluate(
  answers: Answers,
  keys: TransportKey[] = ALL_TRANSPORTS,
  upTo: number = QUESTION_ORDER.length,
): RankedTransport[] {
  const prefix = QUESTION_ORDER.slice(0, Math.max(0, Math.min(upTo, QUESTION_ORDER.length)));

  // 1 · merge axis targets (per-axis mean over every answered option in the prefix that sets the axis)
  const sums = new Map<CapAxisId, { sum: number; n: number }>();
  for (const qid of prefix) {
    const opt = optionFor(qid, answers);
    if (!opt?.targets) continue;
    for (const [axis, v] of Object.entries(opt.targets) as [CapAxisId, number][]) {
      const acc = sums.get(axis) ?? { sum: 0, n: 0 };
      acc.sum += v;
      acc.n += 1;
      sums.set(axis, acc);
    }
  }
  const targets = [...sums.entries()].map(([axis, { sum, n }]) => ({ axis, target: sum / n }));

  // 2 · per candidate: fit + named adjustments + disqualifiers, accumulated in question order
  const ranked = keys.map((key) => {
    const profile = getProfile(key);
    let fit = 100;
    if (targets.length > 0) {
      let dist = 0;
      for (const { axis, target } of targets) dist += Math.abs(profile.axes[axis] - target);
      fit = round1((1 - dist / targets.length) * 100);
    }
    const reasons: ReasonEntry[] = [];
    let outAt: QuestionId | null = null;
    let deltaSum = 0;
    for (const qid of prefix) {
      const opt = optionFor(qid, answers);
      if (!opt) continue;
      for (const adj of opt.adjust ?? []) {
        if (adj.key !== key) continue;
        deltaSum += adj.delta;
        reasons.push({ question: qid, delta: adj.delta, text: adj.text });
      }
      for (const rule of DISQUALIFIERS) {
        if (rule.question !== qid || rule.option !== opt.id || !rule.out(profile)) continue;
        reasons.push({ question: qid, delta: 0, text: rule.reason, eliminates: true });
        if (outAt === null) outAt = qid;
      }
    }
    const raw = round1(fit + deltaSum);
    const score = Math.max(0, Math.min(100, Math.round(raw)));
    return { key, profile, fit, raw, score, reasons, outAt };
  });

  // 3 · ranking: in-the-running first by raw desc, disqualified last by raw desc; canonical tie-break
  const idx = (k: TransportKey) => ALL_TRANSPORTS.indexOf(k);
  ranked.sort((a, b) => {
    const aOut = a.outAt !== null ? 1 : 0;
    const bOut = b.outAt !== null ? 1 : 0;
    if (aOut !== bOut) return aOut - bOut;
    if (b.raw !== a.raw) return b.raw - a.raw;
    return idx(a.key) - idx(b.key);
  });
  return ranked;
}

export function topKey(answers: Answers, keys: TransportKey[] = ALL_TRANSPORTS): TransportKey {
  return evaluate(answers, keys)[0].key;
}

// ── Verdict (top + runner-up + when-NOT + flip + confidence + modifiers) ───────────────────────────
export const CLOSE_GAP = 8;

export type Confidence = 'clear' | 'close' | 'tentative';

export interface Flip {
  question: QuestionId;
  /** option id to switch to */
  toOption: string;
  newWinner: TransportKey;
}

export interface Verdict {
  top: RankedTransport;
  runnerUp: RankedTransport;
  /** why the runner-up lost — the axis where the gap is widest, argued from the SSOT cells */
  whyRunnerUpLost: Localized;
  whenNot: Localized; // the winner's honest boundary
  flip: Flip | null; // the smallest single change that changes the #1 (null = robust)
  closeCall: boolean;
  confidence: Confidence;
  answered: number;
  modifiers: Localized[]; // cross-cutting notes (outbox, exactly-once, global-order smell)
  ranked: RankedTransport[];
}

/** The axis (among the answered targets) where top beats runner-up by the widest margin. */
function decidingAxis(
  answers: Answers,
  top: RankedTransport,
  runner: RankedTransport,
): CapAxisId | null {
  const sums = new Map<CapAxisId, { sum: number; n: number }>();
  for (const qid of QUESTION_ORDER) {
    const opt = optionFor(qid, answers);
    if (!opt?.targets) continue;
    for (const [axis, v] of Object.entries(opt.targets) as [CapAxisId, number][]) {
      const acc = sums.get(axis) ?? { sum: 0, n: 0 };
      acc.sum += v;
      acc.n += 1;
      sums.set(axis, acc);
    }
  }
  let best: CapAxisId | null = null;
  let bestGap = 0;
  for (const [axis, { sum, n }] of sums) {
    const t = sum / n;
    const gap = Math.abs(runner.profile.axes[axis] - t) - Math.abs(top.profile.axes[axis] - t);
    if (gap > bestGap) {
      bestGap = gap;
      best = axis;
    }
  }
  return best;
}

function whyLost(answers: Answers, top: RankedTransport, runner: RankedTransport): Localized {
  // Prefer the harshest named reason the runner-up collected; fall back to the widest axis gap.
  const worst = runner.reasons
    .filter((r) => r.delta < 0)
    .sort((a, b) => a.delta - b.delta)[0];
  if (worst) return worst.text;
  const axis = decidingAxis(answers, top, runner);
  if (axis) {
    return {
      en: `the deciding axis is ${capAxisEn(axis)} — ${top.profile.name}: ${top.profile.cells[axis].en}; ${runner.profile.name}: ${runner.profile.cells[axis].en}`,
      uk: `вирішальна вісь — ${capAxisUk(axis)}: ${top.profile.name}: ${top.profile.cells[axis].uk}; ${runner.profile.name}: ${runner.profile.cells[axis].uk}`,
    };
  }
  return {
    en: 'a lower overall fit across the axes you set',
    uk: 'нижчий загальний fit по заданих вами осях',
  };
}

function capAxisEn(a: CapAxisId): string {
  return (
    {
      durability: 'durability',
      perMessageControl: 'per-message control',
      replayability: 'replay',
      fanOut: 'fan-out',
      ordering: 'ordering',
      throughput: 'throughput',
      opsCost: 'ops cost',
      polyglotReach: 'language reach',
    } as const
  )[a];
}
function capAxisUk(a: CapAxisId): string {
  return (
    {
      durability: 'durability',
      perMessageControl: 'per-message control',
      replayability: 'replay',
      fanOut: 'fan-out',
      ordering: 'порядок',
      throughput: 'throughput',
      opsCost: 'ops-ціна',
      polyglotReach: 'охоплення мов',
    } as const
  )[a];
}

function modifiersFor(answers: Answers): Localized[] {
  const mods: Localized[] = [];
  if (answers.message === 'row' && (answers.consumers === 'few-fixed' || answers.consumers === 'many-evolving')) {
    mods.push(
      L(
        'Readers besides the owner? Keep the row the source of truth and sync every derived store via a transactional outbox (M12) — do not dual-write.',
        'Є читачі, крім власника? Лишіть рядок source of truth і синхронізуйте кожне похідне сховище через транзакційний outbox (M12) — жодного dual-write.',
      ),
    );
  }
  if (answers.ordering === 'strict-global') {
    mods.push(
      L(
        '“Strict global order” fights every scaling model — challenge the requirement before you pay for it; per-key order is almost always what the business meant.',
        '«Строгий глобальний порядок» воює з усіма моделями масштабування — оскаржте вимогу, перш ніж за неї платити; майже завжди бізнес мав на увазі порядок на ключ.',
      ),
    );
  }
  if (answers.failure === 'both') {
    mods.push(
      L(
        'No transport is exactly-once end-to-end: the guarantee is built at the edges — an idempotent effect or a database constraint (M2, M9).',
        'Жоден транспорт не є exactly-once end-to-end: гарантія будується на краях — ідемпотентний ефект або constraint у базі (M2, M9).',
      ),
    );
  }
  return mods;
}

/**
 * "What would flip this": the first single-answer change (question order, then option order) that
 * produces a different #1. Null = no single change flips it — a robust verdict.
 */
export function findFlip(answers: Answers, keys: TransportKey[] = ALL_TRANSPORTS): Flip | null {
  const winner = topKey(answers, keys);
  for (const q of QUESTIONS) {
    for (const opt of q.options) {
      if (answers[q.id] === opt.id) continue;
      const next: Answers = { ...answers, [q.id]: opt.id };
      const newWinner = topKey(next, keys);
      if (newWinner !== winner) return { question: q.id, toOption: opt.id, newWinner };
    }
  }
  return null;
}

/** The verdict for the current answers, or null while nothing is answered (the neutral state). */
export function verdictOf(answers: Answers, keys: TransportKey[] = ALL_TRANSPORTS): Verdict | null {
  const answered = answeredCount(answers);
  if (answered === 0) return null;
  const ranked = evaluate(answers, keys);
  const [top, runnerUp] = ranked;
  const closeCall = runnerUp.outAt === null && top.raw - runnerUp.raw < CLOSE_GAP;
  const confidence: Confidence = answered <= 2 ? 'tentative' : closeCall ? 'close' : 'clear';
  return {
    top,
    runnerUp,
    whyRunnerUpLost: whyLost(answers, top, runnerUp),
    whenNot: top.profile.whenNot,
    flip: findFlip(answers, keys),
    closeCall,
    confidence,
    answered,
    modifiers: modifiersFor(answers),
    ranked,
  };
}

// ── Step machine (the reveal — prefix evaluation, byte-identical replay) ────────────────────────────
export interface CompassState {
  answers: Answers;
  keys: TransportKey[];
  /** how many questions have been applied (0 … 8) */
  step: number;
  ranked: RankedTransport[];
  lastQuestion: QuestionId | null;
  /** one-line narration for the ARIA live region */
  live: Localized;
}

export function createState(answers: Answers, keys: TransportKey[] = ALL_TRANSPORTS): CompassState {
  return {
    answers,
    keys,
    step: 0,
    ranked: evaluate(answers, keys, 0),
    lastQuestion: null,
    live: L(
      'Answers set — step through the questions to watch the ranking resolve.',
      'Відповіді задано — проходьте питання і дивіться, як складається рейтинг.',
    ),
  };
}

export function isComplete(s: CompassState): boolean {
  return s.step >= QUESTION_ORDER.length;
}

/** Apply the next question. Pure: the next state depends only on `prev`. */
export function step(prev: CompassState): CompassState {
  if (isComplete(prev)) return prev;
  const qid = QUESTION_ORDER[prev.step];
  const before = new Map(prev.ranked.map((c) => [c.key, c]));
  const ranked = evaluate(prev.answers, prev.keys, prev.step + 1);

  const q = QUESTIONS.find((x) => x.id === qid)!;
  const answeredOpt = optionFor(qid, prev.answers);
  const touched: string[] = [];
  for (const c of ranked) {
    const b = before.get(c.key)!;
    const nowOut = c.outAt !== null && b.outAt === null;
    const d = round1(c.raw - b.raw);
    if (nowOut) touched.push(`${c.profile.name} ✗`);
    else if (d !== 0) touched.push(`${c.profile.name} ${d > 0 ? `+${d}` : d}`);
  }
  const live: Localized = answeredOpt
    ? {
        en: `${q.prompt.en} → ${touched.length ? touched.join(' · ') : 'no effect on any candidate'}`,
        uk: `${q.prompt.uk} → ${touched.length ? touched.join(' · ') : 'без впливу на кандидатів'}`,
      }
    : {
        en: `${q.prompt.en} → unanswered, skipped`,
        uk: `${q.prompt.uk} → без відповіді, пропущено`,
      };

  return { ...prev, step: prev.step + 1, ranked, lastQuestion: qid, live };
}

/** Apply all remaining questions (tests / instant "reveal all"). */
export function runToEnd(state: CompassState): CompassState {
  let s = state;
  while (!isComplete(s)) s = step(s);
  return s;
}

// ── Archetype presets (generic, task-agnostic; tiny "≈ Task N" footnotes keep guide continuity) ────
export interface Archetype {
  id: string;
  name: Localized;
  blurb: Localized;
  answers: Answers;
  expectedTop: TransportKey;
  /** optional footnote linking the archetype to a guide task — never the primary framing */
  taskNote?: Localized;
}

export const ARCHETYPES: Archetype[] = [
  {
    id: 'fire-and-forget',
    name: { en: 'Fire-and-forget work', uk: 'Fire-and-forget робота' },
    blurb: {
      en: 'Emails, thumbnails, webhooks-out: finish each job once, retry on failure, nobody re-reads it.',
      uk: 'Листи, мініатюри, вихідні webhook-и: виконати кожен job раз, повторити при збої, ніхто це не перечитує.',
    },
    answers: { message: 'work', history: 'no', control: 'some', consumers: 'one-of-n', ordering: 'none', failure: 'duplicate', throughput: 'thousands', ops: 'minimal' },
    expectedTop: 'bullmq',
  },
  {
    id: 'rate-limited-outbound',
    name: { en: 'Rate-limited outbound', uk: 'Rate-limited вихідний потік' },
    blurb: {
      en: 'Push to a third party under a hard per-channel budget, with priorities and delays per message.',
      uk: 'Відправлення третій стороні під жорсткий бюджет на канал, з priority і delay на повідомлення.',
    },
    answers: { message: 'work', history: 'no', control: 'heavy', consumers: 'one-of-n', ordering: 'none', failure: 'duplicate', throughput: 'thousands', ops: 'minimal' },
    expectedTop: 'bullmq',
    taskNote: { en: '≈ Task 1 in this guide', uk: '≈ Задача 1 у цьому гайді' },
  },
  {
    id: 'audit-stream',
    name: { en: 'Audit / analytics stream', uk: 'Аудит / аналітичний потік' },
    blurb: {
      en: 'Every event kept, several teams read independently, and last month must be replayable.',
      uk: 'Кожна подія зберігається, кілька команд читають незалежно, минулий місяць має відтворюватися.',
    },
    answers: { message: 'event', history: 'full', control: 'none', consumers: 'many-evolving', ordering: 'per-key', failure: 'loss', throughput: 'hundred-k', ops: 'polyglot' },
    expectedTop: 'kafka',
    taskNote: { en: '≈ Task 2 in this guide', uk: '≈ Задача 2 у цьому гайді' },
  },
  {
    id: 'reservation',
    name: { en: 'Exactly-one reservation', uk: 'Exactly-one бронювання' },
    blurb: {
      en: 'A slot, a seat, a ledger row: two must never win it, whatever the transport promises.',
      uk: 'Слот, місце, рядок ledger-а: двоє не мають виграти його ніколи, хай що обіцяє транспорт.',
    },
    answers: { message: 'row', history: 'no', control: 'none', consumers: 'one-of-n', ordering: 'none', failure: 'both', throughput: 'tens', ops: 'minimal' },
    expectedTop: 'pg-redis',
    taskNote: { en: '≈ Task 3 in this guide', uk: '≈ Задача 3 у цьому гайді' },
  },
  {
    id: 'routing-fan-in',
    name: { en: 'Routed jobs, polyglot teams', uk: 'Routing job-ів, polyglot-команди' },
    blurb: {
      en: 'Work fans out by topic to services in several languages; losing a job is the expensive error.',
      uk: 'Робота розходиться за topic до сервісів різними мовами; втратити job — дорога помилка.',
    },
    answers: { message: 'work', history: 'no', control: 'some', consumers: 'few-fixed', ordering: 'none', failure: 'loss', throughput: 'thousands', ops: 'polyglot' },
    expectedTop: 'rabbitmq',
  },
  {
    id: 'long-running',
    name: { en: 'Long-running orchestration', uk: 'Довготривала оркестрація' },
    blurb: {
      en: 'A multi-step process with waits, retries and compensation — alive for days, must survive restarts.',
      uk: 'Багатокроковий процес із очікуваннями, retries і компенсаціями — живе днями, мусить пережити рестарти.',
    },
    answers: { message: 'process', history: 'no', control: 'heavy', consumers: 'one-of-n', ordering: 'none', failure: 'both', throughput: 'tens', ops: 'broker-ok' },
    expectedTop: 'temporal',
  },
  {
    id: 'derived-sync',
    name: { en: 'Derived-store sync', uk: 'Синхронізація derived-сховища' },
    blurb: {
      en: 'Rows are the source of truth; a search index / cache must follow them reliably.',
      uk: 'Рядки — source of truth; пошуковий індекс / кеш має надійно йти за ними.',
    },
    answers: { message: 'row', history: 'no', control: 'none', consumers: 'few-fixed', ordering: 'per-key', failure: 'loss', throughput: 'thousands', ops: 'minimal' },
    expectedTop: 'pg-redis',
    taskNote: { en: '≈ Task 4 in this guide', uk: '≈ Задача 4 у цьому гайді' },
  },
  {
    id: 'recent-feed',
    name: { en: 'Recent-window feed', uk: 'Стрічка нещодавнього вікна' },
    blurb: {
      en: 'A live activity feed a few readers tail, replayable for the last hours — on the Redis you run.',
      uk: 'Живий activity-потік, який читають кілька споживачів, з replay останніх годин — на наявному Redis.',
    },
    answers: { message: 'event', history: 'window', control: 'none', consumers: 'few-fixed', ordering: 'per-key', failure: 'duplicate', throughput: 'thousands', ops: 'minimal' },
    expectedTop: 'redis-streams',
  },
  {
    id: 'polyglot-events',
    name: { en: 'Polyglot event mesh, low ops', uk: 'Polyglot event mesh, малий ops' },
    blurb: {
      en: 'Many small services in several languages exchange events with light replay — one tiny component.',
      uk: 'Багато малих сервісів різними мовами обмінюються подіями з легким replay — один крихітний компонент.',
    },
    answers: { message: 'event', history: 'window', control: 'some', consumers: 'many-evolving', ordering: 'per-key', failure: 'duplicate', throughput: 'thousands', ops: 'polyglot' },
    expectedTop: 'nats-jetstream',
  },
  {
    id: 'cloud-events',
    name: { en: 'Cloud-native event fan-out', uk: 'Cloud-native fan-out подій' },
    blurb: {
      en: 'High-volume product events fan out to a few managed sinks on AWS/GCP — duplicates deduped downstream, zero servers to run.',
      uk: 'Великий потік продуктових подій розходиться до кількох managed-споживачів на AWS/GCP — дублі знімаються нижче, нуль серверів в утриманні.',
    },
    answers: { message: 'event', history: 'no', control: 'none', consumers: 'few-fixed', ordering: 'none', failure: 'duplicate', throughput: 'hundred-k', ops: 'cloud' },
    expectedTop: 'cloud-managed',
  },
];

// ── Deep-link codec (#/decide?msg=work&hist=full&…) — human-readable, garbage-tolerant ─────────────
const QUERY_KEY: Record<QuestionId, string> = {
  message: 'msg',
  history: 'hist',
  control: 'ctl',
  consumers: 'who',
  ordering: 'ord',
  failure: 'fail',
  throughput: 'tput',
  ops: 'ops',
};

/** Encode answers as a stable, human-readable query string (question order; unanswered omitted). */
export function encodeAnswers(a: Answers): string {
  const parts: string[] = [];
  for (const qid of QUESTION_ORDER) {
    const opt = optionFor(qid, a);
    if (opt) parts.push(`${QUERY_KEY[qid]}=${opt.id}`);
  }
  return parts.join('&');
}

/** Decode a query string back into validated answers. Unknown keys/values are ignored (never throws). */
export function decodeAnswers(query: string | undefined): Answers {
  const out: Answers = {};
  if (!query) return out;
  const byShort = new Map(Object.entries(QUERY_KEY).map(([qid, short]) => [short, qid as QuestionId]));
  for (const pair of query.split('&')) {
    const [k, v] = pair.split('=');
    if (!k || !v) continue;
    const qid = byShort.get(k);
    if (!qid) continue;
    const q = QUESTIONS.find((x) => x.id === qid);
    if (q?.options.some((o) => o.id === v)) out[qid] = v;
  }
  return out;
}

// re-exports for consumers (sim, picker config, tests)
export { ALL_TRANSPORTS, CAP_AXES };
export type { CapAxisId, TransportKey, TransportProfile };
