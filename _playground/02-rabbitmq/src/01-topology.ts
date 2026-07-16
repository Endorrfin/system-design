// SCENARIO 01 — the broker owns routing: exchanges, bindings, routing keys.
//
// In BullMQ the queue IS the address (you add() into it). In RabbitMQ the producer talks
// to an EXCHANGE and never knows who is bound behind it. Feel all three exchange types:
//   direct  — key must match binding exactly       (a switchboard)
//   topic   — key matches wildcard patterns        (a subscription language)
//   fanout  — key ignored, everyone bound gets it  (a megaphone)
//
// Run: npm run s01   (no standing worker here — the script is producer + consumers)

import { body, connect, log } from './util';

type Received = Map<string, string[]>;

async function main(): Promise<void> {
  const conn = await connect();
  const ch = await conn.createChannel();
  const received: Received = new Map();

  // Fresh, self-deleting topology per run (exclusive queues die with the connection).
  const q = async (name: string): Promise<string> => {
    const { queue } = await ch.assertQueue(`demo.${name}`, { exclusive: true });
    received.set(name, []);
    await ch.consume(queue, (msg) => {
      if (!msg) return;
      received.get(name)!.push(`"${body(msg)}" (key=${msg.fields.routingKey})`);
      ch.ack(msg);
    });
    return queue;
  };

  // 1) direct — exact-match keys
  await ch.assertExchange('orders.direct', 'direct', { durable: false });
  await ch.bindQueue(await q('sms-sender'), 'orders.direct', 'sms');
  await ch.bindQueue(await q('email-sender'), 'orders.direct', 'email');

  // 2) topic — wildcard subscriptions ( * = one word, # = any words )
  await ch.assertExchange('events.topic', 'topic', { durable: false });
  await ch.bindQueue(await q('audit'), 'events.topic', '#');
  await ch.bindQueue(await q('billing'), 'events.topic', 'order.*');
  await ch.bindQueue(await q('alerts'), 'events.topic', '*.failed');

  // 3) fanout — everyone bound receives everything
  await ch.assertExchange('broadcast.fanout', 'fanout', { durable: false });
  await ch.bindQueue(await q('dashboard'), 'broadcast.fanout', '');
  await ch.bindQueue(await q('archiver'), 'broadcast.fanout', '');

  log('publishing…');
  ch.publish('orders.direct', 'sms', Buffer.from('OTP 4711'));
  ch.publish('orders.direct', 'email', Buffer.from('receipt #1'));
  ch.publish('orders.direct', 'push', Buffer.from('nobody is bound to "push" — I will vanish'));

  ch.publish('events.topic', 'order.created', Buffer.from('order 1001 created'));
  ch.publish('events.topic', 'order.failed', Buffer.from('order 1002 failed'));
  ch.publish('events.topic', 'payment.failed', Buffer.from('payment for 1003 failed'));

  ch.publish('broadcast.fanout', '', Buffer.from('deploy finished'));

  await new Promise((r) => setTimeout(r, 500)); // let consumers drain

  console.log('\nWho received what:');
  for (const [name, msgs] of received) {
    console.log(`  ${name.padEnd(14)} │ ${msgs.length === 0 ? '—' : msgs.join(' · ')}`);
  }

  console.log(`
Feel:
  · direct "push" message matched NO binding — the broker silently dropped it (unroutable).
  · topic: "order.failed" hit billing (order.*) AND alerts (*.failed) AND audit (#) — one publish, three copies.
  · the producer never named a queue. Routing is broker-side configuration, not producer code.
  · contrast: BullMQ = queue is the address; Kafka = topic is a LOG and consumers do the choosing.
`);

  await ch.close();
  await conn.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
