// Shared plumbing for the scenario scripts (plain BullMQ, no Nest here on purpose —
// producers are just clients of the queue; only the worker needs the app shape).

import { Queue, QueueEvents } from 'bullmq';
import { Redis } from 'ioredis';
import { bar, connection, log, PROCESSED_SET, SEND_QUEUE } from '../shared';

export function makeQueue(): Queue {
  return new Queue(SEND_QUEUE, { connection });
}

export async function makeEvents(): Promise<QueueEvents> {
  const events = new QueueEvents(SEND_QUEUE, { connection });
  await events.waitUntilReady();
  return events;
}

/** Clean slate: wipe the queue (jobs, counters, meta) and the idempotency ledger. */
export async function resetStand(queue: Queue): Promise<void> {
  await queue.obliterate({ force: true });
  const redis = new Redis({ host: connection.host, port: connection.port });
  await redis.del(PROCESSED_SET);
  redis.disconnect();
}

/** Warn early if the worker terminal was forgotten — every scenario needs it. */
export function warnIfNoWorker(getCompleted: () => number, afterMs = 4000): void {
  setTimeout(() => {
    if (getCompleted() === 0) {
      log('⏳ nothing completed yet — is the worker running? (terminal A: npm run worker)');
    }
  }, afterMs).unref();
}

/** Collects completions into 1-second buckets and renders a throughput histogram. */
export class ThroughputMeter {
  private buckets = new Map<number, number>();
  private t0 = Date.now();
  completed = 0;

  start(): void {
    this.t0 = Date.now();
    this.buckets.clear();
    this.completed = 0;
  }

  hit(): void {
    this.completed += 1;
    const sec = Math.floor((Date.now() - this.t0) / 1000);
    this.buckets.set(sec, (this.buckets.get(sec) ?? 0) + 1);
  }

  print(title: string): void {
    console.log(`\n${title}`);
    const last = Math.max(...this.buckets.keys(), 0);
    for (let s = 0; s <= last; s++) {
      const n = this.buckets.get(s) ?? 0;
      console.log(`  t+${String(s).padStart(2)}s │ ${bar(n)} ${n}/s`);
    }
    const secs = (Date.now() - this.t0) / 1000;
    console.log(`  total ${this.completed} jobs in ${secs.toFixed(1)}s ≈ ${(this.completed / secs).toFixed(1)}/s\n`);
  }
}
