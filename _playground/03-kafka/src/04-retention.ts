// SCENARIO 04 — retention: the log forgets by AGE, not by consumption (guide M6).
//
// A queue deletes on ack. A log deletes on schedule: segments older than retention.ms are
// dropped whether ANYONE read them or not. Task 2 sets 90 days in transport + 5 years in S3;
// here the topic keeps 30 SECONDS so you can watch the forgetting happen.
//
// Mechanics worth knowing: deletion works on closed SEGMENTS. The active segment must roll
// first (segment.ms=15s here, triggered by a later append), then the retention checker
// (10s interval in this compose) drops it. Hence the timeline below — ~1 minute of patience.
//
// Run: npm run s04

import { log, mkKafka, SHORT_TOPIC, sleep } from './kafka';

const BATCH = 10;

async function main(): Promise<void> {
  const kafka = mkKafka('sdg-s04');
  const admin = kafka.admin();
  await admin.connect();
  const producer = kafka.producer();
  await producer.connect();

  const offsets = async (): Promise<{ low: number; high: number }> => {
    const [p0] = await admin.fetchTopicOffsets(SHORT_TOPIC);
    return { low: Number(p0.low), high: Number(p0.high) };
  };

  const before = await offsets();
  log(`producing ${BATCH} events into ${SHORT_TOPIC} (retention.ms=30000)… NOBODY will consume them.`);
  await producer.send({
    topic: SHORT_TOPIC,
    messages: Array.from({ length: BATCH }, (_, i) => ({ value: JSON.stringify({ doomed: i }) })),
  });
  await producer.flush({ timeout: 5000 });

  let cur = await offsets();
  log(`offsets now: low=${cur.low} high=${cur.high} — ${cur.high - cur.low} events sit in the log`);

  log('t+20s: appending one "roller" event so the old segment closes (segment.ms=15s)…');
  await sleep(20_000);
  await producer.send({ topic: SHORT_TOPIC, messages: [{ value: '{"roller":true}' }] });
  await producer.flush({ timeout: 5000 });

  log('waiting for the retention checker to sweep (runs every 10s in this stand)…');
  const t0 = Date.now();
  for (;;) {
    cur = await offsets();
    const secs = Math.round((Date.now() - t0) / 1000);
    log(`  t+${String(secs).padStart(2)}s │ low=${cur.low} high=${cur.high} (${cur.high - cur.low} events remain)`);
    if (cur.low > before.low + BATCH - 1 || secs > 90) break;
    await sleep(10_000);
  }

  console.log(`
Feel:
  · low (earliest offset) JUMPED: the ${BATCH} doomed events are gone — unread, unacked, unmourned.
    Age deleted them; consumption had nothing to do with it.
  · offsets are not renumbered: the log now starts at ${cur.low}, the ghosts keep their numbers.
    A consumer asking for offset 0 gets an out-of-range answer, not old data.
  · this is why "Kafka as a database" needs care: retention (or compaction) is a POLICY you set,
    not a promise you get. Task 2: 90 days here, 5 years in the S3 archive — different tools per age.
  · flip side: nothing you PROCESS disappears either — processing ≠ deleting (see s03's replay).
`);

  await producer.disconnect();
  await admin.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
