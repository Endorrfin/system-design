// The worker as a NestJS standalone app — the production shape of @nestjs/bullmq.
// NOTE: injection uses explicit tokens only (see package.json "//tsx-and-nest").

import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { Redis } from 'ioredis';
import { connection, REDIS, SEND_QUEUE } from '../shared'; // CHANGED: token imported from the leaf module (breaks the import cycle)
import { SendProcessor } from './send.processor';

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
