// The "channel sender": simulates the Telegram provider call under a 30 msg/s budget.
//
// The two numbers that matter (guide M4 "rate limits as budgets"):
//   limiter { max: 30, duration: 1000 }  — GLOBAL per queue: ten copies of this worker
//                                          still send 30/s TOTAL. That is the per-bot semantics.
//   concurrency: 4                       — parallel jobs inside THIS process; the limiter wins.
//
// Demo-tempo stall settings (guide M5 "crash at 200k"):
//   lockDuration 10s / stalledInterval 5s — production defaults are 30s/30s; shortened so the
//   kill -9 recovery in scenario 05 is visible in seconds, not half a minute.

import { Inject } from '@nestjs/common';
import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import type { Redis } from 'ioredis';
import { log, PROCESSED_SET, REDIS, SEND_QUEUE, sleep } from '../shared'; // CHANGED: REDIS from the leaf module, not worker.module (no import cycle → no TDZ)
import type { SendJob } from '../shared';

const PROVIDER_LATENCY_MS = 80; // pretend Telegram answers in ~80 ms

@Processor(SEND_QUEUE, {
  concurrency: 4,
  limiter: { max: 30, duration: 1000 },
  lockDuration: 10_000, // default 30_000 — shortened for the demo
  stalledInterval: 5_000, // default 30_000 — how often the stalled-checker scans
  maxStalledCount: 1, // default: one stall tolerated, second stall -> failed
})
export class SendProcessor extends WorkerHost {
  constructor(@Inject(REDIS) private readonly redis: Redis) {
    super();
  }

  async process(job: Job<SendJob>): Promise<void> {
    // Idempotency ledger: SADD returns 0 if this job was EVER processed before.
    // After a kill -9 mid-flight, the recovered job runs again -> at-least-once made visible.
    const firstTime = await this.redis.sadd(PROCESSED_SET, String(job.id));
    if (firstTime === 0) {
      log(`🔁 DUPLICATE side effect: job ${job.id} (${job.data.kind} -> #${job.data.recipientId}) ran before — this is at-least-once. A real sender must dedupe exactly here.`);
    }

    await sleep(PROVIDER_LATENCY_MS); // the "provider call" — kill -9 lands in this window
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job<SendJob>): void {
    if (job.data.kind === 'otp') log(`✅ OTP delivered to #${job.data.recipientId} (job ${job.id})`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<SendJob> | undefined, err: Error): void {
    log(`❌ failed ${job?.id ?? '?'}: ${err.message}`);
  }
}
