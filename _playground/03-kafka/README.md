# 03-kafka — the log that remembers

> Feeds guide modules **M6–M8** (Task 2: AI QC on an event log).
> Infra: a single **KRaft** node (broker+controller in one container, no ZooKeeper — that era
> ended with Kafka 4.0) + **kafbat UI**. Compare the weight climb: 01 = a Redis, 02 = a broker,
> 03 = a cluster pretending to be small.

## Run

```bash
npm install
npm run up            # apache/kafka:4.3.0 (KRaft) + kafbat UI, waits for healthcheck
npm run setup         # creates topics EXPLICITLY (auto-create is off — a log's shape is a decision)
npm run s01           # scenarios are self-contained
```

UI: **http://localhost:8080** (topics, messages browser, consumer groups & their lag).
`npm run down` wipes everything.

## Topics

| Topic | Partitions | Config | Used by |
|---|---|---|---|
| `dialog.events` | 3 | defaults | s01–s03 |
| `dialog.events.short` | 1 | `retention.ms=30s`, `segment.ms=15s` | s04 |

## What to feel (the checklist)

- [ ] **s01 · key → partition → order.** Three interleaved dialogs, keyed by `dialogId`:
      each dialog lands in ONE partition with its `seq 0→4` in order — the entire ordering
      guarantee, and exactly enough for Task 2. Unkeyed strays go wherever the partitioner
      likes: **no key, no contract.** Re-run it: last run's events are still there. A log remembers.
- [ ] **s02 · groups.** Two groups each get 100% of a batch (fan-out across groups); a second
      member in the QC group triggers a **rebalance** and the batch splits by partition ownership
      (competition within a group). Ceiling: 3 partitions ⇒ a 4th member would idle. **Partition
      count is the parallelism budget of every future consumer, chosen on day one.**
- [ ] **s03 · lag & replay (the hero).** Watch lag drain in steps (committed offsets move with
      autocommit ~5s). Then the Task-2 requirement live: a **new group** `qc-replay-v2` re-reads
      the whole history while the live group idles at lag 0 and still receives fresh events.
      Replay = move a bookmark, not rebuild a pipeline. Rollback = keep the old group.
- [ ] **s04 · retention.** Ten events nobody consumed vanish ~1 minute later: **age deletes,
      consumption doesn't.** Earliest offset jumps; numbers are never reused. (Patience: deletion
      needs the segment to roll first — the script narrates the mechanics.)

## Try to break it

- s02: start a THIRD member of the QC group (copy the block) — someone now owns zero or one
  partition; throughput stops improving. The day-one partition count strikes back.
- s03: in kafbat UI (*Consumers → qc-live-… → Reset offsets*) reset the live group to earliest
  while it runs — UI-driven replay of the SAME group (the blunt tool; new-group replay is the kind one).
- s04: produce the roller **before** 15s pass — the segment doesn't roll, nothing is deleted yet.
  Retention is granular to segments, not messages; that's why "just set retention.ms=1h" on a
  huge single segment deletes nothing for a long while.

## Facts & sources (verified 2026-07-16)

- [Kafka 4.0 announcement](https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/) —
  KRaft-only (ZooKeeper removed); [KIP-896](https://cwiki.apache.org/confluence/display/KAFKA/KIP-896%3A+Remove+old+client+protocol+API+versions+in+Kafka+4.0) removed old client protocol versions.
- Image [`apache/kafka:4.3.0`](https://hub.docker.com/r/apache/kafka) (arm64 ✓); UI [`ghcr.io/kafbat/kafka-ui`](https://github.com/kafbat/kafka-ui) (maintained fork, arm64 ✓).
- Client: [`@confluentinc/kafka-javascript`](https://github.com/confluentinc/confluent-kafka-javascript) 1.10.x —
  GA, librdkafka-based, KafkaJS-compatible API ([migration notes](https://github.com/confluentinc/confluent-kafka-javascript/blob/master/MIGRATION.md):
  `kafkaJS{}` config block; `fromBeginning`/`autoCommit` live in consumer config; stop via `disconnect()`).
  Chosen over kafkajs (unmaintained since 2023, [group-coordination issues vs 4.x brokers](https://github.com/tulios/kafkajs/issues/1752)).
