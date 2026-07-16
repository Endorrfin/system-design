import type { Level, Localized, Module, Section } from './types';
import { m3 } from './modules/m3-broadcast-model';
import { m4 } from './modules/m4-broadcast-pipeline';
import { m5 } from './modules/m5-broadcast-failures';

/*
 * concepts.ts — the thin aggregator (SSOT entry point, standard §4.4).
 * Authored modules live in ./modules/*; unauthored modules are typed stubs created by `stub()`
 * so the whole curriculum is navigable from day one (the sidebar shows the full map; a stub
 * page renders the roadmap note). Content is edited ONLY here and in ./modules/*.
 */

// ── Sections (the four tasks + context + tooling) ────────────────────────────────────────────────
export const sections: Section[] = [
  {
    id: 's0-context',
    roman: 'I',
    title: { en: 'Platform & method', uk: 'Платформа і метод' },
    accent: 'var(--c-query)',
  },
  {
    id: 's1-broadcasting',
    roman: 'II',
    title: { en: 'Task 1 · Smart Broadcasting', uk: 'Задача 1 · Smart Broadcasting' },
    accent: 'var(--accent)',
  },
  {
    id: 's2-event-log',
    roman: 'III',
    title: { en: 'Task 2 · AI QC on an event log', uk: 'Задача 2 · AI QC на лозі подій' },
    accent: 'var(--c-dist)',
  },
  {
    id: 's3-booking',
    roman: 'IV',
    title: { en: 'Task 3 · Slot booking on ACID', uk: 'Задача 3 · Бронювання слотів на ACID' },
    accent: 'var(--c-commit)',
  },
  {
    id: 's4-history',
    roman: 'V',
    title: { en: 'Task 4 · Search over 2 years of dialogs', uk: 'Задача 4 · Пошук по 2 рокам діалогів' },
    accent: 'var(--c-analytics)',
  },
  {
    id: 's5-tooling',
    roman: 'VI',
    title: { en: 'Feel the tools', uk: 'Інструменти на дотик' },
    accent: 'var(--c-storage)',
  },
];

// ── Stub factory for not-yet-authored modules (navigable skeleton) ───────────────────────────────
type StubSpec = {
  id: string;
  num: number;
  section: string;
  order: number;
  level: Level;
  signature?: boolean;
  title: Localized;
  tagline: Localized;
  mentalModel: Localized;
  readMins: number;
  seeAlso?: string[];
};

function stub(spec: StubSpec): Module {
  return {
    ...spec,
    topics: [],
    keyPoints: [],
    pitfalls: [],
    seeAlso: spec.seeAlso ?? [],
    sources: [],
  };
}

// ── The full module map (3 authored + 11 stubs, per CURRICULUM.md) ───────────────────────────────
export const modules: Module[] = [
  stub({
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
    mentalModel: {
      en: 'One inbound pipeline, one source of truth, many channels — every later task is a satellite of this core.',
      uk: 'Один inbound-пайплайн, один source of truth, багато каналів — кожна наступна задача є супутником цього ядра.',
    },
    readMins: 8,
    seeAlso: ['m2-method'],
  }),
  stub({
    id: 'm2-method',
    num: 2,
    section: 's0-context',
    order: 2,
    level: 'beginner',
    title: { en: 'The skeleton method', uk: 'Метод-скелет' },
    tagline: {
      en: 'Requirements → entities → schema → data flow → deep dive → failures/scale → trade-offs: the walk every task follows.',
      uk: 'Вимоги → сутності → схема → потік даних → deep dive → відмови/масштаб → trade-offs: маршрут кожної задачі.',
    },
    mentalModel: {
      en: 'A system-design answer is a guided walk through constraints — the skeleton keeps you from touring components instead.',
      uk: 'Відповідь у system design — це проведена екскурсія обмеженнями; скелет не дає зʼїхати в екскурсію компонентами.',
    },
    readMins: 7,
    seeAlso: ['m1-platform-context', 'm3-broadcast-model'],
  }),
  m3,
  m4,
  m5,
  stub({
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
    mentalModel: {
      en: 'A queue destroys what it delivers; a log remembers — when several readers need the same history at their own pace, you need memory, not delivery.',
      uk: 'Черга знищує те, що доставила; лог памʼятає — коли кільком читачам потрібна та сама історія у власному темпі, потрібна памʼять, а не доставка.',
    },
    readMins: 12,
    seeAlso: ['m5-broadcast-failures', 'm7-consumers-replay'],
  }),
  stub({
    id: 'm7-consumers-replay',
    num: 7,
    section: 's2-event-log',
    order: 2,
    level: 'senior',
    signature: true,
    title: { en: 'Partitions, consumer groups & 30-day replay', uk: 'Партиції, consumer groups і replay за 30 днів' },
    tagline: {
      en: 'Ordering per dialog via partition keys, four groups with independent offsets, and re-scoring a month without stopping live.',
      uk: 'Порядок у межах діалогу через ключ партиції, чотири групи з незалежними offsets і перерахунок місяця без зупинки live.',
    },
    mentalModel: {
      en: 'Offsets are bookmarks, not receipts: every group reads the same book at its own page — replay is just moving your bookmark back.',
      uk: 'Offsets — це закладки, а не квитанції: кожна група читає ту саму книжку на своїй сторінці — replay це лише пересунути закладку назад.',
    },
    readMins: 15,
    seeAlso: ['m6-event-log', 'm8-llm-pipeline'],
  }),
  stub({
    id: 'm8-llm-pipeline',
    num: 8,
    section: 's2-event-log',
    order: 3,
    level: 'senior',
    title: { en: 'The QC pipeline: LLM budget & backpressure', uk: 'QC-пайплайн: бюджет LLM і backpressure' },
    tagline: {
      en: '100% of dialogs scored within 15 min on a capped budget: cheap-model triage, batching, and lag as a feature.',
      uk: '100% діалогів оцінено за 15 хв на обмеженому бюджеті: тріаж дешевою моделлю, батчінг і лаг як фіча.',
    },
    mentalModel: {
      en: 'An offline consumer’s superpower is falling behind on purpose — the log absorbs bursts so the LLM never has to.',
      uk: 'Суперсила офлайн-споживача — свідомо відставати: лог поглинає сплески, щоб LLM не мусив.',
    },
    readMins: 13,
    seeAlso: ['m7-consumers-replay'],
  }),
  stub({
    id: 'm9-booking-concurrency',
    num: 9,
    section: 's3-booking',
    order: 1,
    level: 'middle',
    signature: true,
    title: { en: 'One slot, one buyer: concurrency on ACID', uk: 'Один слот — один покупець: конкурентність на ACID' },
    tagline: {
      en: 'Dozens of buyers hit Saturday 12:00 at once. A unique constraint beats them all — no Kafka required.',
      uk: 'Десятки покупців одночасно тиснуть на суботу 12:00. Unique constraint перемагає всіх — без жодної Kafka.',
    },
    mentalModel: {
      en: 'Under contention, truth must live in one place that can say "no" atomically — that place is a constraint, not a check in code.',
      uk: 'Під конкуренцією істина має жити в одному місці, здатному атомарно сказати «ні», — це constraint, а не перевірка в коді.',
    },
    readMins: 12,
    seeAlso: ['m10-booking-holds', 'm13-transport-matrix'],
  }),
  stub({
    id: 'm10-booking-holds',
    num: 10,
    section: 's3-booking',
    order: 2,
    level: 'middle',
    title: { en: 'Holds, reminders & deliberate simplicity', uk: 'Hold’и, нагадування і свідома простота' },
    tagline: {
      en: 'A 5-minute hold with auto-expire, reminders through Task A’s outbound, and why this system stays monolith-simple.',
      uk: 'Hold на 5 хвилин з auto-expire, нагадування через outbound задачі A — і чому ця система лишається простою.',
    },
    mentalModel: {
      en: 'Scale is a property of numbers, not of importance: 60k bookings/day is small — designing it big is the failure mode.',
      uk: 'Масштаб — властивість чисел, а не важливості: 60 тис. броней/день — це мало; спроєктувати «по-великому» і є відмовою.',
    },
    readMins: 11,
    seeAlso: ['m9-booking-concurrency'],
  }),
  stub({
    id: 'm11-history-derived',
    num: 11,
    section: 's4-history',
    order: 1,
    level: 'senior',
    title: { en: 'Source of truth vs derived search store', uk: 'Source of truth проти похідного пошукового сховища' },
    tagline: {
      en: 'PG full-text has a ceiling; OpenSearch is a rebuildable projection — billions of messages, facets, two languages.',
      uk: 'У повнотексту PG є стеля; OpenSearch — відбудовувана проєкція: мільярди повідомлень, фасети, дві мови.',
    },
    mentalModel: {
      en: 'A search index is a cache with a query language: losing it is downtime for search, never data loss — design it disposable.',
      uk: 'Пошуковий index — це кеш із мовою запитів: його втрата — це downtime пошуку, ніколи не втрата даних; проєктуйте його одноразовим.',
    },
    readMins: 14,
    seeAlso: ['m12-history-sync-gdpr', 'm13-transport-matrix'],
  }),
  stub({
    id: 'm12-history-sync-gdpr',
    num: 12,
    section: 's4-history',
    order: 2,
    level: 'senior',
    signature: true,
    title: { en: 'Outbox sync, tiering, exports & GDPR-delete', uk: 'Outbox-синк, tiering, експорти і GDPR-delete' },
    tagline: {
      en: 'Reliable PG→index sync, hot/warm/cold by age, 500k-row exports as jobs, and erasing a person from every layer.',
      uk: 'Надійний синк PG→index, hot/warm/cold за віком, експорти на 500 тис. рядків як jobs і стирання людини з усіх шарів.',
    },
    mentalModel: {
      en: 'Deletion is a workflow, not a DELETE: it must visit every projection the data ever reached — truth, index, exports, archives.',
      uk: 'Видалення — це workflow, а не DELETE: воно мусить відвідати кожну проєкцію, куди дані колись дійшли, — істину, index, експорти, архіви.',
    },
    readMins: 15,
    seeAlso: ['m11-history-derived'],
  }),
  stub({
    id: 'm13-transport-matrix',
    num: 13,
    section: 's5-tooling',
    order: 1,
    level: 'middle',
    title: { en: 'Queue vs broker vs log: the decision matrix', uk: 'Черга проти брокера проти логу: матриця рішень' },
    tagline: {
      en: 'BullMQ, RabbitMQ, Kafka, plain PG+Redis — one table of "when which is honest", distilled from all four tasks.',
      uk: 'BullMQ, RabbitMQ, Kafka, чистий PG+Redis — одна таблиця «коли що чесно», дистильована з чотирьох задач.',
    },
    mentalModel: {
      en: 'Ask what the message IS: work to finish → queue; event that happened → log; row that must not conflict → database.',
      uk: 'Спитай, чим Є повідомлення: робота, яку треба завершити, → черга; подія, що сталася, → лог; рядок без конфліктів → база.',
    },
    readMins: 10,
    seeAlso: ['m5-broadcast-failures', 'm6-event-log', 'm9-booking-concurrency', 'm14-playground'],
  }),
  stub({
    id: 'm14-playground',
    num: 14,
    section: 's5-tooling',
    order: 2,
    level: 'middle',
    title: { en: 'The playground handbook', uk: 'Хендбук playground’а' },
    tagline: {
      en: 'docker-compose stands for BullMQ, RabbitMQ, Kafka, PG+Redis and PG+OpenSearch+S3 — what to run and what to feel.',
      uk: 'docker-compose стенди для BullMQ, RabbitMQ, Kafka, PG+Redis і PG+OpenSearch+S3 — що запускати і що відчути.',
    },
    mentalModel: {
      en: 'You do not understand a broker until you have killed its consumer mid-batch and watched what happens — the stands exist for that.',
      uk: 'Ти не розумієш брокер, доки не вбив його consumer посеред батча і не подивився, що станеться, — стенди існують саме для цього.',
    },
    readMins: 9,
    seeAlso: ['m13-transport-matrix'],
  }),
];

// ── Lookups ──────────────────────────────────────────────────────────────────────────────────────
const moduleById = new Map(modules.map((m) => [m.id, m]));
const sectionById = new Map(sections.map((s) => [s.id, s]));

export function getModule(id: string): Module | undefined {
  return moduleById.get(id);
}
export function getSection(id: string): Section | undefined {
  return sectionById.get(id);
}
export function modulesBySection(sectionId: string): Module[] {
  return modules.filter((m) => m.section === sectionId).sort((a, b) => a.order - b.order);
}
/** Previous / next module in global order (by `num`) — for the module page prev/next nav. */
export function adjacentModules(id: string): { prev?: Module; next?: Module } {
  const ordered = [...modules].sort((a, b) => a.num - b.num);
  const i = ordered.findIndex((m) => m.id === id);
  if (i === -1) return {};
  return { prev: ordered[i - 1], next: ordered[i + 1] };
}
/** A module counts as authored once it carries topics. */
export function isAuthored(id: string): boolean {
  return (moduleById.get(id)?.topics.length ?? 0) > 0;
}
