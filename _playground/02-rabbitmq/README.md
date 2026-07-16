# 02-rabbitmq — the smart broker

> Feeds guide modules **M5** (failures/DLQ) and **M13** (transport matrix).
> Infra: a real broker **server** with a management UI — routing, acking and retry-counting
> live broker-side. Compare: in `01-bullmq` all of that was your library code over Redis.

## Run

```bash
npm install
npm run up            # rabbitmq:4.3-management, waits for healthcheck
npm run s01           # scenarios are self-contained (producer + consumers in one script)
```

Management UI: **http://localhost:15672** (guest/guest). Keep it open next to the scenarios.
`npm run down` removes the container and its data.

## What to feel (the checklist)

- [ ] **s01 · topology.** The producer publishes to an **exchange** and never names a queue.
      Watch one `order.failed` land in three queues via three bindings (`#`, `order.*`, `*.failed`),
      and the unroutable `push` message silently vanish. Routing is broker configuration, not code.
      In the UI: *Exchanges → events.topic → Bindings* — the topology is inspectable, live.
- [ ] **s02 · ack & prefetch.** prefetch(30) hoards a pile of unacked messages; prefetch(1) flows
      fairly. Then a consumer dies with 5 unacked messages — the broker requeues them and the
      next consumer sees **`redelivered=true`**: at-least-once, told to your face.
      In the UI: *Queues → demo.work* — watch **Unacked** spike and fall.
- [ ] **s03 · DLX & poison.** A message that always crashes its consumer would loop forever.
      The **quorum queue** counts deliveries (`x-delivery-count`); past `x-delivery-limit: 3`
      the broker dead-letters it through the DLX into `demo.orders.dlq` — with the whole story
      in headers. Since RabbitMQ 4.0 the delivery limit even **defaults to 20** — poison
      handling is opt-out now. The consumer wrote zero retry-counting code.
- [ ] **s04 · strict priorities (4.3).** Three clean bands: priority 9 → unmarked (treated
      as **4**) → priority 1. New in 4.3: quorum queues do **32 strict levels**; in 4.0–4.2 there
      were only two approximate bands, before 4.0 — none. `x-max-priority` is classic-queues-only
      and ignored here.

## Try to break it

- In s01, add a binding `order.#` vs `order.*` and publish `order.item.added` — feel the
  one-word vs any-words difference.
- In s03, set `x-delivery-limit: 100` and watch the poison message loop (CPU spins, good
  orders behind it still fine because prefetch(1) + requeue-at-tail — then imagine prefetch 50).
- In s04, move `unmarked` publishes to priority 5 — your "high" traffic below 5 just got outranked
  by traffic nobody marked. That's why "mark EVERYTHING or mark NOTHING" is the honest policy.
- Direction drill: OTP here = priority **9**; OTP in stand 01 (BullMQ) = priority **1**.
  Say out loud why both are "high". Now you'll never mix them up in prod.

## Facts & sources (verified 2026-07-16)

- [RabbitMQ 4.3 highlights](https://www.rabbitmq.com/blog/2026/04/23/rabbitmq-4.3-release) —
  32 strict priority levels in quorum queues; unmarked messages = priority 4; per-priority counts in the UI.
- [Priority support](https://www.rabbitmq.com/docs/priority) — `x-max-priority` is classic-only.
- [Quorum queues](https://www.rabbitmq.com/docs/quorum-queues) — `x-delivery-count`,
  `x-delivery-limit` (default 20 since 4.0), dead-lettering.
- [amqplib 2.x](https://github.com/amqp-node/amqplib/blob/main/CHANGELOG.md) — promise API, bundled
  TS types, `handler-error` event (registered in `src/util.ts`), Node ≥ 18.
- Image `rabbitmq:4.3-management` (arm64 ✓, pushed 2026-07).
