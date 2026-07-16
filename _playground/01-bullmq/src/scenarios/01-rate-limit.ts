// SCENARIO 01 — the rate limiter IS the channel budget.
//
// Enqueue 240 marketing messages at once; the worker's limiter {max:30, duration:1000}
// spends them at 30/s — a flat line, exactly like Telegram's per-bot cap in guide M4.
//
// Terminal A: npm run worker      Terminal B: npm run s01
// Predict first: how long should 240 jobs take at 30/s?  (~8s — check yourself below.)

import { log } from '../shared';
import type { SendJob } from '../shared';
import { makeEvents, makeQueue, resetStand, ThroughputMeter, warnIfNoWorker } from './util';

const TOTAL = 240;

async function main(): Promise<void> {
  const queue = makeQueue();
  const events = await makeEvents();
  await resetStand(queue);

  const meter = new ThroughputMeter();
  events.on('completed', () => meter.hit());
  warnIfNoWorker(() => meter.completed);

  log(`enqueueing ${TOTAL} marketing jobs in one burst…`);
  meter.start();
  await queue.addBulk(
    Array.from({ length: TOTAL }, (_, i) => ({
      name: 'send',
      data: { kind: 'marketing', recipientId: i + 1, text: 'Black Friday −30%!' } satisfies SendJob,
      opts: { jobId: `mkt-${String(i + 1).padStart(3, '0')}` },
    })),
  );
  log('burst enqueued — the queue absorbed it instantly; the BUDGET is what paces the spend');

  await new Promise<void>((resolve) => {
    events.on('completed', () => {
      if (meter.completed >= TOTAL) resolve();
    });
  });

  meter.print(`Throughput under limiter {max:30, duration:1000} (${TOTAL} jobs):`);
  log('feel: producers can burst; the queue turns the burst into a steady 30/s spend.');

  await events.close();
  await queue.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
