// SCENARIO 03 — delayed jobs: "remind 2h before the visit" in miniature (guide M4/M10).
//
// A delayed job is invisible to workers until its clock fires; then it moves
// delayed -> waiting (well, prioritized/waiting) -> active. Watch the states tick over.
//
// Terminal A: npm run worker      Terminal B: npm run s03

import { log } from '../shared';
import type { SendJob } from '../shared';
import { makeEvents, makeQueue, resetStand, warnIfNoWorker } from './util';

const DELAYS_S = [3, 6, 9];

async function main(): Promise<void> {
  const queue = makeQueue();
  const events = await makeEvents();
  await resetStand(queue);

  const enqueuedAt = Date.now();
  let completed = 0;

  const done = new Promise<void>((resolve) => {
    events.on('completed', ({ jobId }) => {
      completed += 1;
      const elapsed = ((Date.now() - enqueuedAt) / 1000).toFixed(1);
      log(`✅ ${jobId} completed at t+${elapsed}s`);
      if (completed === DELAYS_S.length + 1) resolve();
    });
  });
  warnIfNoWorker(() => completed);

  log('enqueueing 1 immediate + 3 delayed reminders (3s / 6s / 9s)…');
  await queue.add('send', { kind: 'marketing', recipientId: 1, text: 'immediate' } satisfies SendJob, {
    jobId: 'immediate',
  });
  for (const s of DELAYS_S) {
    await queue.add('send', { kind: 'marketing', recipientId: s, text: `reminder in ${s}s` } satisfies SendJob, {
      jobId: `reminder-${s}s`,
      delay: s * 1000,
    });
  }

  // Poll the state counters once a second — this is what Bull Board shows as columns.
  const poller = setInterval(() => {
    void queue.getJobCounts('delayed', 'waiting', 'active', 'completed').then((c) => {
      log(`   states: delayed=${c.delayed} waiting=${c.waiting} active=${c.active} completed=${c.completed}`);
    });
  }, 1000);

  await done;
  clearInterval(poller);
  log('feel: delay is a property of the JOB, not a sleep in your code — the clock lives in Redis and survives worker crashes.');

  await events.close();
  await queue.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
