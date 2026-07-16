// Bull Board — web UI over the queue. Run: npm run board  ->  http://localhost:3010
// Watch states move live: waiting / prioritized / delayed / active / completed / failed.

import express from 'express';
import { Queue } from 'bullmq';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { connection, log, SEND_QUEUE } from './shared';

const PORT = 3010;

const queue = new Queue(SEND_QUEUE, { connection });
const serverAdapter = new ExpressAdapter();
serverAdapter.setBasePath('/');

createBullBoard({ queues: [new BullMQAdapter(queue)], serverAdapter });

const app = express();
app.use('/', serverAdapter.getRouter());
app.listen(PORT, () => log(`Bull Board on http://localhost:${PORT}`));
