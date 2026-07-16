// SETUP — create the topics explicitly (auto-creation is off: a log's shape is a DECISION).
//
//   dialog.events        3 partitions  — the Task-2 event log
//   dialog.events.short  1 partition   — retention.ms=30s / segment.ms=15s for scenario 04
//
// Run once after `npm run up`:  npm run setup

import { log, mkKafka, SHORT_TOPIC, TOPIC } from './kafka';

async function main(): Promise<void> {
  const admin = mkKafka('sdg-setup').admin();
  await admin.connect();

  const existing = await admin.listTopics();
  const want = [
    { topic: TOPIC, numPartitions: 3 },
    {
      topic: SHORT_TOPIC,
      numPartitions: 1,
      configEntries: [
        { name: 'retention.ms', value: '30000' },
        { name: 'segment.ms', value: '15000' },
      ],
    },
  ].filter((t) => !existing.includes(t.topic));

  if (want.length === 0) {
    log(`topics already exist: ${TOPIC}, ${SHORT_TOPIC} — nothing to do`);
  } else {
    await admin.createTopics({ topics: want });
    log(`created: ${want.map((t) => `${t.topic} (${t.numPartitions}p)`).join(', ')}`);
  }

  log('open http://localhost:8080 → Topics to see them (kafbat UI)');
  await admin.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
