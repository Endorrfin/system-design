// SCENARIO 01 — the partition key IS the ordering contract (guide M7).
//
// Task 2 requires: events of ONE dialog processed in order; order ACROSS dialogs irrelevant.
// Kafka's answer: key = dialogId -> same key hashes to the same partition, and a partition
// is the only thing Kafka orders. No key = no contract (the partitioner optimizes, you obey).
//
// Run: npm run s01     (needs: npm run up && npm run setup)

import { encode, log, mkKafka, sleep, TOPIC } from './kafka';
import type { DialogEvent } from './kafka';

const DIALOGS = ['dialog-A', 'dialog-B', 'dialog-C'];
const TYPES: DialogEvent['type'][] = [
  'dialog.opened',
  'message.received',
  'message.sent',
  'dialog.assigned',
  'dialog.closed',
];

async function main(): Promise<void> {
  const kafka = mkKafka('sdg-s01');
  const producer = kafka.producer();
  await producer.connect();

  // Interleave three dialogs on purpose — the producer-side mess the consumer must survive.
  log('producing 15 KEYED events (3 dialogs × 5 steps, interleaved) + 6 unkeyed strays…');
  for (let seq = 0; seq < TYPES.length; seq++) {
    for (const dialogId of DIALOGS) {
      const e: DialogEvent = { type: TYPES[seq], dialogId, seq };
      await producer.send({ topic: TOPIC, messages: [encode(e)] });
    }
  }
  for (let i = 1; i <= 6; i++) {
    await producer.send({ topic: TOPIC, messages: [{ value: JSON.stringify({ type: 'stray', i }) }] }); // no key
  }
  await producer.flush({ timeout: 5000 });

  // Read everything back with a throwaway group and map partition -> what landed there.
  const groupId = `s01-observer-${Date.now()}`; // fresh group => fromBeginning applies
  const consumer = kafka.consumer({ kafkaJS: { groupId, fromBeginning: true } });
  await consumer.connect();
  await consumer.subscribe({ topics: [TOPIC] });

  const byPartition = new Map<number, string[]>();
  let seen = 0;
  await consumer.run({
    eachMessage: async ({ partition, message }) => {
      const key = message.key?.toString() ?? '∅';
      const parsed = JSON.parse(message.value?.toString() ?? '{}') as { type: string; seq?: number };
      const label = parsed.seq === undefined ? `${key}·${parsed.type}` : `${key}·${parsed.seq}`;
      if (!byPartition.has(partition)) byPartition.set(partition, []);
      byPartition.get(partition)!.push(label);
      seen += 1;
    },
  });

  // Wait until this run's messages are all in (the topic may hold older runs too — a log remembers).
  const target = 21;
  for (let waited = 0; seen < target && waited < 20_000; waited += 250) await sleep(250);

  console.log(`\nWhat landed where (this run produced ${target}, consumer saw ${seen} incl. previous runs):`);
  for (const [p, labels] of [...byPartition.entries()].sort((a, b) => a[0] - b[0])) {
    console.log(`  partition ${p} │ ${labels.slice(-12).join(' → ')}${labels.length > 12 ? ' …' : ''}`);
  }

  console.log(`
Feel:
  · every dialog-X lives in exactly ONE partition, and its seq 0→4 appears IN ORDER there —
    that is the whole ordering guarantee Kafka gives, and for Task 2 it is exactly enough.
  · dialogs may share a partition (3 keys, 3 partitions, hash decides) — order between them
    is interleaved and NOBODY promised otherwise.
  · the ∅ (unkeyed) strays: the partitioner placed them for efficiency (sticky batching) —
    no key, no contract. If tomorrow's you needs order, today's you must key.
  · re-run this scenario: the old events are still here. A log remembers; a queue would not.
`);

  await consumer.disconnect();
  await producer.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
