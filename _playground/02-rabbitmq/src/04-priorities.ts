// SCENARIO 04 — 32 strict priority levels in quorum queues (new in RabbitMQ 4.3).
//
// History matters here: before 4.0 quorum queues had NO priorities; 4.0–4.2 had two
// approximate bands (high gets a 2:1 ratio); 4.3 finally delivers STRICT priorities,
// 32 levels (0–31): a higher-priority ready message is always delivered first.
// Messages published WITHOUT a priority are treated as priority 4.
//
// ⚠ Direction gotcha: AMQP = HIGHER number wins. BullMQ = LOWER number wins. Same word,
//   opposite arithmetic — a classic source of production surprises when teams use both.
//
// Run: npm run s04

import { body, connect, log } from './util';

const QUEUE = 'demo.priority';

async function main(): Promise<void> {
  const conn = await connect();
  const ch = await conn.createChannel();

  await ch.deleteQueue(QUEUE).catch(() => undefined);
  await ch.assertQueue(QUEUE, {
    durable: true,
    arguments: { 'x-queue-type': 'quorum' }, // NOTE: x-max-priority is classic-only, IGNORED here
  });

  // Publish while nobody consumes — priorities reorder READY messages, not history.
  log('publishing 6 marketing (priority 1), 3 unmarked (no priority => treated as 4), 3 OTP (priority 9)…');
  for (let i = 1; i <= 6; i++) {
    ch.sendToQueue(QUEUE, Buffer.from(`marketing-${i}`), { persistent: true, priority: 1 });
  }
  for (let i = 1; i <= 3; i++) {
    ch.sendToQueue(QUEUE, Buffer.from(`unmarked-${i}`), { persistent: true }); // no priority set
  }
  for (let i = 1; i <= 3; i++) {
    ch.sendToQueue(QUEUE, Buffer.from(`otp-${i}`), { persistent: true, priority: 9 });
  }

  await new Promise((r) => setTimeout(r, 300)); // let the broker settle the publishes

  log('consuming with prefetch(1) — delivery order:');
  await ch.prefetch(1);
  let n = 0;
  await new Promise<void>((resolve) => {
    void ch.consume(QUEUE, (msg) => {
      if (!msg) return;
      n += 1;
      log(`  №${String(n).padStart(2)} ← "${body(msg)}" (priority=${msg.properties.priority ?? 'none→4'})`);
      ch.ack(msg);
      if (n === 12) resolve();
    });
  });

  console.log(`
Feel:
  · three clean bands: otp (9) first, unmarked (default 4) second, marketing (1) last —
    STRICT ordering, not the 2:1 mixing of RabbitMQ 4.0–4.2.
  · the default band (4) sits mid-scale: unmarked traffic outranks your "low" but yields to your "high".
    Design your scale around that, or mark EVERYTHING explicitly.
  · direction check vs stand 01: here otp used priority 9 (high number); in BullMQ it used priority 1.
`);

  await ch.close();
  await conn.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
