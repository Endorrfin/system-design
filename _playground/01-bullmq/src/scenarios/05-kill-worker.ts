// SCENARIO 05 — the guide's M5 question made physical: what happens when the worker
// dies at message 200,000? Here: at message ~40 of 120, by YOUR hand.
//
//   Terminal A: npm run worker        <- note the PID it prints
//   Terminal B: npm run s05
//   When Terminal B shows ~40 completed:   kill -9 <PID>     (a real crash: no goodbye)
//   Restart Terminal A: npm run worker
//
// What you will see:
//   1. Jobs that were mid-flight get their lock expired -> 'stalled' -> back to waiting.
//   2. The new worker re-processes them: Terminal A prints 🔁 DUPLICATE for jobs whose
//      side effect already happened. THAT is at-least-once, and THAT is why the guide
//      insists on idempotency keys before retries are allowed to exist.
//   3. The campaign continues from where it stopped — not from zero (per-message state).

import { log } from '../shared';
import type { SendJob } from '../shared';
import { makeEvents, makeQueue, resetStand, warnIfNoWorker } from './util';

const TOTAL = 120;

async function main(): Promise<void> {
  const queue = makeQueue();
  const events = await makeEvents();
  await resetStand(queue);

  let completed = 0;
  let stalled = 0;

  events.on('completed', () => {
    completed += 1;
    if (completed % 20 === 0) log(`   ${completed}/${TOTAL} completed`);
    if (completed === 40) log(`💥 NOW: kill -9 the worker (its PID is in Terminal A), then start it again`);
  });
  events.on('stalled', ({ jobId }) => {
    stalled += 1;
    log(`⚠  job ${jobId} STALLED — its lock expired after the crash; returned to waiting for re-processing`);
  });
  warnIfNoWorker(() => completed);

  log(`enqueueing ${TOTAL} jobs (~80ms each, 30/s budget ≈ ${Math.round(TOTAL / 30)}s if nothing dies)…`);
  await queue.addBulk(
    Array.from({ length: TOTAL }, (_, i) => ({
      name: 'send',
      data: { kind: 'marketing', recipientId: i + 1, text: 'Black Friday −30%!' } satisfies SendJob,
      opts: { jobId: `mkt-${String(i + 1).padStart(3, '0')}` },
    })),
  );

  await new Promise<void>((resolve) => {
    const check = setInterval(() => {
      void queue.getJobCounts('completed').then((c) => {
        if ((c.completed ?? 0) >= TOTAL) {
          clearInterval(check);
          resolve();
        }
      });
    }, 1000);
  });

  log(`\n✔ all ${TOTAL} delivered. stalled events seen here: ${stalled}. Check Terminal A for 🔁 DUPLICATE lines.`);
  log('feel: the queue promises "the job WILL run" — it does not promise "exactly once". Duplicates are');
  log('      not a bug of BullMQ; they are the price of the promise. Idempotency is where you pay it.');

  await events.close();
  await queue.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
