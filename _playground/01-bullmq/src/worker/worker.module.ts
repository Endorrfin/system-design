// The worker as a NestJS standalone app — the production shape of @nestjs/bullmq.
// NOTE: injection uses explicit tokens only (see package.json "//tsx-and-nest").

import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { Redis } from 'ioredis';
import { connection, SEND_QUEUE } from '../shared';
import { SendProcessor } from './send.processor';

/** Explicit DI token for the side-effect Redis client (duplicate detector in the processor). */
export const REDIS = 'REDIS';

@Module({
  imports: [
    BullModule.forRoot({ connection }),
    BullModule.registerQueue({ name: SEND_QUEUE }),
  ],
  providers: [
    SendProcessor,
    {
      provide: REDIS,
      useFactory: () => new Redis({ host: connection.host, port: connection.port }),
    },
  ],
})
export class WorkerModule {}
