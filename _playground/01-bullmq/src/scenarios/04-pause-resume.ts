// SCENARIO 04 — pause/resume: control is queue state, not a signal chased across workers.
//
// The task brief says pause must take effect in ≤30s. Here you watch what "pause" really is:
// active jobs FINISH (no mid-flight abort), waiting jobs stop being picked up. Resume and
// the drain continues from where it stopped — nothing is lost, nothing restarts.
//
// Terminal A: npm run worker      Terminal B: npm run s04

import { log } from '../shared';
import type { SendJob } from '../shared';
import { makeEvents, makeQueue, resetStand, ThroughputMeter, warnIfNoWorker } from './util';

const TOTAL = 120;

async function main(): Promise<void> {
  const queue = makeQueue();
  const events = await makeEvents();
  await resetStand(queue);

  const meter = new ThroughputMeter();
  events.on('completed', () => meter.hit());
  warnIfNoWorker(() => meter.completed);

  log(`enqueueing ${TOTAL} jobs, letting them drain at 30/s…`);
  meter.start();
  await queue.addBulk(
    Array.from({ length: TOTAL }, (_, i) => ({
      name: 'send',
      data: { kind: 'marketing', recipientId: i + 1, text: 'sale!' } satisfies SendJob,
      opts: { jobId: `mkt-${String(i + 1).padStart(3, '0')}` },
    })),
  );

  await new Promise((r) => setTimeout(r, 2000));
  const beforePause = meter.completed;
  log(`⏸  queue.pause() after ${beforePause} completions — watch the flow stop…`);
  await queue.pause();

  await new Promise((r) => setTimeout(r, 3000));
  const duringPause = meter.completed - beforePause;
  log(`   3s of pause: only ${duringPause} more completed (the in-flight batch finishing) — then silence`);

  log('▶  queue.resume() — continues from where it stopped, nobody restarts from zero');
  await queue.resume();

  await new Promise<void>((resolve) => {
    events.on('completed', () => {
      if (meter.completed >= TOTAL) resolve();
    });
  });

  meter.print(`Timeline with a 3s pause in the middle (${TOTAL} jobs):`);
  log('feel: pause is a flag in Redis that pickup respects — that is why it works no matter how many workers you run.');

  await events.close();
  await queue.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
