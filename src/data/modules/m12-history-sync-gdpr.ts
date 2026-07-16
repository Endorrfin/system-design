import type { Module } from '../types';

/*
 * M12 · Dialog history & search — outbox sync, tiering, exports & GDPR-delete (Task 4, part 2 of 2).
 * ★ signature module (hosts the `outbox-indexer` sim) + the `search-tiering` figure.
 * Facts web-verified 2026-07-16 (see `sources`): the dual-write problem is closed by a transactional
 * OUTBOX (intent committed in the same PG tx) with an at-least-once, idempotent (message-id keyed)
 * relay; Debezium's Outbox Event Router is the CDC/WAL alternative (cols id/aggregatetype/aggregateid/
 * type/payload). OpenSearch ISM transitions time-based indices hot→warm→cold by min_index_age and can
 * snapshot to S3 (repository-s3). Deep from/size paging caps at index.max_result_window (10k) → use
 * search_after/PIT. GDPR Art.17 = erase "without undue delay" (task: ≤30 days) from every store.
 * Aligns with playground stand 05 (pg-opensearch-s3).
 */
export const m12: Module = {
  id: 'm12-history-sync-gdpr',
  num: 12,
  section: 's4-history',
  order: 2,
  level: 'senior',
  signature: true,
  title: { en: 'Outbox sync, tiering, exports & GDPR-delete', uk: 'Outbox-синк, tiering, експорти і GDPR-delete' },
  tagline: {
    en: 'Reliable PG→index sync, hot/warm/cold by age, 500k-row exports as jobs, and erasing a person from every layer.',
    uk: 'Надійний синк PG→index, hot/warm/cold за віком, експорти на 500 тис. рядків як jobs і стирання людини з усіх шарів.',
  },
  readMins: 15,
  mentalModel: {
    en: 'Deletion is a workflow, not a DELETE: it must visit every projection the data ever reached — truth, index, exports, archives.',
    uk: 'Видалення — це workflow, а не DELETE: воно мусить відвідати кожну проєкцію, куди дані колись дійшли, — істину, index, експорти, архіви.',
  },
  topics: [
    {
      id: 'outbox-vs-cdc',
      title: { en: 'Keeping the projection in sync: outbox vs CDC', uk: 'Тримати проєкцію в синку: outbox проти CDC' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Postgres and OpenSearch are two systems with no shared transaction, so the tempting code — *write the message to PG, then index it* — has a hole exactly the width of a crash. Die between the two calls and the message is durable in PG but missing from search **forever**, a silent gap no error surfaces. This is the **dual-write problem**, and it has two honest fixes. The **transactional outbox**: in the *same* PG transaction that inserts the message, insert a row into an `outbox` table describing “index this”; both commit or neither does. A separate **relay** then polls unpublished outbox rows, bulk-indexes them, and marks them published — **at-least-once** delivery, made safe by an **idempotent** write (the OpenSearch `_id` *is* the message id, so a re-delivered doc overwrites rather than duplicates). The alternative is **CDC** (change data capture): Debezium tails the Postgres **WAL** and streams row changes to an indexer; its Outbox Event Router reads that same outbox table from the log instead of by polling. Outbox is app-level and needs no new infrastructure — you already have Postgres, and a poller is a cron loop. CDC is infrastructure-level (Debezium + Kafka Connect) but captures *every* change, even ones you forgot to emit. For Task 4 the honest default is the **outbox** — a Kafka+Debezium stack is a lot of moving parts to buy just to copy rows into a search index — with CDC named as the scale-up when the poller stops keeping pace.',
            uk: 'Postgres і OpenSearch — дві системи без спільної транзакції, тож спокуслива код-послідовність — *записати повідомлення в PG, потім заіндексувати* — має діру рівно завширшки з падіння. Помри між двома викликами — і повідомлення довговічне в PG, але відсутнє в пошуку **назавжди**, тиха діра, якої жодна помилка не показує. Це **проблема dual-write**, і в неї два чесні фікси. **Transactional outbox**: у *тій самій* PG-транзакції, що вставляє повідомлення, вставити рядок у таблицю `outbox` з описом «заіндексуй це»; коммітяться обидва або жоден. Окремий **relay** тоді опитує неопубліковані outbox-рядки, bulk-індексує їх і позначає опублікованими — доставка **at-least-once**, убезпечена **ідемпотентним** записом (OpenSearch `_id` *і є* id повідомлення, тож передоставлений документ перезаписує, а не дублює). Альтернатива — **CDC** (change data capture): Debezium читає Postgres **WAL** і стрімить зміни рядків в indexer; його Outbox Event Router читає ту саму outbox-таблицю з логу, а не опитуванням. Outbox — app-level і не потребує нової інфри — Postgres у тебе вже є, а poller — це cron-цикл. CDC — infra-level (Debezium + Kafka Connect), але ловить *кожну* зміну, навіть ту, яку ти забув емітнути. Для Задачі 4 чесний default — **outbox** (стек Kafka+Debezium — забагато рухомих частин, щоб купувати його лише для копіювання рядків у пошуковий index) — а CDC назвати як scale-up, коли poller перестає встигати.',
          },
        },
        {
          kind: 'compare',
          a: { en: 'Transactional outbox (app relay)', uk: 'Transactional outbox (app-relay)' },
          b: { en: 'CDC (Debezium / WAL)', uk: 'CDC (Debezium / WAL)' },
          rows: [
            [
              { en: 'Where “index this” is captured', uk: 'Де фіксується «заіндексуй це»' },
              { en: 'An outbox row in the same PG tx', uk: 'Outbox-рядок у тій самій PG-tx' },
              { en: 'The WAL — every committed change', uk: 'WAL — кожна закомічена зміна' },
            ],
            [
              { en: 'Extra infrastructure', uk: 'Додаткова інфра' },
              { en: 'None — a poller + your DB', uk: 'Нема — poller + твоя БД' },
              { en: 'Debezium + Kafka Connect', uk: 'Debezium + Kafka Connect' },
            ],
            [
              { en: 'Catches changes you forgot to emit', uk: 'Ловить зміни, які забув емітнути' },
              { en: 'No — only what you write to outbox', uk: 'Ні — лише те, що пишеш в outbox' },
              { en: 'Yes — it reads the log itself', uk: 'Так — читає сам лог' },
            ],
            [
              { en: 'Delivery contract', uk: 'Контракт доставки' },
              { en: 'At-least-once + idempotent _id', uk: 'At-least-once + ідемпотентний _id' },
              { en: 'At-least-once + idempotent _id', uk: 'At-least-once + ідемпотентний _id' },
            ],
            [
              { en: 'Right call for Task 4', uk: 'Правильний вибір для Задачі 4' },
              { en: 'Yes — you already have Postgres', uk: 'Так — Postgres у тебе вже є' },
              { en: 'The scale-up when polling lags', uk: 'Scale-up, коли polling відстає' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'The invariant, not the tool, is what matters', uk: 'Важливий інваріант, а не інструмент' },
          md: {
            en: 'Outbox and CDC differ in mechanism but share the one property that makes sync reliable: the message and the intent-to-index **commit together**, and delivery to the index is **at-least-once made safe by an idempotent write**. Get that invariant and you can never silently lose a document; miss it — a bare dual-write — and no amount of retries saves the message that died between the two calls. Pick the tool by operational weight; defend the invariant either way.',
            uk: 'Outbox і CDC різняться механізмом, але ділять єдину властивість, що робить синк надійним: повідомлення й намір-заіндексувати **коммітяться разом**, а доставка в index — **at-least-once, убезпечена ідемпотентним записом**. Матимеш цей інваріант — ніколи тихо не втратиш документ; проґавиш його — голий dual-write — і жодні retry не врятують повідомлення, що вмерло між двома викликами. Обирай інструмент за вагою ops; інваріант захищай у будь-якому разі.',
          },
        },
      ],
    },
    {
      id: 'index-lag-and-rebuild',
      title: { en: 'Index lag & rebuild: driving the outbox-indexer', uk: 'Lag index’а і rebuild: керуємо outbox-indexer’ом' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The relay runs forever, and its **lag** — outbox rows written but not yet indexed — is the thing to watch. Under a broadcast wave from Task 1 (up to **2000 events/s**), the indexer falls behind, lag climbs, then drains once the wave passes; and that is **fine**, because Task 4’s search consistency is explicitly allowed to **lag ≤30 s**. You keep it bounded with **backpressure done right**: batch outbox rows into one OpenSearch `_bulk` call (hundreds per round-trip, not one HTTP request per doc), size the poll, and add relay parallelism if a single worker cannot keep the drain rate above the fill rate. The other half of this topic is the payoff of “the index is disposable”: **rebuild**. Re-score changed a field, a mapping needs to change, or the index simply got corrupted — you do **not** patch it in place. You build a fresh `messages_v2` from `SELECT … FROM messages`, bulk-load it while `messages_v1` keeps serving live search, then **swap the alias atomically** (`remove v1, add v2` in one call). Search never goes dark; the old index is dropped after. The sim below lets you feel all of it — push the producer rate past the indexer rate and watch lag build, then drain; trigger a rebuild and watch the alias cut over; re-run the indexer and watch the doc count *not* move, because the id-keyed write is idempotent.',
            uk: 'Relay працює вічно, і його **lag** — outbox-рядки, записані, але ще не заіндексовані, — це те, за чим стежиш. Під розсилковою хвилею із Задачі 1 (до **2000 подій/с**) indexer відстає, lag росте, потім спадає, щойно хвиля минула; і це **нормально**, бо консистентність пошуку Задачі 4 явно дозволена **відставати ≤30 с**. Тримаєш його обмеженим через **правильний backpressure**: батчиш outbox-рядки в один OpenSearch `_bulk` (сотні на round-trip, не один HTTP-запит на документ), розміряєш poll і додаєш паралелізм relay, якщо один worker не тримає швидкість зливу вище швидкості наповнення. Друга половина теми — виграш від «index одноразовий»: **rebuild**. Змінилась оцінка поля, треба змінити mapping чи index просто зіпсувався — ти **не** латаєш його на місці. Ти будуєш свіжий `messages_v2` із `SELECT … FROM messages`, bulk-вантажиш його, поки `messages_v1` далі обслуговує живий пошук, а тоді **атомарно перемикаєш alias** (`remove v1, add v2` одним викликом). Пошук ніколи не гасне; старий index викидаєш після. Сим нижче дає це все відчути — жени rate producer’а понад rate indexer’а й дивись, як lag росте, потім спадає; тригерни rebuild і побач, як alias перемикається; перезапусти indexer і побач, що doc count *не* рухається, бо запис за ключем id ідемпотентний.',
          },
        },
        {
          kind: 'sim',
          sim: 'outbox-indexer',
          caption: {
            en: '★ Drive it yourself: push events into the outbox faster than the indexer drains them and watch lag build, then bulk-drain; hit Rebuild to reindex from Postgres and swap the alias with search never going dark.',
            uk: '★ Покеруй сам: штовхай події в outbox швидше, ніж indexer їх зливає, і дивись, як lag росте, потім bulk-зливається; тисни Rebuild, щоб переіндексувати з Postgres і перемкнути alias, поки пошук жодного разу не гасне.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Rebuild is the disaster-recovery plan, not an incident', uk: 'Rebuild — це план відновлення, а не інцидент' },
          md: {
            en: 'Because every document is reconstructable from Postgres, “the search index is broken” is never a data-loss event — it is a *reindex*. Keep the rebuild path warm: a script that creates a fresh versioned index, streams `SELECT … FROM messages` into `_bulk`, and swaps a read alias. That one capability turns three separate scary problems — a bad mapping change, a corrupted shard, a re-score of history — into the same boring, tested procedure you can run on a Tuesday afternoon.',
            uk: 'Оскільки кожен документ відтворюваний із Postgres, «пошуковий index зламався» — ніколи не подія втрати даних, це *reindex*. Тримай шлях відбудови теплим: скрипт, що створює свіжий версіонований index, стрімить `SELECT … FROM messages` у `_bulk` і перемикає read-alias. Ця одна здатність перетворює три окремі страшні проблеми — погана зміна mapping’а, зіпсований шард, переоцінка історії — на ту саму нудну, перевірену процедуру, яку запускаєш у вівторок по обіді.',
          },
        },
      ],
    },
    {
      id: 'hot-warm-cold-tiering',
      title: { en: 'Tiering by age: hot, warm, cold', uk: 'Tiering за віком: hot, warm, cold' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Two years of searchable messages kept all on fast storage is a bill nobody should pay, and the access pattern hands you the fix for free: the **fresh 3 months are searched ~20× more often** than everything older. So **tier by age**. Roll the index over **monthly** — `messages-2026-07`, `messages-2026-08` — and let OpenSearch **ISM** (Index State Management) move each index through states by **`min_index_age`**: **HOT** (recent, on fast SSD nodes, full replicas — most queries land here), **WARM** (older, cheaper nodes, fewer replicas, force-merged to fewer segments), **COLD** (oldest, **snapshot to S3** via the repository-s3 plugin, restored on the rare deep query), and finally **delete** once past retention. A single read **alias** spans the hot+warm indices so a normal search hits only the recent tiers; the “last 2 years” query is the exception that pays to touch cold. Postgres, the source of truth, tiers the same way underneath — `messages` is **partitioned by month**, so old partitions detach to cheap storage or archive without touching the hot ones. The policy is not an ops afterthought; “fresh 3 months searched 20× more” is a product statement, and ISM is that sentence written as configuration.',
            uk: 'Два роки пошукових повідомлень, тримані всі на швидкому сховищі, — це рахунок, якого ніхто не мусить платити, а патерн доступу дає фікс безкоштовно: **свіжі 3 місяці шукають ~20× частіше** за все старіше. Тож **тіруй за віком**. Перекочуй index **щомісяця** — `messages-2026-07`, `messages-2026-08` — і хай OpenSearch **ISM** (Index State Management) рухає кожен index станами за **`min_index_age`**: **HOT** (свіжий, на швидких SSD-вузлах, повні репліки — більшість запитів тут), **WARM** (старіший, дешевші вузли, менше реплік, force-merge до меншого числа сегментів), **COLD** (найстаріший, **snapshot у S3** через плагін repository-s3, відновлюється на рідкісний глибокий запит) і нарешті **delete** після retention. Єдиний read-**alias** охоплює hot+warm індекси, тож звичайний пошук б’є лише свіжі тіри; запит «останні 2 роки» — виняток, що платить за дотик до cold. Postgres, source of truth, тірує так само знизу — `messages` **партиціоновані по місяцях**, тож старі партиції відчіплюються на дешеве сховище чи архів, не чіпаючи гарячих. Політика — не ops-думка навздогін; «свіжі 3 місяці шукають 20× частіше» — це продуктова заява, а ISM — це те саме речення, записане конфігом.',
          },
        },
        {
          kind: 'figure',
          fig: 'search-tiering',
          caption: {
            en: 'Monthly indices age through ISM states by index age: HOT (SSD, most queries) → WARM (cheaper, fewer replicas) → COLD (snapshot in S3) → delete. One alias spans hot+warm; cost falls and latency rises left to right.',
            uk: 'Місячні індекси старіють станами ISM за віком: HOT (SSD, більшість запитів) → WARM (дешевше, менше реплік) → COLD (snapshot у S3) → delete. Один alias охоплює hot+warm; зліва направо ціна падає, latency росте.',
          },
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'Retention is a product decision priced in gigabytes', uk: 'Retention — це продуктове рішення, оцінене в гігабайтах' },
          md: {
            en: 'Nobody on the platform team should pick “2 years hot.” The owner of “how far back must search be instant, and how far back must it merely be possible” picks the tier boundaries, and each one is a line on the storage bill. Hot is fast and expensive, cold is slow and cheap, delete is free and irreversible. Put the age thresholds in front of whoever owns the compliance and cost trade-off — ISM only enforces the number they choose.',
            uk: 'Ніхто в платформній команді не має обирати «2 роки hot». Власник питання «наскільки назад пошук має бути миттєвим, а наскільки назад — лише можливим» обирає межі тірів, і кожна з них — рядок у рахунку за сховище. Hot швидкий і дорогий, cold повільний і дешевий, delete безкоштовний і незворотний. Клади вікові пороги перед тим, хто володіє trade-off’ом compliance і ціни — ISM лише виконує число, яке вони обрали.',
          },
        },
      ],
    },
    {
      id: 'async-exports',
      title: { en: 'Exports: 500k rows is a job, not a request', uk: 'Експорти: 500 тис. рядків — це job, а не request' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: '“Export this selection to XLSX,” up to **500k rows**, is obviously not a synchronous HTTP response — it would blow the request timeout and the worker’s memory long before the file was ready. So an export is a **job**. The request returns **202 Accepted** with a job id; a worker builds the file off the request path and drops it in **S3**; the result is a **pre-signed S3 URL** that lives **7 days**, delivered by polling or a notification reusing Task A’s outbound. Two details make it robust. **Stream, do not buffer**: pull the id set from OpenSearch and the authoritative rows from Postgres in pages, writing XLSX incrementally, so peak memory is one page, not 500k rows. **Page with `search_after` / PIT, never deep `from`/`size`**: OpenSearch refuses deep pagination past `index.max_result_window` (**10 000** by default) because skipping to offset 480 000 would sort half a million hits on every shard; `search_after` with a Point-in-Time keeps a stable cursor and O(page) cost. Big lists are cursors, not offsets — the same discipline as any keyset-paginated feed, only here the output is a file in object storage instead of a screen.',
            uk: '«Експортуй цю вибірку в XLSX», до **500 тис. рядків**, — це очевидно не синхронна HTTP-відповідь: вона б рознесла request timeout і памʼять worker’а задовго до готовності файлу. Тож експорт — це **job**. Запит повертає **202 Accepted** з job id; worker будує файл поза request-шляхом і кладе його в **S3**; результат — **pre-signed S3 URL**, що живе **7 днів**, доставлений опитуванням чи нотифікацією через outbound Задачі A. Дві деталі роблять це надійним. **Стрім, а не буфер**: тягни набір id з OpenSearch і авторитетні рядки з Postgres сторінками, пишучи XLSX інкрементально, щоб піковий memory був одна сторінка, а не 500 тис. рядків. **Пагінуй через `search_after` / PIT, ніколи не глибокий `from`/`size`**: OpenSearch відмовляє глибокій пагінації понад `index.max_result_window` (**10 000** за замовчуванням), бо стрибок на offset 480 000 сортував би пів мільйона влучень на кожному шарді; `search_after` з Point-in-Time тримає стабільний курсор і O(сторінка) ціну. Великі списки — це курсори, не offset’и — та сама дисципліна, що в будь-якому keyset-пагінованому фіді, лише тут вихід — файл в object storage, а не екран.',
          },
        },
        {
          kind: 'code',
          lang: 'typescript',
          code: `// An export is a job: 202 + id now, a streamed file in S3 later. Cursor, not offset.
async function runExport(job: ExportJob): Promise<string> {
  const pit = await os.createPit({ index: 'messages', keep_alive: '2m' }); // stable snapshot cursor
  const sheet = xlsx.streamTo(s3.uploadStream(\`exports/\${job.id}.xlsx\`));  // write straight to S3
  let after: unknown[] | undefined;
  for (;;) {
    const page = await os.search({
      body: {
        size: 1000, pit: { id: pit.pit_id, keep_alive: '2m' },
        query: job.query, sort: [{ created_at: 'asc' }, { _id: 'asc' }], // tiebreaker → stable cursor
        ...(after ? { search_after: after } : {}),
      },
    });
    const hits = page.body.hits.hits;
    if (hits.length === 0) break;
    for (const h of hits) sheet.addRow(h._source);   // one page in memory, never 500k rows
    after = hits[hits.length - 1].sort;              // the cursor, not from/size
  }
  await sheet.finish();
  return s3.presign(\`exports/\${job.id}.xlsx\`, { expiresIn: '7d' }); // link lives 7 days
}`,
          note: {
            en: 'The whole job holds one page in memory and advances a cursor; nothing here scales with the 500k total. Deep from/size would fail past 10k and re-sort every shard — search_after + PIT is the only honest way to page a large export.',
            uk: 'Весь job тримає одну сторінку в памʼяті й рухає курсор; ніщо тут не масштабується з 500-тисячним total. Глибокий from/size впав би за 10k і пересортовував би кожен шард — search_after + PIT є єдиним чесним способом пагінувати великий експорт.',
          },
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'Deep from/size is a landmine at export scale', uk: 'Глибокий from/size — це міна на масштабі експорту' },
          md: {
            en: 'Reaching for `from: 480000, size: 1000` feels natural and works in a demo, then fails in production two ways at once: OpenSearch rejects it past `index.max_result_window` (10k), and even under the cap every shard sorts `from + size` hits per page, so cost grows with depth. Any list that can exceed a few thousand rows — exports, “select all”, deep scroll — is a `search_after`/PIT cursor, full stop.',
            uk: 'Потягнутися за `from: 480000, size: 1000` здається природним і працює в демо, тоді падає в проді одразу двома способами: OpenSearch відхиляє його понад `index.max_result_window` (10k), і навіть під межею кожен шард сортує `from + size` влучень на сторінку, тож ціна росте з глибиною. Будь-який список, що може перевищити кілька тисяч рядків — експорти, «вибрати все», глибокий scroll — це `search_after`/PIT-курсор, крапка.',
          },
        },
      ],
    },
    {
      id: 'gdpr-delete-everywhere',
      title: { en: 'GDPR-delete: erase from every layer', uk: 'GDPR-delete: стерти з кожного шару' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'A buyer invokes their **right to erasure**, and the deadline is **≤30 days** to make their personal data vanish from *everywhere it reached*. The failure that catches teams is thinking of this as a `DELETE` on one table. It is a **workflow**, because the message data fanned out into a projection (OpenSearch), object storage (S3 attachments and any export files that captured it), and cold **archives** (S3 snapshots). Erasure must visit **every** one. In Postgres, the source of truth, you delete or anonymize the buyer’s messages and dialogs. In OpenSearch you run `delete_by_query` on `buyer_id` across the live tiers. In S3 you list and delete their attachment objects and any export files that contain them. The genuinely hard layer is **immutable cold snapshots**: a snapshot in S3 is a sealed blob you cannot surgically edit, so you either keep PII **out** of snapshots, re-snapshot after the delete and expire the old ones inside the SLA, or **crypto-shred** — encrypt each subject’s data under a per-subject key and, on erasure, destroy the key so the ciphertext is permanently unreadable even where the bytes linger. Whatever the mechanism, the delete is **orchestrated, idempotent, retried, and audited**: record the request (it starts the 30-day clock), fan out the deletes, and confirm zero remnants in each store before you close the ticket.',
            uk: 'Покупець користається своїм **правом на стирання**, і дедлайн — **≤30 днів**, щоб його персональні дані зникли *звідусіль, куди дійшли*. Відмова, що ловить команди, — думати про це як про `DELETE` однієї таблиці. Це **workflow**, бо дані повідомлень розійшлися в проєкцію (OpenSearch), object storage (S3-вкладення й будь-які export-файли, що їх захопили) і холодні **архіви** (S3-snapshot’и). Стирання мусить відвідати **кожен**. У Postgres, source of truth, ти видаляєш або анонімізуєш повідомлення й діалоги покупця. У OpenSearch запускаєш `delete_by_query` на `buyer_id` по живих тірах. У S3 перелічуєш і видаляєш його обʼєкти-вкладення й будь-які export-файли, що їх містять. Справді важкий шар — **незмінні cold snapshot’и**: snapshot у S3 — це запечатаний blob, який не можна хірургічно редагувати, тож ти або тримаєш PII **поза** snapshot’ами, або переробляєш snapshot після видалення й пропалюєш старі в межах SLA, або робиш **crypto-shred** — шифруєш дані кожного субʼєкта під per-subject ключем і на стиранні знищуєш ключ, тож ciphertext назавжди нечитабельний навіть там, де байти лишились. Хай який механізм, delete — **оркестрований, ідемпотентний, з retry й аудитом**: запиши запит (він стартує 30-денний годинник), розвій delete’и й підтверди нуль залишків у кожному сховищі, перш ніж закрити тікет.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'One erasure, every layer it reached — how you delete, and the gotcha in each store.',
            uk: 'Одне стирання, кожен шар, куди дійшло — як видаляєш і підступ у кожному сховищі.',
          },
          head: [
            { en: 'Store', uk: 'Сховище' },
            { en: 'How you erase', uk: 'Як стираєш' },
            { en: 'The gotcha', uk: 'Підступ' },
          ],
          rows: [
            [
              { en: 'Postgres (source of truth)', uk: 'Postgres (source of truth)' },
              { en: 'DELETE / anonymize messages & dialogs', uk: 'DELETE / анонімізація messages і dialogs' },
              { en: 'Cascades, partitions, referential integrity', uk: 'Каскади, партиції, цілісність звʼязків' },
            ],
            [
              { en: 'OpenSearch (projection)', uk: 'OpenSearch (проєкція)' },
              { en: '`delete_by_query` on buyer_id, all tiers', uk: '`delete_by_query` на buyer_id, усі тіри' },
              { en: 'Must hit warm/cold too, not just hot', uk: 'Має бити й warm/cold, не лише hot' },
            ],
            [
              { en: 'S3 (attachments & exports)', uk: 'S3 (вкладення й експорти)' },
              { en: 'List + delete objects and export files', uk: 'List + delete обʼєкти й export-файли' },
              { en: 'A 7-day export may still hold the PII', uk: '7-денний експорт ще може тримати PII' },
            ],
            [
              { en: 'S3 snapshots (cold archive)', uk: 'S3-snapshot’и (cold-архів)' },
              { en: 'Re-snapshot & expire, or crypto-shred', uk: 'Пересніпшот і expire, або crypto-shred' },
              { en: 'Immutable — cannot edit a snapshot in place', uk: 'Незмінні — snapshot не редагується на місці' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'security',
          title: { en: 'Erasure is only done when every projection confirms', uk: 'Стирання завершене лише коли кожна проєкція підтвердила' },
          md: {
            en: 'The audit question is not “did we run the DELETE” but “is the person gone from every store their data ever reached, within 30 days.” Enumerate the projections explicitly — truth, index (all tiers), attachments, exports, snapshots — make each delete idempotent and retried, and record a per-store confirmation before closing the request. The layer that most often survives an erasure is the one nobody listed: an old export file or an immutable snapshot. Crypto-shredding is the pragmatic answer where bytes cannot be physically removed in time.',
            uk: 'Питання аудиту — не «чи запустили ми DELETE», а «чи людини нема в кожному сховищі, куди її дані дійшли, у межах 30 днів». Перелічи проєкції явно — істина, index (усі тіри), вкладення, експорти, snapshot’и — зроби кожен delete ідемпотентним і з retry й запиши per-store підтвердження до закриття запиту. Шар, що найчастіше переживає стирання, — той, якого ніхто не вписав: старий export-файл чи незмінний snapshot. Crypto-shred — прагматична відповідь там, де байти не можна фізично прибрати вчасно.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'You cannot atomically write Postgres and index OpenSearch; the transactional outbox commits the intent-to-index in the same PG tx, and an idempotent (message-id keyed) relay delivers at-least-once — closing the dual-write hole.',
      uk: 'Не можна атомарно записати Postgres і заіндексувати OpenSearch; transactional outbox коммітить намір-заіндексувати в тій самій PG-tx, а ідемпотентний (за message id) relay доставляє at-least-once — закриваючи діру dual-write.',
    },
    {
      en: 'Choose outbox (an app-level poller, no new infra) over CDC (Debezium/WAL) for Task 4; CDC is the scale-up when polling lags — the invariant (commit-together + idempotent delivery) is identical either way.',
      uk: 'Обирай outbox (app-level poller, без нової інфри) над CDC (Debezium/WAL) для Задачі 4; CDC — scale-up, коли polling відстає — інваріант (commit-разом + ідемпотентна доставка) однаковий у будь-якому разі.',
    },
    {
      en: 'Index lag is expected and bounded (≤30 s): the relay batches via _bulk; because the index is disposable, a rebuild (reindex from PG + atomic alias swap) recovers a bad mapping, a corrupt shard, or a re-score without search ever going dark.',
      uk: 'Lag index’а очікуваний і обмежений (≤30 с): relay батчить через _bulk; оскільки index одноразовий, rebuild (reindex із PG + атомарний swap alias) відновлює поганий mapping, зіпсований шард чи переоцінку, і пошук жодного разу не гасне.',
    },
    {
      en: 'Tier by age with ISM — HOT (SSD, most queries) → WARM (cheaper) → COLD (S3 snapshot) → delete — because the fresh 3 months are searched ~20× more; time-based monthly indices sit behind one read alias, and Postgres partitions by month underneath.',
      uk: 'Тіруй за віком через ISM — HOT (SSD, більшість запитів) → WARM (дешевше) → COLD (S3-snapshot) → delete — бо свіжі 3 місяці шукають ~20× частіше; місячні індекси за часом стоять за одним read-alias, а Postgres знизу партиціонує по місяцях.',
    },
    {
      en: 'Exports and GDPR-delete are async workflows: a 500k-row export is a job → stream via search_after/PIT → XLSX in S3 → 7-day presigned URL; erasure must visit every projection (PG, index, S3, snapshots) within ≤30 days, idempotently and audited.',
      uk: 'Експорти й GDPR-delete — асинхронні workflow: експорт на 500 тис. рядків — це job → стрім через search_after/PIT → XLSX у S3 → presigned URL на 7 днів; стирання мусить відвідати кожну проєкцію (PG, index, S3, snapshot’и) у межах ≤30 днів, ідемпотентно й з аудитом.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'A bare dual-write (write PG, then index)', uk: 'Голий dual-write (записати PG, потім заіндексувати)' },
      body: {
        en: 'A crash between the two calls leaves the message durable in Postgres but missing from search forever, with no error to show for it. Capture the intent in the same transaction (outbox) or from the WAL (CDC), and deliver at-least-once with an idempotent write. There is no retry that fixes a message that was never recorded as needing indexing.',
        uk: 'Падіння між двома викликами лишає повідомлення довговічним у Postgres, але відсутнім у пошуку назавжди, без жодної помилки на доказ. Фіксуй намір у тій самій транзакції (outbox) або з WAL (CDC) і доставляй at-least-once ідемпотентним записом. Нема retry, що полагодить повідомлення, яке ніколи не записали як таке, що треба індексувати.',
      },
    },
    {
      title: { en: 'Non-idempotent indexing (append, not upsert)', uk: 'Неідемпотентна індексація (append, не upsert)' },
      body: {
        en: 'If the relay creates a new document per delivery instead of writing under the message id, at-least-once turns every retry and every rebuild into duplicates. Key the OpenSearch _id to the message id so a re-delivered or reprocessed doc overwrites in place — idempotency is what makes at-least-once safe.',
        uk: 'Якщо relay створює новий документ на кожну доставку замість запису під message id, at-least-once перетворює кожен retry й кожен rebuild на дублі. Прив’яжи OpenSearch _id до message id, щоб передоставлений чи переоброблений документ перезаписував на місці — саме ідемпотентність робить at-least-once безпечним.',
      },
    },
    {
      title: { en: 'Deep from/size pagination for big lists', uk: 'Глибока пагінація from/size для великих списків' },
      body: {
        en: 'Deep offsets fail past index.max_result_window (10k) and, even under it, make every shard sort from+size hits per page, so cost grows with depth — fatal for a 500k-row export. Page with search_after and a Point-in-Time cursor and stream the output; large lists are cursors, never offsets.',
        uk: 'Глибокі offset’и падають понад index.max_result_window (10k) і навіть під ним змушують кожен шард сортувати from+size влучень на сторінку, тож ціна росте з глибиною — фатально для експорту на 500 тис. рядків. Пагінуй через search_after і Point-in-Time-курсор і стрім вихід; великі списки — це курсори, ніколи не offset’и.',
      },
    },
    {
      title: { en: 'A GDPR-delete that forgets a projection', uk: 'GDPR-delete, що забуває проєкцію' },
      body: {
        en: 'Deleting only the Postgres row leaves the person alive in the index tiers, in old S3 attachments, in a 7-day export, and in immutable cold snapshots — a compliance breach past the 30-day SLA. Enumerate every store the data reached, make each delete idempotent and audited, and crypto-shred the archives you cannot edit in place.',
        uk: 'Видалення лише PG-рядка лишає людину живою в тірах index’а, у старих S3-вкладеннях, у 7-денному експорті й у незмінних cold-snapshot’ах — порушення compliance понад 30-денний SLA. Перелічи кожне сховище, куди дійшли дані, зроби кожен delete ідемпотентним і з аудитом, а архіви, які не можна редагувати на місці, — crypto-shred.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'How do you keep the OpenSearch projection in sync with Postgres reliably?',
        uk: 'Як надійно тримати проєкцію OpenSearch у синку з Postgres?',
      },
      a: {
        en: 'Not with a dual-write — writing PG then indexing has a crash-shaped hole that loses documents silently. I use a transactional outbox: in the same transaction that writes the message, I insert an outbox row; a relay polls unpublished rows, bulk-indexes them, and marks them published. Delivery is at-least-once, made safe because the OpenSearch _id is the message id, so a re-delivered doc overwrites instead of duplicating. CDC with Debezium reading the WAL is the same invariant at the infrastructure level and catches changes you forgot to emit, but for Task 4 it is more moving parts than copying rows into a search index deserves — we already have Postgres, so the app-level outbox wins until polling can’t keep pace.',
        uk: 'Не dual-write’ом — записати PG, потім заіндексувати має діру у формі падіння, що тихо втрачає документи. Я беру transactional outbox: у тій самій транзакції, що пише повідомлення, вставляю outbox-рядок; relay опитує неопубліковані рядки, bulk-індексує їх і позначає опублікованими. Доставка at-least-once, убезпечена тим, що OpenSearch _id — це message id, тож передоставлений документ перезаписує, а не дублює. CDC із Debezium, що читає WAL, — той самий інваріант на рівні інфри й ловить зміни, які забув емітнути, але для Задачі 4 це більше рухомих частин, ніж заслуговує копіювання рядків у пошуковий index — Postgres у нас уже є, тож app-level outbox виграє, доки polling встигає.',
      },
      level: 'middle',
    },
    {
      q: {
        en: 'During a broadcast wave, search is thousands of documents behind. Bug or not?',
        uk: 'Під розсилковою хвилею пошук відстає на тисячі документів. Баг чи ні?',
      },
      a: {
        en: 'Not by itself. Task 4 allows search consistency to lag up to 30 seconds, so a queue of un-indexed outbox rows during a 2000/s spike is expected — the relay batches into _bulk and drains once the wave passes. It becomes a bug only if lag exceeds the SLA or never drains, which means the indexer’s drain rate fell below the fill rate; then I scale it — bigger bulk batches, more relay parallelism, more OpenSearch ingest capacity. The reassuring part is that even a badly stuck index is not data loss: every document is rebuildable from Postgres, so worst case I reindex and swap the alias. I’d alarm on lag-exceeds-SLA and on drain-rate, not on the mere existence of lag.',
        uk: 'Само по собі — ні. Задача 4 дозволяє консистентності пошуку відставати до 30 секунд, тож черга незаіндексованих outbox-рядків під сплеском 2000/с очікувана — relay батчить у _bulk і зливається, щойно хвиля минула. Це стає багом лише якщо lag перевищує SLA або не зливається ніколи, тобто швидкість зливу indexer’а впала нижче швидкості наповнення; тоді я масштабую — більші bulk-батчі, більше паралелізму relay, більше ingest-ємності OpenSearch. Заспокоює те, що навіть сильно застряглий index — не втрата даних: кожен документ відбудовується з Postgres, тож у найгіршому разі я reindex’ую й перемикаю alias. Я б алармив на lag-понад-SLA і на швидкість зливу, а не на сам факт lag’а.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'A customer invokes GDPR erasure. Walk the delete end to end.',
        uk: 'Клієнт користається GDPR-стиранням. Проведи delete від початку до кінця.',
      },
      a: {
        en: 'It is a workflow, not a DELETE, because the data fanned out. First I record the request — that starts the 30-day clock and gives the audit trail. Then I fan out idempotent, retried deletes to every projection the data reached: Postgres (the source of truth — delete or anonymize the messages and dialogs), OpenSearch (delete_by_query on buyer_id across hot, warm and cold tiers, not just the live one), and S3 (the attachment objects and any export files still holding the PII within their 7-day life). The hard layer is immutable cold snapshots: I can’t edit a sealed snapshot, so I either keep PII out of snapshots, re-snapshot after the delete and expire the old ones inside the SLA, or crypto-shred — encrypt each subject under a per-subject key and destroy the key so the ciphertext is unreadable wherever bytes remain. I close the request only when each store returns a confirmation of zero remnants, all inside 30 days. The trap is the projection nobody listed — an old export or a snapshot — so I enumerate them explicitly.',
        uk: 'Це workflow, а не DELETE, бо дані розійшлися. Спершу я записую запит — це стартує 30-денний годинник і дає audit trail. Тоді розвіюю ідемпотентні, з retry, delete’и в кожну проєкцію, куди дійшли дані: Postgres (source of truth — видалити чи анонімізувати messages і dialogs), OpenSearch (delete_by_query на buyer_id по hot, warm і cold тірах, не лише живому), і S3 (обʼєкти-вкладення й будь-які export-файли, що ще тримають PII у свої 7 днів). Важкий шар — незмінні cold-snapshot’и: запечатаний snapshot я не редагую, тож або тримаю PII поза snapshot’ами, або пересніпшочу після видалення й пропалюю старі в межах SLA, або crypto-shred — шифрую кожного субʼєкта під per-subject ключем і знищую ключ, тож ciphertext нечитабельний усюди, де лишились байти. Закриваю запит лише коли кожне сховище повернуло підтвердження нуля залишків, усе в межах 30 днів. Пастка — проєкція, якої ніхто не вписав (старий експорт чи snapshot), тож я перелічую їх явно.',
      },
      level: 'senior',
    },
  ],
  seeAlso: ['m11-history-derived', 'm6-event-log', 'm13-transport-matrix'],
  sources: [
    { title: 'microservices.io — Transactional outbox pattern', url: 'https://microservices.io/patterns/data/transactional-outbox.html' },
    { title: 'Debezium — Outbox Event Router SMT (CDC alternative; outbox table columns)', url: 'https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html' },
    { title: 'OpenSearch — Index State Management (hot/warm/cold transitions by index age)', url: 'https://docs.opensearch.org/latest/im-plugin/ism/index/' },
    { title: 'OpenSearch — Take and restore snapshots (repository-s3, snapshot to S3)', url: 'https://docs.opensearch.org/latest/tuning-your-cluster/availability-and-recovery/snapshots/snapshot-restore/' },
    { title: 'GDPR — Article 17, Right to erasure (“right to be forgotten”)', url: 'https://gdpr-info.eu/art-17-gdpr/' },
  ],
};
