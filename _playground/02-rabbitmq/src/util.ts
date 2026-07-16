// Tiny helpers shared by the four scenarios.

import amqplib from 'amqplib';
import type { ChannelModel } from 'amqplib';

export const AMQP_URL = process.env.AMQP_URL ?? 'amqp://guest:guest@localhost:5672';

export const now = (): string => new Date().toISOString().slice(11, 23);
export const log = (msg: string): void => {
  console.log(`[${now()}] ${msg}`);
};
export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/**
 * Connect and register a `handler-error` listener — new in amqplib 1.x/2.x: without it,
 * a throw inside YOUR event handler can silently kill the channel (see amqplib CHANGELOG).
 */
export async function connect(): Promise<ChannelModel> {
  const conn = await amqplib.connect(AMQP_URL);
  conn.on('handler-error', (err) => log(`handler-error (bug in an event handler): ${String(err)}`));
  return conn;
}

export const body = (msg: { content: Buffer } | null): string => msg?.content.toString() ?? '<null>';
