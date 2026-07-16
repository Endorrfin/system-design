import type { Module } from '../types';

/*
 * M11 · Dialog history & search — source of truth vs derived search store (Task 4, part 1 of 2).
 * Hosts the `history-architecture` figure. No sim (M12 carries outbox-indexer).
 * Facts web-verified 2026-07-16 (see `sources`): PostgreSQL 18 full-text = to_tsvector + GIN +
 * websearch_to_tsquery (safe on raw user input) + ts_rank/ts_rank_cd (term-frequency & cover-density,
 * NOT BM25) + ts_headline; text-search configs are per-language Snowball stemmers and there is NO
 * built-in Ukrainian configuration (ua falls back to `simple`). OpenSearch 3.x = inverted index with
 * BM25 default, per-language analyzers, aggregations as the facet engine, aliases for zero-downtime
 * rebuild. Aligns with playground stand 05 (pg-opensearch-s3).
 */
export const m11: Module = {
  id: 'm11-history-derived',
  num: 11,
  section: 's4-history',
  order: 1,
  level: 'senior',
  title: { en: 'Source of truth vs derived search store', uk: 'Source of truth проти похідного пошукового сховища' },
  tagline: {
    en: 'PG full-text has a ceiling; OpenSearch is a rebuildable projection — billions of messages, facets, two languages.',
    uk: 'У повнотексту PG є стеля; OpenSearch — відбудовувана проєкція: мільярди повідомлень, фасети, дві мови.',
  },
  readMins: 14,
  mentalModel: {
    en: 'A search index is a cache with a query language: losing it is downtime for search, never data loss — design it disposable.',
    uk: 'Пошуковий index — це кеш із мовою запитів: його втрата — це downtime пошуку, ніколи не втрата даних; проєктуйте його одноразовим.',
  },
  topics: [
    {
      id: 'pg-fulltext-ceiling',
      title: { en: 'How far plain Postgres full-text carries you', uk: 'Наскільки далеко везе звичайний повнотекст Postgres' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The messages already live in Postgres — `messages`, partitioned by month, the source of truth from Task A. So before bolting on a second system, ask the honest question: *what can PG full-text do by itself?* More than most reach for. `to_tsvector` turns a message body into a `tsvector`, a **GIN** index makes “does this row match” fast, `websearch_to_tsquery` parses raw user input **without ever raising a syntax error** (so you can feed it straight from the search box), `ts_rank` / `ts_rank_cd` order the hits, and `ts_headline` returns a highlighted snippet. For the freshest three months — the data searched *20× more often* than the rest — that stack genuinely answers the requirement. The ceiling is real, though, and it is **five walls at once**. **Relevance:** `ts_rank` is term-frequency, not **BM25** — no length-normalization or tunable relevance the way users expect. **Ranking cost:** GIN answers *match/no-match* cheaply but stores no positions, so `ORDER BY ts_rank` re-reads every candidate row — millions of heap fetches for a popular word. **Facets:** “count matches by channel / operator / tag” is a `GROUP BY` recomputed on every query; there is no facet engine. **Language:** text-search configs are per-language Snowball stemmers, and there is **no built-in Ukrainian configuration** — ua text falls back to `simple` (no stemming, no stop-words), so half the traffic gets worse recall. **Workload:** the search box *is* the OLTP box — a heavy 2 s scan competes with the 50–2000 writes/s of live operations. At 1.5–3 billion rows over two years, the five walls arrive together.',
            uk: 'Повідомлення вже живуть у Postgres — `messages`, партиціоновані по місяцях, source of truth ще із Задачі A. Тож перш ніж прикручувати другу систему, постав чесне питання: *що вміє повнотекст PG сам по собі?* Більше, ніж зазвичай думають. `to_tsvector` перетворює тіло повідомлення на `tsvector`, **GIN**-index робить «чи збігається цей рядок» швидким, `websearch_to_tsquery` парсить сирий ввід користувача **ніколи не кидаючи синтаксичну помилку** (тож його можна подавати прямо з пошукового рядка), `ts_rank` / `ts_rank_cd` впорядковують збіги, а `ts_headline` повертає підсвічений сніпет. Для найсвіжіших трьох місяців — даних, які шукають *у 20 разів частіше* за решту — цей стек справді закриває вимогу. Але стеля реальна, і це **пʼять стін одразу**. **Relevance:** `ts_rank` — це частота термів, не **BM25** — без нормалізації за довжиною й без тюнінгу релевантності, якого очікують користувачі. **Ranking cost:** GIN дешево відповідає *match/no-match*, але не зберігає позицій, тож `ORDER BY ts_rank` перечитує кожен кандидатний рядок — мільйони heap-звернень на популярне слово. **Facets:** «порахувати збіги за channel / operator / tag» — це `GROUP BY`, перерахований на кожному запиті; facet-рушія немає. **Language:** text-search конфіги — це Snowball-стемери на мову, і **вбудованої української конфігурації немає** — ua-текст падає до `simple` (без стемінгу, без stop-words), тож половина трафіку отримує гірший recall. **Workload:** пошуковий вузол *і є* OLTP-вузлом — важкий скан на 2 с конкурує з 50–2000 записами/с живих операцій. На 1.5–3 мільярдах рядків за два роки пʼять стін приходять разом.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'PG full-text: capable up to a wall. Each row is a Task-4 need and where plain Postgres stops.',
            uk: 'Повнотекст PG: спроможний до стіни. Кожен рядок — потреба Задачі 4 і де звичайний Postgres спиняється.',
          },
          head: [
            { en: 'The need', uk: 'Потреба' },
            { en: 'PostgreSQL full-text', uk: 'Повнотекст PostgreSQL' },
            { en: 'The wall', uk: 'Стіна' },
          ],
          rows: [
            [
              { en: 'Relevance ranking', uk: 'Ранжування релевантності' },
              { en: '`ts_rank` / `ts_rank_cd` (term frequency, cover density)', uk: '`ts_rank` / `ts_rank_cd` (частота, cover density)' },
              { en: 'Not BM25 — no length norm, little tuning', uk: 'Не BM25 — без норми за довжиною, майже без тюнінгу' },
            ],
            [
              { en: 'Ranking at scale', uk: 'Ранжування на масштабі' },
              { en: 'GIN finds matches fast', uk: 'GIN швидко знаходить збіги' },
              { en: 'Ranking re-reads candidate rows (no positions)', uk: 'Ранжування перечитує кандидатів (без позицій)' },
            ],
            [
              { en: 'Facet counts', uk: 'Facet-лічильники' },
              { en: '`GROUP BY channel / operator / tag`', uk: '`GROUP BY channel / operator / tag`' },
              { en: 'Recomputed per query; no facet engine', uk: 'Перерахунок на запит; facet-рушія нема' },
            ],
            [
              { en: 'Two languages (ua/en)', uk: 'Дві мови (ua/en)' },
              { en: '`english` stems; `simple` for the rest', uk: '`english` стемить; `simple` для решти' },
              { en: 'No built-in Ukrainian config → weak ua recall', uk: 'Нема вбудованої ua-конфігурації → слабкий ua recall' },
            ],
            [
              { en: 'Heavy search, live writes', uk: 'Важкий пошук, живі записи' },
              { en: 'Same instance serves both', uk: 'Той самий інстанс обслуговує обидва' },
              { en: 'Search scans contend with 50–2000 writes/s', uk: 'Скани пошуку конкурують із 50–2000 записами/с' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Reach for the index at a wall, not at a blog post', uk: 'Бери index на стіні, а не на блог-пості' },
          md: {
            en: 'The senior move is not “search means Elasticsearch.” It is to ship PG full-text for the recent, hot data first, and add a dedicated search store the moment a *specific* wall blocks the requirement — ua relevance, facet counts at billions of rows, or search scans starving the OLTP box. Adding OpenSearch preemptively buys you a cluster, a sync pipeline, and rebuilds you did not yet need. Let the requirement, not the fashion, spend the complexity.',
            uk: 'Сеньйорський хід — не «пошук означає Elasticsearch». Це спершу випустити повнотекст PG для свіжих, гарячих даних, а окреме пошукове сховище додати щойно *конкретна* стіна блокує вимогу — ua-relevance, facet-лічильники на мільярдах рядків або скани пошуку, що морять OLTP-вузол. Додати OpenSearch завчасно — це купити кластер, sync-пайплайн і rebuild’и, яких ще не треба. Хай складність витрачає вимога, а не мода.',
          },
        },
      ],
    },
    {
      id: 'opensearch-as-projection',
      title: { en: 'OpenSearch as a derived, rebuildable projection', uk: 'OpenSearch як похідна, відбудовувана проєкція' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'When the walls bind, add OpenSearch — but frame it exactly right, because the framing *is* the design. It is a **derived projection** of Postgres, not a second source of truth. An **inverted index** built for precisely the shapes Task 4 asks for: **BM25** relevance out of the box, per-language **analyzers** (an `english` analyzer and a Ukrainian/ICU analyzer, mapped onto sub-fields of the same `body`), **aggregations** that *are* the facet engine, and its own cluster that carries the heavy search workload **off** the operational box. The property that changes everything: because every document in it can be rebuilt from Postgres, **losing the index is downtime for search, never data loss**. That one fact rewrites the risk model — no backups-as-truth for search, no cross-store transaction to keep two databases in lock-step, no “the index and the table disagree, which one is right?” (Postgres is always right). So design the index **disposable**: versioned indices (`messages_v1`, `messages_v2`) behind an **alias**, and a rebuild path that is a *script you can run on a Tuesday*, not an incident. The operational read (open this dialog) still goes to Postgres by id; the discovery read (which dialogs, and how many by channel) goes to OpenSearch. Two stores, one truth.',
            uk: 'Коли стіни тиснуть, додай OpenSearch — але сформулюй це точно, бо формулювання *і є* дизайном. Це **похідна проєкція** Postgres, а не другий source of truth. **Inverted index**, збудований саме під форми, які просить Задача 4: **BM25**-relevance з коробки, **analyzers** на мову (`english`-аналайзер і українсько/ICU-аналайзер, змаплені на sub-fields того самого `body`), **aggregations**, які *і є* facet-рушієм, і власний кластер, що несе важкий пошуковий workload **геть** з операційного вузла. Властивість, що змінює все: оскільки кожен документ у ньому можна відбудувати з Postgres, **втрата index’а — це downtime пошуку, ніколи не втрата даних**. Цей єдиний факт переписує risk-модель — нема backup’ів-як-істини для пошуку, нема cross-store транзакції, щоб тримати дві бази в ногу, нема «index і таблиця не згодні, хто правий?» (Postgres правий завжди). Тож проєктуй index **одноразовим**: версіоновані індекси (`messages_v1`, `messages_v2`) за **alias’ом**, і шлях відбудови, що є *скриптом, який можна запустити у вівторок*, а не інцидентом. Операційне читання (відкрий цей діалог) все одно йде в Postgres за id; пошукове читання (які діалоги і скільки за каналом) — в OpenSearch. Два сховища, одна істина.',
          },
        },
        {
          kind: 'figure',
          fig: 'history-architecture',
          caption: {
            en: 'One truth, two reads: Postgres owns the messages (partitioned by month); an outbox→indexer feeds the OpenSearch projection; S3 holds attachments & exports. Search reads the index; opening a dialog reads Postgres.',
            uk: 'Одна істина, два читання: Postgres володіє повідомленнями (партиції по місяцях); outbox→indexer живить проєкцію OpenSearch; S3 тримає вкладення й експорти. Пошук читає index; відкриття діалогу читає Postgres.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'A projection has no opinions of its own', uk: 'У проєкції нема власних думок' },
          md: {
            en: 'The discipline that keeps this simple: anything the index “knows” must be reconstructable from Postgres. Never let a write land *only* in OpenSearch — the instant the index holds authoritative state, you have bought the distributed-transaction and reconciliation problems you adopted a projection to avoid. If a field exists only to be searched, it is still derived from a PG column; if you cannot rebuild the whole index from `SELECT … FROM messages`, it is not a projection, it is a liability.',
            uk: 'Дисципліна, що тримає це простим: усе, що index «знає», має бути відтворюваним із Postgres. Ніколи не давай запису лягати *лише* в OpenSearch — щойно index тримає авторитетний стан, ти купив ті самі проблеми distributed-транзакцій і звірки, заради уникнення яких і брав проєкцію. Якщо поле існує лише щоб його шукали — воно все одно похідне від колонки PG; якщо ти не можеш відбудувати весь index із `SELECT … FROM messages` — це не проєкція, це тягар.',
          },
        },
      ],
    },
    {
      id: 'tenant-isolation-and-noisy-neighbor',
      title: { en: 'Tenant isolation & the 40% noisy neighbor', uk: 'Ізоляція tenant’ів і 40% галасливий сусід' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Multi-tenant search has two hard problems layered on top of each other. First, **isolation is a security boundary**: tenant A’s search must *never* surface tenant B’s messages — a single leaked snippet is a data breach, not a bug. Second, the largest tenant is **40% of the whole corpus** — a classic **noisy neighbor** whose heavy queries can starve the other 199. Three designs answer the first problem. **Index-per-tenant**: clean isolation, but 200 tenants × versioned indices explodes shard count, and hundreds of tiny indices waste heap and file handles. **Shared index + mandatory `tenant_id` filter**: one index, every query carries a `term` filter on `tenant_id`, with **routing** by tenant so a tenant’s documents cluster onto one shard. **Filtered alias per tenant**: a per-tenant alias that carries the filter for you. The honest default is the **shared index with routing + a server-injected mandatory filter** — cheap at 200 tenants, and the filter is added by the search service *after* authorization, **never accepted from the client**. Then handle the whale: routing by tenant turns the 40% tenant into a **hot shard**, so give it its own index (or dedicated shards) so its heavy queries do not steal latency from the small tenants sharing a node.',
            uk: 'Мультитенантний пошук має дві важкі проблеми, накладені одна на одну. Перша: **ізоляція — це security-межа**: пошук tenant’а A має *ніколи* не показати повідомлення tenant’а B — один витеклий сніпет це data breach, а не баг. Друга: найбільший tenant — це **40% усього корпусу** — класичний **noisy neighbor**, чиї важкі запити можуть заморити решту 199. Три дизайни відповідають на першу проблему. **Index-per-tenant**: чиста ізоляція, але 200 tenant’ів × версіоновані індекси роздувають кількість шардів, а сотні крихітних індексів марнують heap і файлові дескриптори. **Shared index + обовʼязковий `tenant_id`-filter**: один index, кожен запит несе `term`-filter на `tenant_id`, із **routing’ом** за tenant’ом, щоб документи tenant’а збиралися на одному шарді. **Filtered alias на tenant’а**: per-tenant alias, що несе filter за тебе. Чесний default — **shared index із routing’ом + серверно-інʼєктованим обовʼязковим filter’ом** — дешевий на 200 tenant’ах, і filter додає пошуковий сервіс *після* авторизації, **ніколи не приймаючи його від клієнта**. Далі — приборкай кита: routing за tenant’ом робить 40%-tenant’а **гарячим шардом**, тож дай йому власний index (або виділені шарди), щоб його важкі запити не крали latency в малих tenant’ів, що ділять вузол.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'Three isolation designs against Task 4’s reality — 200 tenants, one of them 40%.',
            uk: 'Три дизайни ізоляції проти реальності Задачі 4 — 200 tenant’ів, один із них 40%.',
          },
          head: [
            { en: 'Design', uk: 'Дизайн' },
            { en: 'Isolation', uk: 'Ізоляція' },
            { en: 'Cost at 200 tenants', uk: 'Ціна на 200 tenant’ах' },
            { en: 'The 40% whale', uk: '40% кит' },
          ],
          rows: [
            [
              { en: 'Index per tenant', uk: 'Index на tenant’а' },
              { en: 'Physical, strongest', uk: 'Фізична, найсильніша' },
              { en: 'Shard explosion, tiny-index overhead', uk: 'Вибух шардів, overhead крихітних індексів' },
              { en: 'Naturally isolated (its own index)', uk: 'Природно ізольований (власний index)' },
            ],
            [
              { en: 'Shared + routing + filter', uk: 'Shared + routing + filter' },
              { en: 'Logical — the filter is the boundary', uk: 'Логічна — filter є межею' },
              { en: 'One index, cheap and simple', uk: 'Один index, дешево й просто' },
              { en: 'Hot shard → give it dedicated shards', uk: 'Гарячий шард → дай виділені шарди' },
            ],
            [
              { en: 'Filtered alias per tenant', uk: 'Filtered alias на tenant’а' },
              { en: 'Logical, filter baked into the alias', uk: 'Логічна, filter вшитий в alias' },
              { en: '200 aliases to manage', uk: '200 alias’ів на керування' },
              { en: 'Same shared-index hot-shard risk', uk: 'Той самий ризик гарячого шарду' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'security',
          title: { en: 'The tenant filter is server-injected, or it is not a boundary', uk: 'Tenant-filter інʼєктується сервером, інакше це не межа' },
          md: {
            en: 'Never take `tenant_id` from the request body or trust a client-supplied field to scope the search. The filter is added by the search service *after* it has authorized the caller, from the session’s tenant — the same way you would never build a `DELETE` from a client-supplied `WHERE`. Make cross-tenant leakage impossible by construction, and assert it: an integration test that fires tenant A’s query and demands **zero** tenant-B hits is not optional — it is the boundary’s only proof.',
            uk: 'Ніколи не бери `tenant_id` з тіла запиту й не довіряй клієнтському полю для скоупу пошуку. Filter додає пошуковий сервіс *після* авторизації виклику, з tenant’а сесії — так само, як ти б ніколи не будував `DELETE` із клієнтського `WHERE`. Зроби cross-tenant витік неможливим за побудовою й перевір це: інтеграційний тест, що стріляє запитом tenant’а A і вимагає **нуль** влучень tenant’а B, — не опційний, це єдиний доказ межі.',
          },
        },
      ],
    },
    {
      id: 'query-shapes-and-facets',
      title: { en: 'Query shapes: free-text, filters, facets, and the full dialog', uk: 'Форми запитів: free-text, фільтри, фасети і повний діалог' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The queries decide the schema, so start from what supervisors and compliance actually ask. “Find dialogs where we **promised a refund**,” in **two languages**, filtered by tenant, channel, operator, period, **QC score from Task 2/M2**, and tags; with **facet counts**; the ability to open the **whole dialog**; a **≤2 s** answer; and consistency that may **lag ≤30 s**. Each maps cleanly onto OpenSearch as one `bool` query. **`must`**: a `multi_match` on the analyzed `body` sub-fields (en + ua) — this is the only part that *scores*, and BM25 does the ranking PG could not. **`filter`**: `term` on `tenant_id`, `channel`, `operator_id`, `tags` and `range` on `created_at` and `qc_score` — filters do not score, and OpenSearch **caches** them as bitsets, so the exact predicates are effectively free. **`aggs`**: `terms` per channel/operator/tag and a `date_histogram` per period return every **facet count in the same round-trip**. **`highlight`** returns the matching snippet for the results list. But the full-dialog **view is not served from the index** — you fetch the dialog from **Postgres by id**, because the index holds a search-optimized copy, while Postgres holds the authoritative, always-current record. Net: OpenSearch answers *which dialogs and how many*; Postgres answers *show me this one*.',
            uk: 'Запити вирішують схему, тож почни з того, що насправді питають супервізори й compliance. «Знайди діалоги, де ми **обіцяли повернення коштів**», **двома мовами**, з фільтрами за tenant, channel, operator, period, **QC-оцінкою із Задачі 2/M2** і tags; із **facet-лічильниками**; з можливістю відкрити **весь діалог**; відповіддю **≤2 с**; і консистентністю, що може **відставати ≤30 с**. Кожне чисто лягає на OpenSearch як один `bool`-запит. **`must`**: `multi_match` на аналізованих sub-fields `body` (en + ua) — єдина частина, що *скорить*, і BM25 робить ранжування, якого PG не міг. **`filter`**: `term` на `tenant_id`, `channel`, `operator_id`, `tags` і `range` на `created_at` та `qc_score` — filters не скорять, і OpenSearch **кешує** їх як bitset’и, тож точні предикати фактично безкоштовні. **`aggs`**: `terms` за channel/operator/tag і `date_histogram` за period повертають кожен **facet-лічильник у тому самому round-trip**. **`highlight`** повертає збіговий сніпет для списку результатів. Але **view повного діалогу не обслуговується з index’а** — ти береш діалог із **Postgres за id**, бо index тримає пошуково-оптимізовану копію, а Postgres — авторитетний, завжди актуальний запис. Підсумок: OpenSearch відповідає *які діалоги і скільки*; Postgres відповідає *покажи мені цей*.',
          },
        },
        {
          kind: 'code',
          lang: 'json',
          code: `// One round-trip answers "which dialogs, ranked, + the facet counts". tenant_id is server-injected.
{
  "query": {
    "bool": {
      "must":   [ { "multi_match": { "query": "promised a refund",
                                     "fields": ["body.en", "body.uk"] } } ],   // scores (BM25)
      "filter": [ { "term":  { "tenant_id": "acme" } },                        // never from the client
                  { "term":  { "channel": "telegram" } },
                  { "range": { "qc_score": { "lte": 2 } } },                   // QC score from Task 2 / M2
                  { "range": { "created_at": { "gte": "now-90d/d" } } } ]      // cached bitset, no scoring
    }
  },
  "aggs": {                                                                    // facets, same round-trip
    "by_channel":  { "terms": { "field": "channel" } },
    "by_operator": { "terms": { "field": "operator_id" } }
  },
  "highlight": { "fields": { "body.en": {}, "body.uk": {} } }                  // snippet for the results list
}`,
          note: {
            en: 'Free-text goes in `must` (it scores); everything exact goes in `filter` (cached, no scoring). Opening the dialog is a separate fetch from Postgres by id — the index never becomes the record.',
            uk: 'Free-text іде в `must` (він скорить); усе точне — в `filter` (кешується, без скорингу). Відкриття діалогу — окремий fetch із Postgres за id: index ніколи не стає записом.',
          },
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'Filter context is free relevance and free caching', uk: 'Filter-контекст — це безкоштовні relevance і кеш' },
          md: {
            en: 'Put every exact predicate — tenant, channel, date range, QC score — in `filter`, and only the free-text in `must`. Filters do not contribute to the score and OpenSearch caches them, so you get *correct* relevance (only the query text ranks) and speed (the structured constraints are a cached bitset) at once. The common miss is matching structured fields in query context, paying BM25 cost to answer a yes/no and muddying the ranking with fields that should only gate, never score.',
            uk: 'Клади кожен точний предикат — tenant, channel, діапазон дат, QC-оцінку — у `filter`, а в `must` лише free-text. Filters не додають до score, і OpenSearch їх кешує, тож ти отримуєш *коректну* relevance (ранжує лише текст запиту) і швидкість (структурні обмеження — кешований bitset) одразу. Типовий промах — матчити структурні поля в query-контексті, платити ціну BM25 за відповідь так/ні й каламутити ранжування полями, що мають лише гейтити, а не скорити.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'Postgres stays the source of truth (messages, partitioned by month); the search store is a derived, rebuildable projection — never authoritative. Losing it is downtime for search, never data loss.',
      uk: 'Postgres лишається source of truth (messages, партиції по місяцях); пошукове сховище — похідна, відбудовувана проєкція, ніколи не авторитетна. Її втрата — downtime пошуку, не втрата даних.',
    },
    {
      en: 'PG full-text is real and often enough for hot recent data (GIN + websearch_to_tsquery + ts_rank + ts_headline) — but walls at BM25 relevance, ranking cost, facets, no Ukrainian config, and OLTP-workload contention.',
      uk: 'Повнотекст PG реальний і часто достатній для гарячих свіжих даних (GIN + websearch_to_tsquery + ts_rank + ts_headline) — але має стелю на BM25-relevance, ціні ранжування, facets, відсутності ua-конфігурації й конкуренції з OLTP.',
    },
    {
      en: 'OpenSearch earns its place because Task 4 needs two-language relevance + facet counts + heavy ad-hoc queries at billions of rows, off the operational box — not because “search = Elasticsearch.”',
      uk: 'OpenSearch заслуговує місце, бо Задача 4 потребує двомовної relevance + facet-лічильників + важких ad-hoc запитів на мільярдах рядків, геть від операційного вузла — а не тому, що «пошук = Elasticsearch».',
    },
    {
      en: 'Tenant isolation is a security boundary: shared index + routing + a server-injected mandatory tenant filter, asserted by a cross-tenant test; give the 40% whale its own shards so it cannot starve the rest.',
      uk: 'Ізоляція tenant’ів — security-межа: shared index + routing + серверно-інʼєктований обовʼязковий tenant-filter, підтверджений cross-tenant тестом; дай 40%-киту власні шарди, щоб він не морив решту.',
    },
    {
      en: 'Query shape drives the design: free-text in must (BM25 scores), exact predicates in filter (cached, no scoring), facets as aggregations, snippets via highlight — but open the full dialog from Postgres by id.',
      uk: 'Форма запиту веде дизайн: free-text у must (BM25 скорить), точні предикати у filter (кеш, без скорингу), facets як aggregations, сніпети через highlight — але повний діалог відкривай із Postgres за id.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Letting the index become a second source of truth', uk: 'Дати index’у стати другим source of truth' },
      body: {
        en: 'The moment an authoritative write lands only in OpenSearch, you inherit distributed transactions and “which store is right?” reconciliation — the exact pain a projection avoids. Keep every field derivable from Postgres; if you cannot rebuild the whole index from a SELECT, it is not a projection.',
        uk: 'Щойно авторитетний запис лягає лише в OpenSearch, ти успадковуєш distributed-транзакції і звірку «хто правий?» — саме той біль, якого уникає проєкція. Тримай кожне поле похідним від Postgres; якщо не можеш відбудувати весь index із SELECT — це не проєкція.',
      },
    },
    {
      title: { en: 'Adding OpenSearch before you hit a wall', uk: 'Додати OpenSearch до того, як вперся у стіну' },
      body: {
        en: 'Standing up a search cluster preemptively buys a sync pipeline, rebuilds, and ops weight you did not need — while PG full-text would have served the hot data fine. Ship Postgres full-text first; add the index when a specific requirement (ua relevance, facets at scale, workload isolation) actually breaks.',
        uk: 'Підняти пошуковий кластер завчасно — це купити sync-пайплайн, rebuild’и й вагу ops, якої не треба — тоді як повнотекст PG обслужив би гарячі дані добре. Спершу випусти повнотекст Postgres; додай index, коли конкретна вимога (ua-relevance, facets на масштабі, ізоляція workload) справді ламається.',
      },
    },
    {
      title: { en: 'Trusting the client for tenant scoping', uk: 'Довіряти клієнту скоуп tenant’а' },
      body: {
        en: 'Reading tenant_id from the request (or a spoofable claim) turns one missing filter into a cross-tenant breach. Inject the filter server-side after authorization, from the session tenant, and prove isolation with a test that demands zero foreign hits. A missing tenant filter is a missing WHERE on a DELETE.',
        uk: 'Читати tenant_id із запиту (чи підробного claim’а) — це перетворити один відсутній filter на cross-tenant breach. Інʼєктуй filter серверно після авторизації, з tenant’а сесії, і доведи ізоляцію тестом, що вимагає нуль чужих влучень. Відсутній tenant-filter — це відсутній WHERE у DELETE.',
      },
    },
    {
      title: { en: 'One analyzer for both languages', uk: 'Один analyzer на обидві мови' },
      body: {
        en: 'Indexing ua and en text through a single english (or simple) analyzer collapses Ukrainian recall — english stemming mangles ua, and simple stems nothing. Analyze the two languages on separate sub-fields (body.en, body.uk) with the right analyzer each, and query both; the same trap sinks PG full-text, which has no Ukrainian config at all.',
        uk: 'Індексувати ua й en текст через єдиний english (чи simple) analyzer — обвалити ua recall: english-стемінг калічить ua, а simple не стемить нічого. Аналізуй дві мови на окремих sub-fields (body.en, body.uk) з правильним analyzer’ом кожна й питай обидві; та сама пастка топить повнотекст PG, який ua-конфігурації не має взагалі.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'You already run Postgres. Why add OpenSearch for search at all?',
        uk: 'У вас вже є Postgres. Навіщо взагалі додавати OpenSearch для пошуку?',
      },
      a: {
        en: 'Because Task 4’s combination breaks PG full-text on five axes at once: two-language relevance (Postgres has no Ukrainian config), BM25-quality ranking (ts_rank is term-frequency), facet counts (a GROUP BY per query, no facet engine), ranking cost at 1.5–3 billion rows (GIN finds matches but re-reads rows to rank), and workload isolation (the search box is the OLTP box serving 50–2000 writes/s). OpenSearch is an inverted index built for exactly that shape, on its own cluster. I would still ship PG full-text first for the hot three months and add OpenSearch when a specific wall blocks the requirement — but the requirement here clearly does.',
        uk: 'Бо комбінація Задачі 4 ламає повнотекст PG одразу по пʼятьох осях: двомовна relevance (у Postgres нема ua-конфігурації), ранжування якості BM25 (ts_rank — це частота), facet-лічильники (GROUP BY на запит, без facet-рушія), ціна ранжування на 1.5–3 млрд рядків (GIN знаходить збіги, але перечитує рядки для ранжування) та ізоляція workload (пошуковий вузол — це OLTP-вузол на 50–2000 записів/с). OpenSearch — це inverted index саме під цю форму, на власному кластері. Я б усе одно спершу випустив повнотекст PG для гарячих трьох місяців і додав OpenSearch, коли конкретна стіна блокує вимогу — але тут вимога явно блокує.',
      },
      level: 'middle',
    },
    {
      q: {
        en: 'If OpenSearch is “just a projection,” what does that framing buy you operationally?',
        uk: 'Якщо OpenSearch — «лише проєкція», що дає це формулювання операційно?',
      },
      a: {
        en: 'It collapses the risk model. Because every document is rebuildable from Postgres, there is no backup-as-truth for search, no cross-store transaction to keep two databases consistent, and no reconciliation debate — when the index and the table disagree, Postgres wins, always. Disaster recovery for search becomes a rebuild script you can run deliberately, not an incident. The price you pay is sync lag (≤30 s here, acceptable) and a rebuild window — both cheap next to the distributed-transaction and consistency problems an authoritative second store would cost. The framing is not pedantry; it is what lets you treat the index as disposable and sleep at night.',
        uk: 'Воно згортає risk-модель. Оскільки кожен документ відбудовується з Postgres, нема backup’а-як-істини для пошуку, нема cross-store транзакції, щоб тримати дві бази консистентними, і нема суперечки звірки — коли index і таблиця не згодні, Postgres виграє завжди. Disaster recovery для пошуку стає скриптом відбудови, який запускаєш свідомо, а не інцидентом. Ціна — sync-lag (≤30 с тут, прийнятно) і вікно відбудови — обидва дешеві поруч із проблемами distributed-транзакцій і консистентності, які коштував би авторитетний другий store. Формулювання — не педантизм; це те, що дозволяє тримати index одноразовим і спати вночі.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'One tenant is 40% of the corpus. How do you keep the other 199 fast and isolated?',
        uk: 'Один tenant — 40% корпусу. Як тримати решту 199 швидкими й ізольованими?',
      },
      a: {
        en: 'Two separate concerns. Isolation is a security boundary: a shared index with a server-injected mandatory tenant filter (added after authorization, never from the client) plus routing by tenant, and an integration test that fires one tenant’s query and demands zero foreign hits. Performance is the noisy-neighbor problem: routing makes the 40% tenant a hot shard, so I give the whale its own index or dedicated shards so its heavy scans do not steal latency from the small tenants sharing a node, and I monitor per-tenant latency, not just cluster-wide averages that the whale would hide. Index-per-tenant would isolate both automatically but explodes shard count at 200 tenants, so I reserve dedicated indices for the few tenants big enough to earn them.',
        uk: 'Дві окремі речі. Ізоляція — security-межа: shared index із серверно-інʼєктованим обовʼязковим tenant-filter (додається після авторизації, ніколи від клієнта) плюс routing за tenant’ом, і інтеграційний тест, що стріляє запитом одного tenant’а й вимагає нуль чужих влучень. Продуктивність — проблема noisy neighbor: routing робить 40%-tenant’а гарячим шардом, тож я даю киту власний index або виділені шарди, щоб його важкі скани не крали latency в малих tenant’ів на спільному вузлі, і моніторю per-tenant latency, а не лише середні по кластеру, які кит сховав би. Index-per-tenant ізолював би обидва автоматично, але роздуває шарди на 200 tenant’ах, тож виділені індекси лишаю для тих кількох, хто достатньо великий, щоб їх заслужити.',
      },
      level: 'senior',
    },
  ],
  seeAlso: ['m12-history-sync-gdpr', 'm6-event-log', 'm13-transport-matrix'],
  sources: [
    { title: 'PostgreSQL 18 — 12.3 Controlling Text Search (websearch_to_tsquery, ts_rank, ts_headline)', url: 'https://www.postgresql.org/docs/18/textsearch-controls.html' },
    { title: 'PostgreSQL 18 — 12.9 GIN/GiST index support for full-text search', url: 'https://www.postgresql.org/docs/18/textsearch-indexes.html' },
    { title: 'PostgreSQL 18 — 12.6 Dictionaries & text-search configurations (Snowball languages)', url: 'https://www.postgresql.org/docs/18/textsearch-dictionaries.html' },
    { title: 'OpenSearch — Query DSL (bool query, filter context, aggregations)', url: 'https://docs.opensearch.org/latest/query-dsl/' },
    { title: 'OpenSearch — Reindex & index aliases (zero-downtime rebuild)', url: 'https://docs.opensearch.org/latest/api-reference/document-apis/reindex/' },
  ],
};
