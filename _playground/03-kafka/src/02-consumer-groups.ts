// SCENARIO 02 — consumer groups: fan-out ACROSS groups, load-sharing WITHIN a group (guide M7).
//
// Task 2 has four independent readers (QC, dashboard, archiver, ML). In queue-land that is
// four queues and double-publishing. In log-land it is one topic and four GROUPS — each
// group gets 100% of events at its own pace; each event goes to exactly ONE member per group.
//
// Run: npm run s02

import { encode, log, mkKafka, sleep, TOPIC } from './kafka';
import type { DialogEvent } from './kafka';

const BATCH = 24;

async function main(): Promise<void> {
  const kafka = mkKafka('sdg-s02');
  const runId = Date.now();

  // Two groups (QC + archiver), one member each; then we scale QC to two members.
  const counts = { qcA: 0, qcB: 0, archive: 0 };

  const qcGroup = `s02-qc-${runId}`;
  const qcA = kafka.consumer({ kafkaJS: { groupId: qcGroup } });
  await qcA.connect();
  await qcA.subscribe({ topics: [TOPIC] });
  await qcA.run({
    eachMessage: async () => {
      counts.qcA += 1;
    },
  });

  const archive = kafka.consumer({ kafkaJS: { groupId: `s02-archive-${runId}` } });
  await archive.connect();
  await archive.subscribe({ topics: [TOPIC] });
  await archive.run({
    eachMessage: async () => {
      counts.archive += 1;
    },
  });

  await sleep(3000); // both groups joined (fresh groups read only NEW messages: fromBeginning=false)

  log(`producing ${BATCH} events — one member per group:`);
  const producer = kafka.producer();
  await producer.connect();
  const produceBatch = async (offsetBase: number): Promise<void> => {
    for (let i = 0; i < BATCH; i++) {
      const e: DialogEvent = { type: 'message.received', dialogId: `dialog-${i % 6}`, seq: offsetBase + i };
      await producer.send({ topic: TOPIC, messages: [encode(e)] });
    }
    await producer.flush({ timeout: 5000 });
  };
  await produceBatch(0);
  await sleep(3000);
  log(`  qc member A: ${counts.qcA}   archive: ${counts.archive}   ← BOTH groups saw all ${BATCH} (fan-out across groups)`);

  log('scaling the QC group: second member joins → rebalance splits the 3 partitions…');
  const qcB = kafka.consumer({ kafkaJS: { groupId: qcGroup } });
  await qcB.connect();
  await qcB.subscribe({ topics: [TOPIC] });
  await qcB.run({
    eachMessage: async () => {
      counts.qcB += 1;
    },
  });
  await sleep(6000); // let the rebalance settle

  // Tolerant to either TopicPartition shape: {topic, partition} or {topic, partitions[]}.
  const assignments = (label: string, a: unknown): string => {
    const arr: unknown[] = Array.isArray(a) ? a : [];
    const parts = arr
      .flatMap((e) => {
        const o = e as { partition?: number; partitions?: number[] };
        return o.partitions ?? (o.partition !== undefined ? [o.partition] : []);
      })
      .sort((x, y) => x - y);
    return `${label} owns [${parts.join(',')}]`;
  };
  log(`  partition ownership → ${assignments('qcA', qcA.assignment())}   ${assignments('qcB', qcB.assignment())}`);

  const before = { qcA: counts.qcA, qcB: counts.qcB, archive: counts.archive };
  log(`producing ${BATCH} more events — now QC shares the work:`);
  await produceBatch(BATCH);
  await sleep(3000);

  console.log(`
Result of the second batch (${BATCH} events):
  qc member A processed ${counts.qcA - before.qcA}, member B processed ${counts.qcB - before.qcB}  (sum = ${BATCH}, split by partition ownership)
  archive (still alone) processed ${counts.archive - before.archive}  (its group is untouched by QC's scaling)

Feel:
  · ACROSS groups = broadcast: every group owns its own offsets into the same log.
  · WITHIN a group = competition: a partition belongs to exactly one member at a time.
  · ceiling: 3 partitions → a 3rd QC member helps, a 4th would sit IDLE. Partition count,
    chosen on day one, is the parallelism budget of every future consumer. Choose kindly.
`);

  await qcA.disconnect();
  await qcB.disconnect();
  await archive.disconnect();
  await producer.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
