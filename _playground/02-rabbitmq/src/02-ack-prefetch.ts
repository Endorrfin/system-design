// SCENARIO 02 — ack, prefetch and redelivery: at-least-once, made visible.
//
// Part 1: prefetch = how much UNACKED work a consumer may hold. prefetch(1) vs prefetch(30)
//         on the same queue -> the greedy consumer grabs a pile, the careful one flows.
// Part 2: a consumer takes 5 messages, acks NOTHING and dies (channel closed) ->
//         the broker returns them to the queue and the next consumer sees redelivered=true.
//
// Run: npm run s02

import type { Channel } from 'amqplib';
import { body, connect, log, sleep } from './util';

const QUEUE = 'demo.work';
const TOTAL = 40;

function fill(ch: Channel, n: number): void {
  for (let i = 1; i <= n; i++) {
    ch.sendToQueue(QUEUE, Buffer.from(`msg-${String(i).padStart(2, '0')}`), { persistent: true });
  }
}

async function main(): Promise<void> {
  const conn = await connect();
  const setup = await conn.createChannel();
  await setup.deleteQueue(QUEUE).catch(() => undefined);
  await setup.assertQueue(QUEUE, { durable: true });

  // ── Part 1 · prefetch ─────────────────────────────────────────────────────────
  log(`Part 1 — filling ${QUEUE} with ${TOTAL} messages, starting two consumers (150ms per message):`);
  fill(setup, TOTAL);

  const counts = { careful: 0, greedy: 0 };
  const mkConsumer = async (name: 'careful' | 'greedy', prefetch: number): Promise<Channel> => {
    const ch = await conn.createChannel();
    await ch.prefetch(prefetch); // per-consumer window of unacked messages
    let chain = Promise.resolve(); // serial worker: one message at a time, 150ms each
    await ch.consume(QUEUE, (msg) => {
      if (!msg) return;
      chain = chain.then(async () => {
        await sleep(150);
        counts[name] += 1;
        ch.ack(msg);
      });
    });
    log(`  ${name} consumer up with prefetch(${prefetch})`);
    return ch;
  };

  const careful = await mkConsumer('careful', 1);
  const greedy = await mkConsumer('greedy', 30);

  while (counts.careful + counts.greedy < TOTAL) await sleep(100);
  log(`  done: careful(prefetch 1) processed ${counts.careful}, greedy(prefetch 30) processed ${counts.greedy}`);
  log('  prefetch is a fairness/backpressure dial: big prefetch = hoarding; prefetch(1) = fair dispatch, more round-trips.');
  await careful.close();
  await greedy.close();

  // ── Part 2 · crash without ack -> redelivery ──────────────────────────────────
  log('\nPart 2 — a consumer takes 5 messages, acks NOTHING, and "crashes" (channel close):');
  fill(setup, 5);

  const dying = await conn.createChannel();
  await dying.prefetch(5);
  let taken = 0;
  await new Promise<void>((resolve) => {
    void dying.consume(QUEUE, (msg) => {
      if (!msg) return;
      taken += 1;
      log(`  dying consumer took "${body(msg)}" (redelivered=${msg.fields.redelivered}) — and will NOT ack`);
      if (taken === 5) resolve();
    });
  });
  await dying.close(); // closing with unacked messages = the broker requeues them all
  log('  💥 channel closed with 5 unacked messages — broker returns them to the queue');

  const survivor = await conn.createChannel();
  await survivor.prefetch(5);
  let redelivered = 0;
  await new Promise<void>((resolve) => {
    void survivor.consume(QUEUE, (msg) => {
      if (!msg) return;
      log(`  survivor got "${body(msg)}" redelivered=${msg.fields.redelivered} ✓`);
      survivor.ack(msg);
      redelivered += 1;
      if (redelivered === 5) resolve();
    });
  });

  console.log(`
Feel:
  · an unacked message is never lost — it is parked on the consumer until ack, nack or death.
  · death returns it with redelivered=true: the broker TELLS you "you may have seen this before".
  · that flag is your at-least-once tripwire — same lesson as BullMQ's 🔁 in stand 01, scenario 05.
`);

  await survivor.close();
  await setup.close();
  await conn.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
