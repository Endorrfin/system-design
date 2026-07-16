/*
 * transportPicker.ts — pure, deterministic engine behind the ★ transport-picker sim (M13, #/decide).
 *
 * The whole guide's thesis in one machine: the transport follows the MEANING of the message, not
 * fashion. Answer a handful of requirement questions and the engine ranks four honest candidates —
 * plain PostgreSQL+Redis (no broker), BullMQ (a Redis-backed work queue), RabbitMQ (a message broker)
 * and Kafka (an event log) — by scoring one requirement AXIS at a time. Some axes don't just add or
 * subtract points, they DISQUALIFY: "the message is a row that must not conflict" rules out every
 * broker (correctness lives in the database), and "you must replay history later" rules out both
 * queues (a queue destroys on ack). Watching a candidate get crossed off is the lesson.
 *
 * No randomness: axes apply in a fixed order, every delta is a constant, so a given Requirements object
 * always produces the same ranking, and `step()` replays byte-identically (golden-testable in
 * scripts/test-transport-picker.ts, reduced-motion friendly — the sim can be stepped by hand).
 *
 * The four canonical scenarios are the guide's four tasks; the engine is tuned so each lands on the
 * transport that task actually chose (Task 1 → BullMQ, Task 2 → Kafka, Task 3 → PG+Redis, Task 4 →
 * PG+Redis as the source of truth). A fifth "complex routing / polyglot" preset lands on RabbitMQ so
 * every candidate wins at least once.
 */
import type { Localized } from '../data/types';

// ── Candidates ────────────────────────────────────────────────────────────────
export type Transport = 'pg-redis' | 'bullmq' | 'rabbitmq' | 'kafka';

export const TRANSPORTS: Transport[] = ['pg-redis', 'bullmq', 'rabbitmq', 'kafka'];

/** Short display label + the shape it belongs to + a token hint for the engine chip. */
export const TRANSPORT_META: Record<Transport, { label: string; shape: Localized; token: string }> = {
  'pg-redis': {
    label: 'PostgreSQL + Redis',
    shape: { en: 'no broker — a database', uk: 'без брокера — база даних' },
    token: 'var(--e-postgres)',
  },
  bullmq: {
    label: 'BullMQ',
    shape: { en: 'a work queue on Redis', uk: 'work queue на Redis' },
    token: 'var(--e-bullmq)',
  },
  rabbitmq: {
    label: 'RabbitMQ',
    shape: { en: 'a message broker', uk: 'message broker' },
    token: 'var(--e-rabbitmq)',
  },
  kafka: {
    label: 'Kafka',
    shape: { en: 'an event log', uk: 'лог подій' },
    token: 'var(--e-kafka)',
  },
};

// ── Requirement axes (the questions) ────────────────────────────────────────────
export type MessageKind = 'work' | 'event' | 'row';
export type Consumers = 'one-of-n' | 'few-fixed' | 'many-evolving';
export type Ordering = 'none' | 'per-key' | 'strict-global';
export type WorseError = 'loss' | 'duplicate';
export type Scale = 'low' | 'high' | 'very-high';
export type Stack = 'node-redis' | 'polyglot' | 'have-kafka';

export type Requirements = {
  /** What IS the message? work to finish once · an event that happened · a row that must not conflict. */
  messageIs: MessageKind;
  /** Must you re-read the history later (replay a window to new/repaired consumers)? */
  replay: boolean;
  /** Do you need per-message delay / priority / rate-limit (a queue superpower)? */
  perMessageControl: boolean;
  /** Who reads it? one worker of a pool · a few fixed readers · many independent, possibly-future readers. */
  consumers: Consumers;
  /** Ordering guarantee the design needs. */
  ordering: Ordering;
  /** Which is the expensive error — losing a message, or delivering it twice? */
  worseError: WorseError;
  /** Sustained throughput. low ≈ tens/s · high ≈ thousands/s · very-high ≈ 100k+/s. */
  scale: Scale;
  /** What you already operate — the honest ops cost of a new component. */
  stack: Stack;
};

export type AxisId =
  | 'message-is'
  | 'replay'
  | 'per-message-control'
  | 'consumers'
  | 'scale'
  | 'ordering'
  | 'reliability'
  | 'stack';

/** Fixed application order — most decisive first, so the elimination reads as a lesson. */
export const AXES: AxisId[] = [
  'message-is',
  'replay',
  'per-message-control',
  'consumers',
  'scale',
  'ordering',
  'reliability',
  'stack',
];

export const AXIS_QUESTION: Record<AxisId, Localized> = {
  'message-is': { en: 'What is the message?', uk: 'Чим є повідомлення?' },
  replay: { en: 'Must you replay history later?', uk: 'Чи треба replay історії потім?' },
  'per-message-control': {
    en: 'Need per-message delay / priority / rate-limit?',
    uk: 'Потрібні per-message delay / priority / rate-limit?',
  },
  consumers: { en: 'Who reads it?', uk: 'Хто це читає?' },
  scale: { en: 'Sustained throughput?', uk: 'Стала пропускна здатність?' },
  ordering: { en: 'Ordering guarantee?', uk: 'Гарантія порядку?' },
  reliability: { en: 'Which error is worse?', uk: 'Яка помилка гірша?' },
  stack: { en: 'What do you already run?', uk: 'Що вже працює у вас?' },
};

// ── Contribution model ──────────────────────────────────────────────────────────
export type Contribution = { delta: number; text: Localized; eliminates?: boolean };
type AxisResult = Partial<Record<Transport, Contribution>>;

const L = (en: string, uk: string): Localized => ({ en, uk });

/**
 * The rules. Each axis returns, per transport, a scored reason (or nothing when the axis is silent for
 * that transport). `eliminates` is a hard disqualifier — the point the candidate is ruled out.
 * Every delta is a constant: this function is pure and total.
 */
function axisContribution(axis: AxisId, r: Requirements): AxisResult {
  switch (axis) {
    case 'message-is':
      if (r.messageIs === 'work')
        return {
          bullmq: { delta: 3, text: L('a job to run once by one worker IS a work queue', 'робота, яку раз виконує один worker, — це і є work queue') },
          rabbitmq: { delta: 3, text: L('competing consumers finish each job exactly once', 'competing consumers завершують кожен job рівно раз') },
          'pg-redis': { delta: 1, text: L('a job table + SKIP LOCKED is enough at small scale', 'таблиця job + SKIP LOCKED достатня на малих обсягах') },
          kafka: { delta: -3, text: L('a log’s native shape is not a work queue — no per-message priority or delay (queue semantics are a newer add-on, KIP-932)', 'рідна форма логу — не work queue: немає per-message priority чи delay (queue-семантика — новіший додаток, KIP-932)') },
        };
      if (r.messageIs === 'event')
        return {
          kafka: { delta: 3, text: L('a retained, replayable, ordered event — a log', 'збережена, replay-придатна, впорядкована подія — лог') },
          rabbitmq: { delta: 1, text: L('pub/sub via a fanout/topic exchange — but it forgets after ack', 'pub/sub через fanout/topic exchange — але забуває після ack') },
          bullmq: { delta: -1, text: L('a queue consumes on ack; it is not built to retain event history', 'черга споживає на ack; не створена тримати історію подій') },
          'pg-redis': { delta: 0, text: L('an events table works at low volume; it will not fan out like a log', 'таблиця подій працює на малих обсягах; не зробить fan-out як лог') },
        };
      // row
      return {
        'pg-redis': { delta: 4, text: L('one row, one owner — a UNIQUE constraint / transaction decides atomically; Redis for the hot cache & hold TTL', 'один рядок, один власник — UNIQUE / транзакція вирішують атомарно; Redis для гарячого кешу й hold TTL') },
        bullmq: { delta: 0, eliminates: true, text: L('this is not a message — it is a row; correctness lives in the database, not a transport', 'це не повідомлення, це рядок; коректність — у базі, не в транспорті') },
        rabbitmq: { delta: 0, eliminates: true, text: L('a broker cannot enforce "one slot, one buyer" — only a constraint / lock can', 'брокер не гарантує «один слот, один покупець» — лише constraint / lock') },
        kafka: { delta: 0, eliminates: true, text: L('a log records that it happened; it cannot prevent the conflict from happening', 'лог фіксує, що сталося; він не завадить конфлікту статися') },
      };

    case 'replay':
      if (!r.replay) return {};
      return {
        kafka: { delta: 3, text: L('seek an offset back — retention IS the replay window', 'перемотати offset назад — retention І Є вікном replay') },
        'pg-redis': { delta: 1, text: L('you can re-query a table, but that is not a streaming replay to N consumers', 'можна перечитати таблицю, але це не стрімінговий replay до N consumers') },
        bullmq: { delta: 0, eliminates: true, text: L('a queue destroys on ack — no going back; replay is impossible without a second store', 'черга знищує на ack — назад не можна; replay неможливий без другого сховища') },
        rabbitmq: { delta: 0, eliminates: true, text: L('once a bound queue acks, the message is gone — a fanout still cannot replay last week', 'щойно привʼязана черга зробила ack — повідомлення зникло; fanout теж не replay-не минулий тиждень') },
      };

    case 'per-message-control':
      if (!r.perMessageControl) return {};
      return {
        bullmq: { delta: 3, text: L('delayed jobs, priorities and a built-in rate limiter — per message, out of the box', 'delayed jobs, priorities і вбудований rate limiter — per message, з коробки') },
        rabbitmq: { delta: 2, text: L('priorities natively; delays via the delayed-message plugin; rate-limit app-side via prefetch', 'priorities нативно; delay через delayed-message plugin; rate-limit на боці застосунку через prefetch') },
        'pg-redis': { delta: 1, text: L('a due_at column + a poller gives delay & priority yourself — fine at low scale', 'колонка due_at + poller дають delay і priority самотужки — ок на малих обсягах') },
        kafka: { delta: -3, text: L('no per-message delay or priority — a log delivers in offset order, full stop', 'жодних per-message delay чи priority — лог видає в порядку offset, крапка') },
      };

    case 'consumers':
      if (r.consumers === 'one-of-n')
        return {
          bullmq: { delta: 2, text: L('competing consumers: each message to exactly one worker', 'competing consumers: кожне повідомлення рівно одному worker') },
          rabbitmq: { delta: 2, text: L('competing consumers with prefetch — the classic work-sharing model', 'competing consumers з prefetch — класична модель розподілу роботи') },
          'pg-redis': { delta: 1, text: L('SELECT … FOR UPDATE SKIP LOCKED turns a table into a competing-consumer queue', 'SELECT … FOR UPDATE SKIP LOCKED робить із таблиці чергу competing-consumer') },
          kafka: { delta: 0, text: L('a consumer group balances by partition, not by message — coarser', 'consumer group балансує по партиціях, не по повідомленнях — грубіше') },
        };
      if (r.consumers === 'few-fixed')
        return {
          kafka: { delta: 2, text: L('a consumer group each; add one without touching the producer', 'по consumer group на кожного; додати без змін producer') },
          rabbitmq: { delta: 1, text: L('a fanout/topic exchange broadcasts to bound queues', 'fanout/topic exchange робить broadcast у привʼязані черги') },
          bullmq: { delta: -1, text: L('you would copy the message into N queues — the producer now knows every reader', 'довелось би копіювати в N черг — producer тепер знає кожного читача') },
        };
      // many-evolving
      return {
        kafka: { delta: 3, text: L('N consumer groups over one retained copy; a new reader is a group id, not a producer change', 'N consumer groups над однією retained-копією; новий читач — це group id, а не зміна producer') },
        'pg-redis': { delta: -1, text: L('a table does not fan a live stream out to many independent readers', 'таблиця не роздає живий потік багатьом незалежним читачам') },
        rabbitmq: { delta: -1, text: L('fanout broadcasts but forgets; a new reader is a new binding + queue, and no replay', 'fanout робить broadcast, але забуває; новий читач — нові binding + черга, і без replay') },
        bullmq: { delta: -2, text: L('copying to N queues couples the producer to every consumer — the anti-pattern', 'копіювання в N черг звʼязує producer з кожним consumer — анти-патерн') },
      };

    case 'scale':
      if (r.scale === 'low')
        return {
          'pg-redis': { delta: 2, text: L('at tens/s a table + Redis is plenty; a broker is undifferentiated ops', 'на десятках/с таблиця + Redis з головою; брокер — зайвий ops') },
        };
      if (r.scale === 'high')
        return {
          bullmq: { delta: 1, text: L('thousands/s is comfortable on Redis', 'тисячі/с комфортні на Redis') },
          rabbitmq: { delta: 1, text: L('thousands/s is well within a broker', 'тисячі/с — у межах брокера') },
          kafka: { delta: 1, text: L('thousands/s barely warms a log up', 'тисячі/с ледь розігрівають лог') },
          'pg-redis': { delta: -1, text: L('a database-as-queue strains at thousands/s of churn', 'база-як-черга напружується на тисячах/с обороту') },
        };
      // very-high
      return {
        kafka: { delta: 3, text: L('sequential disk + partitions eat 100k+/s — this is the log home turf', 'послідовний диск + партиції їдять 100k+/с — рідне поле логу') },
        rabbitmq: { delta: -1, text: L('per-message routing tops out far below a log', 'per-message routing упирається значно нижче логу') },
        bullmq: { delta: -1, text: L('Redis memory + per-job overhead caps sustained 100k+/s', 'памʼять Redis + накладні на job обмежують сталі 100k+/с') },
        'pg-redis': { delta: -3, text: L('a database is not a firehose', 'база — не firehose') },
      };

    case 'ordering':
      if (r.ordering === 'none') return {};
      if (r.ordering === 'per-key')
        return {
          kafka: { delta: 2, text: L('total order within a partition; key→partition keeps an entity’s events in sequence', 'повний порядок у межах партиції; key→partition тримає події сутності в послідовності') },
          'pg-redis': { delta: 1, text: L('ORDER BY, or a per-key lock, gives you per-entity order', 'ORDER BY або per-key lock дають порядок на сутність') },
          rabbitmq: { delta: 0, text: L('order holds on a single queue — but is lost under competing consumers / requeue', 'порядок тримається на одній черзі — але губиться під competing consumers / requeue') },
        };
      // strict-global — a red flag: it fights every scaling model
      return {
        'pg-redis': { delta: 1, text: L('a single writer / sequence gives one global order — at the cost of parallelism', 'один writer / sequence дає один глобальний порядок — ціною паралелізму') },
        kafka: { delta: -1, text: L('global order needs one partition — which kills parallelism; usually the requirement is wrong', 'глобальний порядок вимагає однієї партиції — що вбиває паралелізм; зазвичай вимога хибна') },
        rabbitmq: { delta: -1, text: L('a strict global order fights the broker’s whole scaling model', 'строгий глобальний порядок воює з усією моделлю масштабування брокера') },
        bullmq: { delta: -1, text: L('concurrent workers cannot preserve one global order', 'конкурентні workers не збережуть один глобальний порядок') },
      };

    case 'reliability':
      if (r.worseError === 'loss')
        return {
          kafka: { delta: 1, text: L('durable, replicated, at-least-once — pair with idempotent consumers', 'довговічний, репл/ікований, at-least-once — у парі з ідемпотентними consumers') },
          rabbitmq: { delta: 1, text: L('quorum queues + publisher confirms make loss hard', 'quorum queues + publisher confirms роблять втрату складною') },
          'pg-redis': { delta: 1, text: L('a committed row does not vanish', 'закомічений рядок не зникає') },
          bullmq: { delta: 0, text: L('Redis persistence is weaker — fine if the source of truth is elsewhere', 'персистентність Redis слабша — ок, якщо source of truth деінде') },
        };
      // duplicate is worse
      return {
        bullmq: { delta: 1, text: L('dedupe by jobId; but the real fix is an idempotent effect', 'dedupe за jobId; та справжній фікс — ідемпотентний ефект') },
        kafka: { delta: 0, text: L('at-least-once means duplicates happen — make the sink idempotent, the transport can’t save you', 'at-least-once означає дублі — робіть sink ідемпотентним, транспорт не врятує') },
      };

    case 'stack':
      if (r.stack === 'node-redis')
        return {
          bullmq: { delta: 2, text: L('a library on the Redis you already run — no new broker to operate', 'бібліотека на Redis, що вже працює — жодного нового брокера в експлуатацію') },
          'pg-redis': { delta: 1, text: L('nothing new to deploy at all', 'взагалі нічого нового деплоїти') },
          rabbitmq: { delta: -1, text: L('a whole broker to run for what BullMQ does in-process', 'цілий брокер заради того, що BullMQ робить у процесі') },
          kafka: { delta: -1, text: L('a cluster to operate for a Node-only shop', 'кластер в експлуатацію для суто Node-команди') },
        };
      if (r.stack === 'polyglot')
        return {
          rabbitmq: { delta: 2, text: L('battle-tested AMQP clients in every language', 'перевірені AMQP-клієнти в кожній мові') },
          kafka: { delta: 1, text: L('first-class clients everywhere too', 'клієнти першого класу теж усюди') },
          bullmq: { delta: -2, text: L('Node-centric; other languages are second-class citizens', 'Node-центричний; інші мови — другосортні') },
        };
      // have-kafka
      return {
        kafka: { delta: 2, text: L('the log is already paid for operationally — reuse it', 'лог уже оплачений операційно — перевикористайте') },
      };
  }
}

// ── State machine ────────────────────────────────────────────────────────────────
export type Candidate = {
  id: Transport;
  score: number;
  reasons: { axis: AxisId; delta: number; text: Localized; eliminates?: boolean }[];
  /** The axis that first ruled this candidate out, or null while it is still in the running. */
  outAt: AxisId | null;
};

export type PickState = {
  /** How many axes have been applied (0 … AXES.length). */
  step: number;
  reqs: Requirements;
  candidates: Candidate[];
  /** The axis applied on the last step (null before the first). */
  lastAxis: AxisId | null;
  /** One-line narration for the ARIA live region. */
  live: Localized;
};

export function createState(reqs: Requirements): PickState {
  return {
    step: 0,
    reqs,
    candidates: TRANSPORTS.map((id) => ({ id, score: 0, reasons: [], outAt: null })),
    lastAxis: null,
    live: { en: 'Requirements set — step through the axes to see the ranking resolve.', uk: 'Вимоги задані — проходьте осі, щоб побачити, як складається рейтинг.' },
  };
}

export function isComplete(s: PickState): boolean {
  return s.step >= AXES.length;
}

function cloneCandidate(c: Candidate): Candidate {
  return { ...c, reasons: c.reasons.slice() };
}

/** Apply the next axis. Pure: next state depends only on `prev` (and its embedded requirements). */
export function step(prev: PickState): PickState {
  if (isComplete(prev)) return prev;
  const axis = AXES[prev.step];
  const contrib = axisContribution(axis, prev.reqs);
  const candidates = prev.candidates.map(cloneCandidate);

  const touched: string[] = [];
  for (const c of candidates) {
    const k = contrib[c.id];
    if (!k) continue;
    c.score += k.delta;
    c.reasons.push({ axis, delta: k.delta, text: k.text, eliminates: k.eliminates });
    if (k.eliminates && c.outAt === null) c.outAt = axis;
    const sign = k.delta > 0 ? `+${k.delta}` : k.delta < 0 ? `${k.delta}` : '±0';
    touched.push(k.eliminates ? `${TRANSPORT_META[c.id].label} ✗` : `${TRANSPORT_META[c.id].label} ${sign}`);
  }

  const qEn = AXIS_QUESTION[axis].en;
  const qUk = AXIS_QUESTION[axis].uk;
  const live: Localized = {
    en: touched.length ? `${qEn} → ${touched.join(' · ')}` : `${qEn} → no effect on any candidate`,
    uk: touched.length ? `${qUk} → ${touched.join(' · ')}` : `${qUk} → без впливу на кандидатів`,
  };

  return { step: prev.step + 1, reqs: prev.reqs, candidates, lastAxis: axis, live };
}

/** Apply all remaining axes (tests / instant "reveal all"). */
export function runToEnd(state: PickState): PickState {
  let s = state;
  while (!isComplete(s)) s = step(s);
  return s;
}

/**
 * Ranking: candidates still in the running come first (highest score wins), ruled-out ones sink to the
 * bottom; ties break by the fixed TRANSPORTS order so the result is deterministic.
 */
export function ranked(s: PickState): Candidate[] {
  const idx = (id: Transport) => TRANSPORTS.indexOf(id);
  return s.candidates.slice().sort((a, b) => {
    const aOut = a.outAt !== null ? 1 : 0;
    const bOut = b.outAt !== null ? 1 : 0;
    if (aOut !== bOut) return aOut - bOut;
    if (b.score !== a.score) return b.score - a.score;
    return idx(a.id) - idx(b.id);
  });
}

/** The current top pick (only meaningful once complete, but defined at every step). */
export function topPick(s: PickState): Transport {
  return ranked(s)[0].id;
}

// ── Scenarios (presets) — the guide's four tasks + one RabbitMQ-shaped job ─────────
export type Scenario = {
  id: string;
  name: Localized;
  blurb: Localized;
  reqs: Requirements;
  expectedTop: Transport;
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'task1-broadcast',
    name: { en: 'Task 1 · Smart Broadcasting', uk: 'Задача 1 · Smart Broadcasting' },
    blurb: {
      en: '500k sends under hard channel rate-limits, priorities for OTP, resume after a crash. A unit of work to finish once.',
      uk: '500k відправлень під жорсткими rate-limit каналів, priority для OTP, відновлення після падіння. Одиниця роботи, яку треба завершити раз.',
    },
    reqs: {
      messageIs: 'work',
      replay: false,
      perMessageControl: true,
      consumers: 'one-of-n',
      ordering: 'none',
      worseError: 'duplicate',
      scale: 'high',
      stack: 'node-redis',
    },
    expectedTop: 'bullmq',
  },
  {
    id: 'task2-qc-log',
    name: { en: 'Task 2 · AI QC event log', uk: 'Задача 2 · Лог подій AI QC' },
    blurb: {
      en: 'One event stream, four independent consumers, a hard 30-day replay clause, peaks to 2000/s. A memory problem.',
      uk: 'Один потік подій, чотири незалежні consumers, тверда вимога 30-денного replay, піки до 2000/с. Проблема памʼяті.',
    },
    reqs: {
      messageIs: 'event',
      replay: true,
      perMessageControl: false,
      consumers: 'many-evolving',
      ordering: 'per-key',
      worseError: 'loss',
      scale: 'very-high',
      stack: 'polyglot',
    },
    expectedTop: 'kafka',
  },
  {
    id: 'task3-booking',
    name: { en: 'Task 3 · Slot booking', uk: 'Задача 3 · Бронювання слотів' },
    blurb: {
      en: 'One hot slot, dozens pressing it at once, double-booking is unacceptable. Tens of requests/s. Not a message — a row.',
      uk: 'Один гарячий слот, десятки тиснуть водночас, подвійне бронювання неприпустиме. Десятки запитів/с. Не повідомлення — рядок.',
    },
    reqs: {
      messageIs: 'row',
      replay: false,
      perMessageControl: false,
      consumers: 'one-of-n',
      ordering: 'none',
      worseError: 'duplicate',
      scale: 'low',
      stack: 'node-redis',
    },
    expectedTop: 'pg-redis',
  },
  {
    id: 'routing-polyglot',
    name: { en: 'Complex routing · polyglot workers', uk: 'Складний routing · polyglot workers' },
    blurb: {
      en: 'Jobs fan out by topic to services written in several languages, with priorities and confirms. Work to finish — but not a Node-only shop.',
      uk: 'Джоби розходяться за topic до сервісів кількома мовами, з priority й confirms. Робота на виконання — але не суто Node-команда.',
    },
    reqs: {
      messageIs: 'work',
      replay: false,
      perMessageControl: true,
      consumers: 'few-fixed',
      ordering: 'none',
      worseError: 'loss',
      scale: 'high',
      stack: 'polyglot',
    },
    expectedTop: 'rabbitmq',
  },
  {
    id: 'task4-history',
    name: { en: 'Task 4 · Dialog history & search', uk: 'Задача 4 · Історія діалогів і пошук' },
    blurb: {
      en: 'Two years of messages, the write path is rows in PostgreSQL (the source of truth). Search is a separate projection, not a transport choice.',
      uk: 'Два роки повідомлень, шлях запису — рядки в PostgreSQL (source of truth). Пошук — окрема проєкція, не вибір транспорту.',
    },
    reqs: {
      messageIs: 'row',
      replay: false,
      perMessageControl: false,
      consumers: 'few-fixed',
      ordering: 'per-key',
      worseError: 'loss',
      scale: 'high',
      stack: 'node-redis',
    },
    expectedTop: 'pg-redis',
  },
];

export const DEFAULT_REQS: Requirements = SCENARIOS[0].reqs;
