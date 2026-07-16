// Shared client factory + constants for the Kafka stand.
//
// Client choice (verified 2026-07-16): kafkajs is unmaintained since 2023 and Kafka 4.0
// removed old protocol API versions (KIP-896) — @confluentinc/kafka-javascript is the
// maintained, librdkafka-based client with a KafkaJS-compatible API. The differences that
// matter here: config lives in a kafkaJS{} block, fromBeginning/autoCommit are CONSUMER
// config (not per-subscribe/run), and consumers are stopped via disconnect().

import { KafkaJS } from '@confluentinc/kafka-javascript';

export const BROKERS = [process.env.KAFKA_BROKER ?? 'localhost:9092'];

/** The event log of Task 2: dialog events, partitioned by dialogId. */
export const TOPIC = 'dialog.events';
/** Short-retention topic for scenario 04 (retention.ms=30s, segment.ms=15s). */
export const SHORT_TOPIC = 'dialog.events.short';

export function mkKafka(clientId: string): KafkaJS.Kafka {
  return new KafkaJS.Kafka({ kafkaJS: { brokers: BROKERS, clientId, logLevel: KafkaJS.logLevel.NOTHING } });
}

export const now = (): string => new Date().toISOString().slice(11, 23);
export const log = (msg: string): void => {
  console.log(`[${now()}] ${msg}`);
};
export const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** A dialog event as Task 2 would emit it. */
export type DialogEvent = {
  type: 'dialog.opened' | 'message.received' | 'message.sent' | 'dialog.assigned' | 'dialog.closed';
  dialogId: string;
  seq: number;
};

export const encode = (e: DialogEvent): { key: string; value: string } => ({
  key: e.dialogId,
  value: JSON.stringify(e),
});
