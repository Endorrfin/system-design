// SCENARIO 03 — the poison message and the broker-side answer: delivery-limit + DLX.
//
// One malformed message that always crashes its consumer would loop forever
// (nack -> requeue -> nack -> …), starving everything behind it. Quorum queues count
// deliveries (x-delivery-count); past x-delivery-limit the broker DEAD-LETTERS the message
// to a DLX -> DLQ, where a human (or a tool) can look at it. Nobody loops, nothing is lost.
//
// Since RabbitMQ 4.0 quorum queues even have a DEFAULT delivery limit (20) — poison
// handling became opt-out, not opt-in. Here we set the limit to 3 to see it fast.
//
// Run: npm run s03

import { body, connect, log } from './util';

const WORK_Q = 'demo.orders';
const DLX = 'demo.dlx';
const DLQ = 'demo.orders.dlq';
const DELIVERY_LIMIT = 3;

async function main(): Promise<void> {
  const conn = await connect();
  const ch = await conn.createChannel();

  await ch.deleteQueue(WORK_Q).catch(() => undefined);
  await ch.deleteQueue(DLQ).catch(() => undefined);

  await ch.assertExchange(DLX, 'fanout', { durable: true });
  await ch.assertQueue(DLQ, { durable: true });
  await ch.bindQueue(DLQ, DLX, '');

  await ch.assertQueue(WORK_Q, {
    durable: true,
    arguments: {
      'x-queue-type': 'quorum', // quorum queues track x-delivery-count (classic queues do not)
      'x-delivery-limit': DELIVERY_LIMIT,
      'x-dead-letter-exchange': DLX,
    },
  });

  log(`publishing 3 good orders and 1 POISON message into ${WORK_Q} (delivery limit ${DELIVERY_LIMIT})…`);
  for (const n of [1, 2, 3]) ch.sendToQueue(WORK_Q, Buffer.from(`order-${n}`), { persistent: true });
  ch.sendToQueue(WORK_Q, Buffer.from('POISON {"total": NaN}'), { persistent: true });

  // The consumer: happily processes orders, always crashes on the poison -> nack(requeue=true).
  let processed = 0;
  await ch.prefetch(1);
  await ch.consume(WORK_Q, (msg) => {
    if (!msg) return;
    const text = body(msg);
    const attempt = Number(msg.properties.headers?.['x-delivery-count'] ?? 0) + 1;
    if (text.startsWith('POISON')) {
      log(`💀 consumer crashed on "${text}" (delivery attempt ${attempt}) -> nack(requeue=true)`);
      ch.nack(msg, false, true); // requeue and hope — the classic infinite-loop move
      return;
    }
    processed += 1;
    log(`✅ processed "${text}"`);
    ch.ack(msg);
  });

  // Meanwhile, watch the DLQ: the broker will move the poison there after the limit.
  await new Promise<void>((resolve) => {
    void ch.consume(DLQ, (msg) => {
      if (!msg) return;
      const death = msg.properties.headers?.['x-first-death-reason'];
      log(`☠️  DLQ received "${body(msg)}" — x-first-death-reason=${String(death)}, after ${DELIVERY_LIMIT}+1 deliveries`);
      ch.ack(msg);
      resolve();
    });
  });

  console.log(`
Feel:
  · the consumer NEVER wrote retry-counting code — the QUEUE counted deliveries (x-delivery-count).
  · past the limit the broker dead-lettered the message; the ${processed} good orders were unaffected.
  · a DLQ is not an error bin, it is a PARKING LOT with the full story in headers (x-first-death-reason,
    x-opt-deaths) — open http://localhost:15672 → Queues → ${DLQ} → Get messages and read them.
  · compare stand 01: BullMQ has attempts/backoff per job; here the broker enforces it per queue.
`);

  await ch.close();
  await conn.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
