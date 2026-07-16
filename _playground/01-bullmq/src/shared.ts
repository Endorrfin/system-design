// Shared constants + tiny helpers for every script in this stand.
// One queue = one channel budget (guide M4: "one queue per channel × sender identity").

import type { ConnectionOptions } from 'bullmq';

/** The single Telegram-bot send queue this stand plays with (limiter 30/s lives on its worker). */
export const SEND_QUEUE = 'send-telegram-bot-421';

/** Redis connection for BullMQ (docker-compose exposes 6379 on localhost).
 *  `satisfies` keeps the narrow {host, port} type so scripts can read the fields back. */
export const connection = {
  host: process.env.REDIS_HOST ?? '127.0.0.1',
  port: Number(process.env.REDIS_PORT ?? 6379),
} satisfies ConnectionOptions;

/** Redis SET used as the idempotency ledger (duplicate detector, scenario 05). */
export const PROCESSED_SET = 'sdg:01:processed';

/** Explicit DI token for the side-effect Redis client. CHANGED: lives HERE, in the leaf module —
 *  when it sat in worker.module.ts, the worker.module ↔ send.processor import cycle read it in a
 *  temporal dead zone (`@Inject(REDIS)` runs at class-definition time) → "Cannot access 'REDIS'
 *  before initialization". A leaf module has no back-edge, so the token is always initialized first. */
export const REDIS = 'REDIS';

/** Payload of one batch job. `kind` drives priority semantics in the scenarios. */
export type SendJob = {
  kind: 'marketing' | 'otp';
  recipientId: number;
  text: string;
};

export const now = (): string => new Date().toISOString().slice(11, 23);

/** Console helper: `[12:00:01.123] message`. */
export const log = (msg: string): void => {
  console.log(`[${now()}] ${msg}`);
};

/** Render a histogram bar: 30 -> '██████████████████████████████'. */
export const bar = (n: number, unit = 1): string => '█'.repeat(Math.max(0, Math.round(n / unit)));

export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
