import type { Module } from '../types';

/*
 * M7 · AI QC on an event log — partitions, consumer groups & 30-day replay (Task 2, part 2 of 3).
 * ★ signature module (hosts the `consumer-groups` sim).
 * Facts web-verified 2026-07-16 (see `sources`): ordering is guaranteed only WITHIN a partition;
 * the default partitioner routes by murmur2(key) % partitions (no key → sticky/round-robin, no order).
 * KIP-848 next-gen rebalance protocol is GA in Kafka 4.0, enabled server-side, incremental/broker-driven;
 * consumers OPT IN via group.protocol=consumer (classic remains the client default in 4.x). Offsets live
 * in the internal __consumer_offsets topic; lag = log-end-offset − committed-offset. Aligns with stand 03.
 */
export const m7: Module = {
  id: 'm7-consumers-replay',
  num: 7,
  section: 's2-event-log',
  order: 2,
  level: 'senior',
  signature: true,
  title: { en: 'Partitions, consumer groups & 30-day replay', uk: 'Партиції, consumer groups і replay за 30 днів' },
  tagline: {
    en: 'Ordering per dialog via partition keys, four groups with independent offsets, and re-scoring a month without stopping live.',
    uk: 'Порядок у межах діалогу через ключ партиції, чотири групи з незалежними offsets і перерахунок місяця без зупинки live.',
  },
  readMins: 15,
  mentalModel: {
    en: 'Offsets are bookmarks, not receipts: every group reads the same book at its own page — replay is just moving your bookmark back.',
    uk: 'Offsets — це закладки, а не квитанції: кожна група читає ту саму книжку на своїй сторінці — replay це лише пересунути закладку назад.',
  },
  topics: [
    {
      id: 'partition-key-is-ordering',
      title: { en: 'The partition key is the ordering contract', uk: 'Ключ партиції — це контракт порядку' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Kafka guarantees order in exactly one place: **within a single partition**. There is no global order across a topic, and asking for one throws away all parallelism. The producer chooses a record’s partition by hashing its **key** — the default partitioner is `murmur2(key) % numPartitions` — so **every record with the same key lands in the same partition and keeps its append order forever**. For Task 2 the key is the **`dialogId`**: all events of one conversation (`seq 0→4`) are totally ordered, while different dialogs interleave freely across the 3 partitions. That is *exactly* the ordering the QC needs — a compliance score reads a dialog in sequence — and *no more*: we never need a global order of all conversations, so we never pay for one. Drop the key and the partitioner spreads records round-robin/sticky: throughput is fine, but the ordering contract is gone. **No key, no order.** The subtle trap is that ordering and parallelism are the *same knob*: you get order within a key and parallelism across keys, so a single monster dialog is a **hot partition** — a real, physical limit worth naming out loud.',
            uk: 'Kafka гарантує порядок рівно в одному місці: **у межах однієї партиції**. Глобального порядку по topic немає, а вимога такого викидає весь паралелізм. Producer обирає партицію запису, хешуючи його **ключ** — стандартний partitioner це `murmur2(key) % numPartitions` — тож **кожен запис з тим самим ключем потрапляє в ту саму партицію й тримає порядок додавання назавжди**. У Задачі 2 ключ — це **`dialogId`**: усі події однієї розмови (`seq 0→4`) повністю впорядковані, а різні діалоги вільно чергуються по 3 партиціях. Це *саме* той порядок, що потрібен QC — оцінка compliance читає діалог послідовно — і *не більше*: глобальний порядок усіх розмов нам не потрібен ніколи, тож ми за нього й не платимо. Приберіть ключ — і partitioner розкидає записи round-robin/sticky: throughput нормальний, але контракт порядку зник. **Немає ключа — немає порядку.** Тонка пастка: порядок і паралелізм — це *та сама ручка*: ви маєте порядок у межах ключа й паралелізм між ключами, тож один монструозний діалог — це **hot partition**, реальна фізична межа, яку варто назвати вголос.',
          },
        },
        {
          kind: 'code',
          lang: 'typescript',
          code: `// The key IS the ordering contract. Same dialogId → same partition → seq stays in order.
await producer.send({
  topic: 'dialog.events',
  messages: [{ key: e.dialogId, value: encode(e) }],  // murmur2(key) % 3 picks the partition
});
// No key → sticky/round-robin partitioning → high throughput, ZERO ordering guarantee:
await producer.send({ topic: 'dialog.events', messages: [{ value: encode(e) }] }); // don't, for dialog events`,
          note: {
            en: 'Changing `numPartitions` later re-hashes keys, so a dialog’s future events can move to a different partition than its past ones — ordering continuity breaks. That is why partition count is a day-one decision (M6), not a scaling knob.',
            uk: 'Зміна `numPartitions` згодом перехешовує ключі, тож майбутні події діалогу можуть переїхати в іншу партицію, ніж минулі — тяглість порядку ламається. Тому кількість партицій — рішення першого дня (M6), а не ручка масштабування.',
          },
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'Ordering is per-partition — pick the key for the unit that must stay ordered', uk: 'Порядок — на партицію; обирайте ключ під одиницю, що має лишатись упорядкованою' },
          md: {
            en: 'The key defines both your ordering unit and your smallest unit of parallelism. `dialogId` is right for Task 2: dialogs are independent, so cross-dialog interleaving is harmless and each dialog stays ordered. Keying by `tenantId` instead would serialize a whole tenant into one partition (a giant tenant = a hot partition and a throughput cliff); keying by nothing loses order entirely. Choose the key = “the thing whose events must not be reordered,” then check no single value of it is hot.',
            uk: 'Ключ визначає і вашу одиницю порядку, і найменшу одиницю паралелізму. `dialogId` правильний для Задачі 2: діалоги незалежні, тож міждіалогове чергування нешкідливе, а кожен діалог лишається впорядкованим. Ключ за `tenantId` натомість серіалізував би цілого tenant’а в одну партицію (гігантський tenant = hot partition і обрив throughput); ключ ні за чим — губить порядок повністю. Обирайте ключ = «те, чиї події не можна переставляти», а тоді перевірте, що жодне його значення не гаряче.',
          },
        },
      ],
    },
    {
      id: 'consumer-groups-and-offsets',
      title: { en: 'Groups & offsets: fan-out across, compete within', uk: 'Groups і offsets: fan-out між, конкуренція всередині' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'A **consumer group** is a set of members sharing one `group.id`; the group’s **offsets** — one per partition — live in Kafka’s internal `__consumer_offsets` topic. Two axes govern everything. **Across groups = fan-out**: each group owns its own offsets, so QC, dashboard, archiver and ML each independently see 100% of events (M6’s four readers). **Within a group = competition**: each partition is owned by **exactly one member at a time**, so adding members splits the partitions and shares the load — until you hit the ceiling, because parallelism within a group is **capped by partition count** (3 partitions ⇒ a 4th member sits idle). Offsets are **bookmarks, not receipts**: committing an offset records “this group has read up to here,” it neither consumes nor deletes anything. When membership changes, Kafka **rebalances** — reassigns partitions to members. The modern protocol (**KIP-848**, GA in Kafka 4.0, enabled server-side) makes this **incremental and broker-driven**: only the partitions that actually move are paused, instead of the old “stop-the-world” where every member revoked everything. Clients opt in with `group.protocol=consumer`; the classic protocol is still the client default in 4.x, so knowing both exists is the senior detail.',
            uk: '**Consumer group** — це набір членів зі спільним `group.id`; **offsets** групи — по одному на партицію — живуть у внутрішньому topic Kafka `__consumer_offsets`. Усім керують дві осі. **Між групами = fan-out**: кожна група володіє власними offsets, тож QC, dashboard, archiver і ML кожен незалежно бачать 100% подій (чотири читачі з M6). **Всередині групи = конкуренція**: кожна партиція належить **рівно одному членові одночасно**, тож додавання членів ділить партиції й розподіляє навантаження — доки не впертись у стелю, бо паралелізм усередині групи **обмежений кількістю партицій** (3 партиції ⇒ 4-й член простоює). Offsets — це **закладки, а не квитанції**: коміт offset фіксує «ця група прочитала до сюди», він нічого не споживає й не видаляє. Коли склад членів змінюється, Kafka робить **rebalance** — перепризначає партиції членам. Сучасний протокол (**KIP-848**, GA у Kafka 4.0, увімкнений на боці сервера) робить це **інкрементально й з боку broker’а**: паузяться лише партиції, що справді переїжджають, замість старого «stop-the-world», де кожен член віддавав усе. Клієнти опт-іняться через `group.protocol=consumer`; класичний протокол досі клієнтський дефолт у 4.x, тож знати про обидва — сеньйорська деталь.',
          },
        },
        {
          kind: 'sim',
          sim: 'consumer-groups',
          caption: {
            en: '★ Drive it yourself: key three dialogs onto 3 partitions and watch order hold; add a second QC member and watch the rebalance split partitions (and a 4th sit idle); spin up a replay group and watch two bookmarks move through one log while lag drains.',
            uk: '★ Покеруйте самі: розкладіть три діалоги ключем на 3 партиції й побачте, що порядок тримається; додайте другого члена QC і побачте, як rebalance ділить партиції (а 4-й простоює); підніміть replay-групу й побачте, як дві закладки рухаються одним логом, поки lag стікає.',
          },
        },
        {
          kind: 'compare',
          a: { en: 'Across groups (fan-out)', uk: 'Між групами (fan-out)' },
          b: { en: 'Within a group (competition)', uk: 'Всередині групи (конкуренція)' },
          rows: [
            [
              { en: 'Who sees an event', uk: 'Хто бачить подію' },
              { en: 'Every group sees all of it (own offsets)', uk: 'Кожна група бачить усе (власні offsets)' },
              { en: 'Exactly one member of the group', uk: 'Рівно один член групи' },
            ],
            [
              { en: 'Scaling knob', uk: 'Ручка масштабування' },
              { en: 'Add a group id = a new independent reader', uk: 'Додати group id = новий незалежний читач' },
              { en: 'Add a member = split partitions, share load', uk: 'Додати члена = поділити партиції, ділити навантаження' },
            ],
            [
              { en: 'Ceiling', uk: 'Стеля' },
              { en: 'None — groups are cheap and independent', uk: 'Немає — групи дешеві й незалежні' },
              { en: 'Partition count (extra members idle)', uk: 'Кількість партицій (зайві члени простоюють)' },
            ],
            [
              { en: 'Failure of one reader', uk: 'Відмова одного читача' },
              { en: 'Others unaffected (separate offsets)', uk: 'Інші не зачеплені (окремі offsets)' },
              { en: 'Its partitions rebalance to survivors', uk: 'Його партиції rebalance’яться на живих' },
            ],
          ],
        },
      ],
    },
    {
      id: 'replay-without-stopping-live',
      title: { en: 'Replay without stopping live', uk: 'Replay без зупинки live' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The hard Task-2 requirement: **re-score the last 30 days with a new model, without pausing live scoring**. Because offsets are per-group bookmarks, this is not a pipeline rebuild — it is a **new group**. Spin up `qc-replay-v2` reading from `earliest` (or `seek` to a 30-day-ago timestamp via `offsetsForTimes`); it races through the retained history at full speed and writes v2 scores, while `qc-live` sits at lag ≈ 0 and keeps scoring fresh events. **Two bookmarks in one book**, neither touching the other. Rollback is equally cheap: keep the old scores, delete the replay group — no data migration, no dual-write, no downtime. The blunt alternative — reset the live group’s offsets to `earliest` — also replays, but it re-scores *in place*, couples replay to live, and has no rollback. The new-group pattern is the kind one, and it generalizes: a scoring bug, a new metric, a fresh model are all “start a group in the past.” Retention (M6) is the hard limit — you can only replay as far back as the 30-day window keeps.',
            uk: 'Тверда вимога Задачі 2: **перерахувати останні 30 днів новою моделлю, не спиняючи live-оцінку**. Оскільки offsets — це закладки на групу, це не перебудова пайплайна — це **нова група**. Підніміть `qc-replay-v2`, що читає з `earliest` (або `seek` на timestamp 30-денної давнини через `offsetsForTimes`); вона мчить retained-історією на повній швидкості й пише v2-оцінки, поки `qc-live` тримає lag ≈ 0 і оцінює свіжі події. **Дві закладки в одній книжці**, жодна не чіпає іншу. Rollback так само дешевий: лишіть старі оцінки, видаліть replay-групу — без міграції даних, без dual-write, без downtime. Груба альтернатива — скинути offsets live-групи на `earliest` — теж робить replay, але переоцінює *на місці*, звʼязує replay з live і не має rollback. Патерн нової групи — добрий, і він узагальнюється: баг оцінювання, нова метрика, свіжа модель — усе це «запусти групу в минулому». Retention (M6) — тверда межа: replay сягає лише настільки назад, наскільки тримає 30-денне вікно.',
          },
        },
        {
          kind: 'code',
          lang: 'typescript',
          code: `// Replay = a NEW group over the same log. Live keeps running, untouched.
const replay = kafka.consumer({ kafkaJS: { groupId: 'qc-replay-v2', fromBeginning: true } });
await replay.connect();
await replay.subscribe({ topics: ['dialog.events'] });

// Precise "last 30 days": translate a timestamp to per-partition offsets, then seek.
const since = Date.now() - 30 * 24 * 3600 * 1000;
// offsetsForTimes(topic, since) → { partition, offset }[]; seek each partition to its offset.
await replay.run({ eachMessage: async ({ message }) => scoreWithModelV2(message) });
// Rollback = replay.disconnect() + drop v2 scores. qc-live never noticed.`,
          note: {
            en: 'Live and replay differ only by `group.id` and start position — same code, same topic. That symmetry is why “reprocess history” stops being a project and becomes a command.',
            uk: 'Live і replay різняться лише `group.id` і стартовою позицією — той самий код, той самий topic. Ця симетрія й робить «переобробити історію» не проєктом, а командою.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Replay is organization-level undo', uk: 'Replay — це undo рівня організації' },
          md: {
            en: 'The deep value of a log is not throughput, it is that reprocessing is free. A new compliance rule, a smarter model, a metric someone forgot to compute in 2025 — each becomes “spin up a group from the past and let it catch up.” Systems built on queues answer these with backfill scripts and one-off ETL; systems built on a log answer with a `group.id`. Keep consumers idempotent (M6) and this superpower is always available; lose idempotency and replay doubles your side effects.',
            uk: 'Глибока цінність логу — не throughput, а те, що переобробка безкоштовна. Нове правило compliance, розумніша модель, метрика, яку хтось забув порахувати у 2025-му — кожне стає «підніми групу з минулого й дай наздогнати». Системи на чергах відповідають на це backfill-скриптами й разовим ETL; системи на лозі відповідають одним `group.id`. Тримайте consumers ідемпотентними (M6) — і ця суперсила завжди доступна; втратьте ідемпотентність — і replay подвоїть ваші side effects.',
          },
        },
      ],
    },
    {
      id: 'lag-as-a-dashboard',
      title: { en: 'Lag as a dashboard', uk: 'Lag як дашборд' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: '**Consumer lag = log-end-offset − committed-offset**, per partition, summed per group — and it is the single most useful number in a log system, because it is queue depth, health, and backpressure in one gauge. But its *meaning* depends on the group. For **`qc-live`**, lag is an **SLA alarm**: “scored within 15 min” means lag must stay under ~15 minutes of events, and rising lag says the LLM can’t keep up — page someone. For **`qc-replay-v2`**, lag starts at 30 days and **drains to zero** — it is a **progress bar**, not an alarm. For **ML**, a large, steady lag is **fine** (it reads offline). Same metric, three readings; knowing which is which is the senior skill. Two honesty notes: autocommit flushes every ~5 s, so committed offsets — and thus lag — move in ~5 s **steps** (that is display lag, not real backlog); and lag is measured in *messages*, so translate to time using throughput before you promise “15 minutes.” Read it from `kafka-consumer-groups --describe`, JMX `records-lag-max`, or kafbat UI (stand 03).',
            uk: '**Consumer lag = log-end-offset − committed-offset**, на партицію, підсумований на групу — і це найкорисніше число в лог-системі, бо це глибина черги, здоровʼя й backpressure в одному індикаторі. Але його *зміст* залежить від групи. Для **`qc-live`** lag — це **алярм по SLA**: «оцінено за 15 хв» означає, що lag має лишатись меншим за ~15 хвилин подій, а зростання lag каже, що LLM не встигає — будіть когось. Для **`qc-replay-v2`** lag стартує з 30 днів і **стікає до нуля** — це **прогрес-бар**, а не алярм. Для **ML** великий стабільний lag — **нормально** (читає офлайн). Одна метрика, три прочитання; знати, де яке, — сеньйорська навичка. Дві нотатки чесності: autocommit скидає щоп’ять секунд, тож закомічені offsets — і отже lag — рухаються **кроками** по ~5 с (це display lag, а не справжній backlog); і lag міряється в *повідомленнях*, тож переводьте в час через throughput, перш ніж обіцяти «15 хвилин». Читайте це з `kafka-consumer-groups --describe`, JMX `records-lag-max` або kafbat UI (стенд 03).',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'One number, three meanings — why you never alert on absolute lag alone.',
            uk: 'Одне число, три сенси — чому ніколи не алертять лише на абсолютний lag.',
          },
          head: [
            { en: 'Group', uk: 'Група' },
            { en: 'Healthy lag', uk: 'Здоровий lag' },
            { en: 'Lag means', uk: 'Lag означає' },
            { en: 'Alert on', uk: 'Алертити на' },
          ],
          rows: [
            [
              { en: 'qc-live', uk: 'qc-live' },
              { en: '≈ 0 (< 15 min of events)', uk: '≈ 0 (< 15 хв подій)' },
              { en: 'SLA headroom', uk: 'Запас по SLA' },
              { en: 'Rising for N minutes', uk: 'Зростання N хвилин' },
            ],
            [
              { en: 'qc-replay-v2', uk: 'qc-replay-v2' },
              { en: 'Huge, then draining', uk: 'Величезний, потім стікає' },
              { en: 'Progress bar', uk: 'Прогрес-бар' },
              { en: 'Not draining (stuck)', uk: 'Не стікає (застряг)' },
            ],
            [
              { en: 'ml-training', uk: 'ml-training' },
              { en: 'Large & steady', uk: 'Великий і стабільний' },
              { en: 'Offline by design', uk: 'Офлайн за задумом' },
              { en: 'Nothing (informational)', uk: 'Нічого (інформативно)' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'Alert on the derivative, and exclude replay groups', uk: 'Алертьте на похідну й виключайте replay-групи' },
          md: {
            en: 'A single “lag > 10k” rule pages you every time someone starts a legitimate replay. Alert instead on the *rate*: “`qc-live` lag rising for 5 minutes” catches a stalled LLM, while replay groups — whose whole job is huge, shrinking lag — are excluded by name or a label. The number that matters for health is dLag/dt of the live groups, not the absolute backlog of every group on the topic.',
            uk: 'Єдине правило «lag > 10k» будить вас щоразу, коли хтось запускає легітимний replay. Алертьте натомість на *швидкість*: «lag `qc-live` зростає 5 хвилин» ловить зупинений LLM, а replay-групи — чия вся робота у величезному спадному lag — виключаються за іменем чи міткою. Число, що важить для здоровʼя, — це dLag/dt живих груп, а не абсолютний backlog кожної групи на topic.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'Ordering exists only within a partition; the producer routes by murmur2(key) % partitions, so keying by dialogId orders each dialog and nothing more. No key, no order.',
      uk: 'Порядок існує лише в межах партиції; producer маршрутизує через murmur2(key) % partitions, тож ключ за dialogId впорядковує кожен діалог і не більше. Немає ключа — немає порядку.',
    },
    {
      en: 'Across groups is fan-out (each group sees 100% via its own offsets); within a group is competition (one member per partition), capped by partition count — a 4th member on 3 partitions idles.',
      uk: 'Між групами — fan-out (кожна бачить 100% через власні offsets); усередині групи — конкуренція (один член на партицію), обмежена кількістю партицій — 4-й член на 3 партиціях простоює.',
    },
    {
      en: 'Offsets are bookmarks in __consumer_offsets, not receipts — committing marks position, never consumes; KIP-848 (GA in 4.0, server-side) makes rebalances incremental and broker-driven.',
      uk: 'Offsets — це закладки в __consumer_offsets, а не квитанції — коміт фіксує позицію, ніколи не споживає; KIP-848 (GA у 4.0, на сервері) робить rebalance інкрементальним і з боку broker’а.',
    },
    {
      en: 'Replay = a new group from earliest/seek, running beside untouched live — reprocessing becomes a group.id, and rollback is deleting that group. Retention bounds how far back you can go.',
      uk: 'Replay = нова група з earliest/seek, що біжить поруч із незачепленим live — переобробка стає group.id, а rollback — це видалити ту групу. Retention обмежує, наскільки назад можна.',
    },
    {
      en: 'Lag = log-end − committed offset is queue depth, health and progress in one number — but alert on its rate for live groups and exclude replay groups, whose lag is huge on purpose.',
      uk: 'Lag = log-end − committed offset — це глибина черги, здоровʼя і прогрес в одному числі — але алертьте на його швидкість для живих груп і виключайте replay-групи, чий lag великий навмисне.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Expecting topic-wide ordering', uk: 'Очікувати порядок по всьому topic' },
      body: {
        en: 'Kafka orders within a partition, never across the topic. Code that assumes events A-then-B from different keys arrive in that order is wrong the moment they land in different partitions. Put anything that must stay ordered under one key; accept that everything else interleaves.',
        uk: 'Kafka впорядковує в межах партиції, ніколи не по всьому topic. Код, що припускає прихід подій A-потім-B з різних ключів саме в такому порядку, хибний щойно вони потраплять у різні партиції. Кладіть під один ключ усе, що має лишатись упорядкованим; погодьтеся, що решта чергується.',
      },
    },
    {
      title: { en: 'Adding members past the partition count', uk: 'Додавати членів понад кількість партицій' },
      body: {
        en: 'A group can parallelize only up to numPartitions; a 4th member on a 3-partition topic sits idle and “add more consumers” stops helping. Throughput headroom is set on day one by partition count (M6), so scale the topic’s partitions, not just the consumer replicas.',
        uk: 'Група паралелиться лише до numPartitions; 4-й член на topic із 3 партицій простоює, і «додай ще consumers» перестає допомагати. Запас throughput задається першого дня кількістю партицій (M6), тож масштабуйте партиції topic, а не лише репліки consumer’а.',
      },
    },
    {
      title: { en: 'Replaying by resetting the live group', uk: 'Робити replay скиданням live-групи' },
      body: {
        en: 'Resetting qc-live’s offsets to earliest does replay — and re-scores in place, stalls fresh scoring, and has no rollback. Replay with a NEW group so live is untouched and rollback is “delete the group.” Reset-in-place is the blunt tool for emergencies, not the design.',
        uk: 'Скидання offsets qc-live на earliest робить replay — і переоцінює на місці, спиняє свіжу оцінку й не має rollback. Робіть replay НОВОЮ групою, щоб live лишався незачепленим, а rollback був «видалити групу». Reset-на-місці — грубий інструмент для аварій, не дизайн.',
      },
    },
    {
      title: { en: 'Paging on absolute lag', uk: 'Будити людей на абсолютний lag' },
      body: {
        en: 'A “lag > N” alert fires on every legitimate replay and on ML’s permanent offline backlog, training the team to ignore it. Alert on lag’s rate for live groups only; treat replay/offline lag as a progress bar. The health signal is dLag/dt, not the raw backlog.',
        uk: 'Алерт «lag > N» спрацьовує на кожен легітимний replay і на постійний офлайн-backlog ML, привчаючи команду його ігнорувати. Алертьте на швидкість lag лише для живих груп; replay/офлайн lag тримайте як прогрес-бар. Сигнал здоровʼя — це dLag/dt, а не сирий backlog.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'Task 2 needs per-dialog ordering but 2000 events/s of throughput. How do partitions and keys give you both, and where’s the limit?',
        uk: 'Задачі 2 потрібен порядок у межах діалогу, але throughput 2000 подій/с. Як партиції й ключі дають і те, і те, і де межа?',
      },
      a: {
        en: 'Key by dialogId: murmur2(key)%partitions sends every event of one dialog to one partition, which is totally ordered, while different dialogs spread across partitions for parallelism. So I get ordering exactly where I need it (per dialog) and concurrency everywhere else — the same knob. The limit is twofold: a single hot dialog serializes onto one partition (a hot partition), and a consumer group can’t parallelize past partition count. Both push the day-one partition decision: enough partitions for peak throughput and for the widest consumer I’ll ever run, since re-partitioning later re-hashes keys and breaks ordering continuity.',
        uk: 'Ключ за dialogId: murmur2(key)%partitions шле кожну подію одного діалогу в одну партицію, яка повністю впорядкована, а різні діалоги розходяться по партиціях заради паралелізму. Тож я маю порядок саме там, де треба (на діалог), і конкурентність усюди інде — та сама ручка. Межа подвійна: один гарячий діалог серіалізується в одну партицію (hot partition), а consumer group не паралелиться понад кількість партицій. Обидва тиснуть на рішення першого дня: досить партицій під піковий throughput і під найширшого consumer’а, який я колись запущу, бо репартиціювання згодом перехешовує ключі й ламає тяглість порядку.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'Walk me through re-scoring 30 days with a new model while live QC keeps running. What breaks if you get it wrong?',
        uk: 'Проведіть мене перерахунком 30 днів новою моделлю, поки live QC працює. Що ламається, якщо зробити неправильно?',
      },
      a: {
        en: 'Start a new group qc-replay-v2 from earliest (or seek to now−30d via offsetsForTimes), writing v2 scores; qc-live is a separate group with separate offsets, so it never notices. Two bookmarks, one log. Rollback is deleting the replay group. The wrong way is resetting qc-live’s offsets to earliest — that stalls fresh scoring, re-scores in place, and can’t roll back; the customer-facing SLA breaks while you reprocess. The other failure is non-idempotent scoring: if writing a score isn’t keyed/upsert, replay doubles every score. And you can only go back as far as retention keeps — beyond 30 days there’s nothing to replay.',
        uk: 'Запускаю нову групу qc-replay-v2 з earliest (або seek на now−30d через offsetsForTimes), що пише v2-оцінки; qc-live — окрема група з окремими offsets, тож нічого не помічає. Дві закладки, один лог. Rollback — видалити replay-групу. Неправильний шлях — скинути offsets qc-live на earliest: це спиняє свіжу оцінку, переоцінює на місці й не відкочується; клієнтський SLA ламається, поки ви переобробляєте. Інша відмова — не-ідемпотентна оцінка: якщо запис оцінки не за ключем/не upsert, replay подвоює кожну оцінку. І назад можна лише настільки, наскільки тримає retention — за 30 днів replay’ити нічого.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'Your on-call gets paged “consumer lag 1.2M.” What do you need to know before treating it as an incident?',
        uk: 'Ваш on-call отримує пейдж «consumer lag 1.2M». Що треба знати, перш ніж вважати це інцидентом?',
      },
      a: {
        en: 'Which group. 1.2M on qc-replay-v2 is a healthy progress bar — a replay is running and draining. 1.2M on ml-training is normal — it reads offline. 1.2M on qc-live and rising is a real incident — the LLM stage can’t keep up and the 15-minute SLA is at risk; I’d check the scoring workers, the model endpoint’s rate limits, and whether a bad batch is stuck. That’s why the alert should have been on qc-live’s lag *rate*, excluding replay/offline groups, not a blanket absolute threshold. Absolute lag without the group name is noise.',
        uk: 'Яка група. 1.2M на qc-replay-v2 — це здоровий прогрес-бар: replay біжить і стікає. 1.2M на ml-training — норма: читає офлайн. 1.2M на qc-live, що зростає, — справжній інцидент: стадія LLM не встигає, 15-хвилинний SLA під ризиком; я б перевірив scoring-workers, rate limits ендпойнта моделі й чи не застряг поганий батч. Тому алерт мав бути на *швидкість* lag qc-live, з виключенням replay/офлайн-груп, а не глобальний абсолютний поріг. Абсолютний lag без імені групи — це шум.',
      },
      level: 'staff',
    },
  ],
  seeAlso: ['m6-event-log', 'm8-llm-pipeline', 'm13-transport-matrix'],
  sources: [
    { title: 'Apache Kafka — Consumer Rebalance Protocol (KIP-848, server-side default in 4.x)', url: 'https://kafka.apache.org/41/operations/consumer-rebalance-protocol/' },
    { title: 'Confluent — KIP-848: the next-gen consumer rebalance protocol', url: 'https://www.confluent.io/blog/kip-848-consumer-rebalance-protocol/' },
    { title: 'Apache Kafka 4.0 release announcement (KRaft-only; new protocol GA)', url: 'https://kafka.apache.org/blog/2025/03/18/apache-kafka-4.0.0-release-announcement/' },
    { title: 'Apache Kafka — design: consumers, groups, offsets & ordering', url: 'https://kafka.apache.org/documentation/#intro_consumers' },
    { title: 'Confluent — consumer configs (auto-commit interval → lag moves in steps)', url: 'https://docs.confluent.io/platform/current/installation/configuration/consumer-configs.html' },
  ],
};
