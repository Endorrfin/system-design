/*
 * transportPicker.ts — the ★ M13 Transport Picker: the guide's four tasks resolving on the shared
 * compass brain. // CHANGED (s7): refactored from the s6 hand-tuned delta engine onto the profile SSOT
 * (data/transportProfiles.ts) + the shared engine (lib/transportCompass.ts). TRANSPORT-COMPASS-SPEC §2b:
 * two tools, one brain — the PICKER teaches the method on THIS platform (core four candidates, the four
 * tasks as presets, step-reveal, hard disqualifiers); the general 8-candidate Transport COMPASS with the
 * full verdict lives at #/decide.
 *
 * What s6 proved still holds and is asserted by scripts/test-transport-picker.ts: the four tasks land
 * on the transports they actually chose (BullMQ / Kafka / PG+Redis / PG+Redis, plus the RabbitMQ-shaped
 * routing preset), "a row" rules out every broker at the very first question, "the full history" rules
 * out both queues, ruled-out candidates sink below in-the-running ones, and everything replays
 * byte-identically.
 */
import type { Localized } from '../data/types';
import { CORE_TRANSPORTS, getProfile, type TransportKey } from '../data/transportProfiles';
import {
  createState as createCompassState,
  type Answers,
  type CompassState,
} from './transportCompass';

// The step machine, questions and evaluation are the shared engine's — one brain, two lenses.
export {
  QUESTIONS,
  QUESTION_ORDER,
  answeredCount,
  evaluate,
  isComplete,
  runToEnd,
  step,
  topKey,
} from './transportCompass';
export type { Answers, CompassState, QuestionId, RankedTransport } from './transportCompass';
export { CORE_TRANSPORTS, getProfile };
export type { TransportKey };

/** M13 picker state: the shared engine bound to the four transports this platform actually runs. */
export function createState(answers: Answers): CompassState {
  return createCompassState(answers, CORE_TRANSPORTS);
}

// ── Scenarios (presets) — the guide's four tasks + one RabbitMQ-shaped job ─────────────────────────
export type Scenario = {
  id: string;
  name: Localized;
  blurb: Localized;
  answers: Answers;
  expectedTop: TransportKey;
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'task1-broadcast',
    name: { en: 'Task 1 · Smart Broadcasting', uk: 'Задача 1 · Smart Broadcasting' },
    blurb: {
      en: '500k sends under hard channel rate-limits, priorities for OTP, resume after a crash. A unit of work to finish once.',
      uk: '500k відправлень під жорсткими rate-limit каналів, priority для OTP, відновлення після падіння. Одиниця роботи, яку треба завершити раз.',
    },
    answers: {
      message: 'work',
      history: 'no',
      control: 'heavy',
      consumers: 'one-of-n',
      ordering: 'none',
      failure: 'duplicate',
      throughput: 'thousands',
      ops: 'minimal',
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
    answers: {
      message: 'event',
      history: 'full',
      control: 'none',
      consumers: 'many-evolving',
      ordering: 'per-key',
      failure: 'loss',
      throughput: 'hundred-k',
      ops: 'polyglot',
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
    answers: {
      message: 'row',
      history: 'no',
      control: 'none',
      consumers: 'one-of-n',
      ordering: 'none',
      failure: 'both',
      throughput: 'tens',
      ops: 'minimal',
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
    answers: {
      message: 'work',
      history: 'no',
      control: 'heavy',
      consumers: 'few-fixed',
      ordering: 'none',
      failure: 'loss',
      throughput: 'thousands',
      ops: 'polyglot',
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
    answers: {
      message: 'row',
      history: 'no',
      control: 'none',
      consumers: 'few-fixed',
      ordering: 'per-key',
      failure: 'loss',
      throughput: 'thousands',
      ops: 'minimal',
    },
    expectedTop: 'pg-redis',
  },
];

export const DEFAULT_ANSWERS: Answers = SCENARIOS[0].answers;
