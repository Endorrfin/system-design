// SCENARIO 03 — the hero: LAG as a dashboard, REPLAY without stopping live (guide M7/M8).
//
// Task 2's hard requirement: when the QC rubric changes, re-score the last 30 days WITHOUT
// pausing live scoring. Queue-land has no answer (consumed = gone). Log-land: history is
// still there — start a NEW group ('qc-v2') from the beginning; the live group never notices.
//
// Lag = high-water offset − committed offset. It is not an alarm; for an offline consumer
// it is a HEALTH METRIC: "how far behind am I, and is it shrinking?"
//
// Run: npm run s03      (~40s; keep http://localhost:8080 → Consumers open — same numbers, live)

import { encode, log, mkKafka, sleep, TOPIC } from './kafka';
import type { DialogEvent } from './kafka';

const HISTORY = 150;
const LIVE_TAIL = 20;

async function main(): Promise<void> {
  const kafka = mkKafka('sdg-s03');
  const runId = Date.now();
  const admin = kafka.admin();
  await admin.connect();

  const producer = kafka.producer();
  await producer.connect();

  // ── 1) "30 days of history": a burst the live consumer will chew through slowly ─────────
  log(`producing ${HISTORY} historical events…`);
  for (let i = 0; i < HISTORY; i++) {
    const e: DialogEvent = { type: 'dialog.closed', dialogId: `dialog-${i % 9}`, seq: i };
    await producer.send({ topic: TOPIC, messages: [encode(e)] });
  }
  await producer.flush({ timeout: 5000 });

  // ── 2) live QC consumer: 20ms per event — slow enough to SEE lag drain ──────────────────
  const liveGroup = `qc-live-${runId}`;
  let liveSeen = 0;
  const live = kafka.consumer({ kafkaJS: { groupId: liveGroup, fromBeginning: true } });
  await live.connect();
  await live.subscribe({ topics: [TOPIC] });
  await live.run({
    eachMessage: async () => {
      liveSeen += 1;
      await sleep(20);
    },
  });

  // ── 3) the lag table — what kafbat UI shows under Consumers ─────────────────────────────
  /** lag = Σ(high-water − committed). Returns -1 while the group has no committed offsets yet. */
  const lagOf = async (groupId: string): Promise<number> => {
    try {
      const [ends, committed] = await Promise.all([
        admin.fetchTopicOffsets(TOPIC),
        admin.fetchOffsets({ groupId, topics: [TOPIC] }),
      ]);
      const high = new Map(ends.map((p) => [p.partition, Number(p.offset)]));
      let lag = 0;
      let anyCommit = false;
      for (const t of committed) {
        for (const p of t.partitions) {
          const committedOffset = Number(p.offset);
          const end = high.get(p.partition) ?? 0;
          if (committedOffset >= 0) anyCommit = true;
          lag += committedOffset < 0 ? end : Math.max(0, end - committedOffset);
        }
      }
      return anyCommit ? lag : -1;
    } catch {
      return -1; // group not known to the broker yet (first commit pending)
    }
  };

  log('watching lag drain (committed offsets update ~every 5s — the steps are the autocommit):');
  for (;;) {
    const lag = await lagOf(liveGroup);
    log(`  ${liveGroup} lag=${lag < 0 ? '  (no commits yet)' : String(lag).padStart(4)}  processed=${liveSeen}`);
    if (lag === 0 && liveSeen >= HISTORY) break;
    await sleep(2500);
  }
  log('live group caught up (lag 0) — it now idles at the head of the log, like any healthy consumer.');

  // ── 4) THE REPLAY: new group, same log, from the beginning — live keeps running ─────────
  log('\n📼 rubric v2 shipped! starting group qc-replay-v2 fromBeginning — live group untouched:');
  const replayGroup = `qc-replay-v2-${runId}`;
  let replaySeen = 0;
  const replay = kafka.consumer({ kafkaJS: { groupId: replayGroup, fromBeginning: true } });
  await replay.connect();
  await replay.subscribe({ topics: [TOPIC] });
  await replay.run({
    eachMessage: async () => {
      replaySeen += 1;
    },
  });

  // While the replay chews history, live traffic continues — BOTH groups get the new events.
  await sleep(1500);
  log(`producing ${LIVE_TAIL} NEW live events during the replay…`);
  for (let i = 0; i < LIVE_TAIL; i++) {
    const e: DialogEvent = { type: 'message.received', dialogId: `dialog-${i % 9}`, seq: HISTORY + i };
    await producer.send({ topic: TOPIC, messages: [encode(e)] });
  }
  await producer.flush({ timeout: 5000 });

  const fmtLag = (n: number): string => (n < 0 ? 'n/a' : String(n)).padStart(4);
  for (;;) {
    const [lagLive, lagReplay] = await Promise.all([lagOf(liveGroup), lagOf(replayGroup)]);
    log(`  lag: live=${fmtLag(lagLive)}  replay=${fmtLag(lagReplay)}   (seen: live=${liveSeen}, replay=${replaySeen})`);
    if (lagLive === 0 && lagReplay === 0 && replaySeen >= liveSeen && liveSeen >= HISTORY + LIVE_TAIL) break;
    await sleep(2500);
  }

  console.log(`
Feel:
  · the replay group read the ENTIRE history (${replaySeen} events incl. earlier runs) while the live
    group only did its normal work — nobody stopped, nobody double-provisioned the pipeline.
  · offsets are bookmarks per group, not receipts: "consumed" changed a bookmark, never the log.
  · this is Task 2's 30-day re-scoring: deploy scorer-v2 under a NEW groupId, let it catch up,
    then atomically switch the dashboard to v2 scores. Rollback = keep the old group. Try that in a queue.
  · in kafbat UI (Consumers) you watched the same lag numbers this script printed — lag is the
    dashboard metric of every offline consumer (M8's "falling behind on purpose").
`);

  await replay.disconnect();
  await live.disconnect();
  await producer.disconnect();
  await admin.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
