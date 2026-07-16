// SCENARIO 02 — OTP must not wait behind marketing (guide M4 "two classes, one budget").
//
// 200 marketing jobs (priority 10) are draining at 30/s. Two seconds in, 5 OTP jobs
// (priority 1 — in BullMQ LOWER number = HIGHER priority) jump the line.
//
// ⚠ BullMQ subtlety: jobs WITHOUT a priority beat ALL prioritized jobs — so a mixed
// system must give every job an explicit priority, or "unimportant" jobs win by accident.
//
// Terminal A: npm run worker      Terminal B: npm run s02

import { log } from '../shared';
import type { SendJob } from '../shared';
import { makeEvents, makeQueue, resetStand, warnIfNoWorker } from './util';

const MARKETING = 200;
const OTP = 5;

async function main(): Promise<void> {
  const queue = makeQueue();
  const events = await makeEvents();
  await resetStand(queue);

  let position = 0;
  let otpDone = 0;
  const otpEnqueuedAt = new Map<string, number>();

  const done = new Promise<void>((resolve) => {
    events.on('completed', ({ jobId }) => {
      position += 1;
      if (jobId.startsWith('otp-')) {
        otpDone += 1;
        const waitedMs = Date.now() - (otpEnqueuedAt.get(jobId) ?? Date.now());
        log(`🔑 ${jobId} completed as №${position} of ${MARKETING + OTP} — waited ${(waitedMs / 1000).toFixed(1)}s (SLA ≤ 5s)`);
        if (otpDone === OTP) resolve();
      }
    });
  });
  warnIfNoWorker(() => position);

  log(`enqueueing ${MARKETING} marketing jobs (priority 10)…`);
  await queue.addBulk(
    Array.from({ length: MARKETING }, (_, i) => ({
      name: 'send',
      data: { kind: 'marketing', recipientId: i + 1, text: 'Black Friday −30%!' } satisfies SendJob,
      opts: { jobId: `mkt-${String(i + 1).padStart(3, '0')}`, priority: 10 },
    })),
  );

  await new Promise((r) => setTimeout(r, 2000));
  log(`…2s later a user logs in: enqueueing ${OTP} OTP jobs (priority 1) into the SAME queue`);
  for (let i = 1; i <= OTP; i++) {
    const jobId = `otp-${i}`;
    otpEnqueuedAt.set(jobId, Date.now());
    await queue.add('send', { kind: 'otp', recipientId: 9000 + i, text: `code ${1000 + i}` } satisfies SendJob, {
      jobId,
      priority: 1,
    });
  }

  await done;
  log(`all ${OTP} OTP done while ~${MARKETING - (position - OTP)} marketing jobs still wait — priority beats FIFO, budget stays intact.`);
  log('feel: one budget, two traffic classes — the queue reorders, the limiter still caps the total at 30/s.');

  await events.close();
  await queue.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
