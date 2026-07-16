// Worker entrypoint. Run: npm run worker   (keep it running in its own terminal)
// Kill it hard mid-batch to feel stalled-job recovery: kill -9 <PID below>

import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { log, SEND_QUEUE } from '../shared';
import { WorkerModule } from './worker.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(WorkerModule, { logger: ['warn', 'error'] });
  app.enableShutdownHooks(); // graceful on SIGTERM/SIGINT — jobs finish, locks released

  log(`worker up — queue "${SEND_QUEUE}", limiter 30/s, concurrency 4`);
  log(`PID ${process.pid}   (scenario 05: kill -9 ${process.pid})`);
}

bootstrap().catch((err) => {
  console.error(err);
  process.exit(1);
});
