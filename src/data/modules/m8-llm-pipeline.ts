import type { Module } from '../types';

/*
 * M8 · AI QC on an event log — the QC pipeline: LLM budget & backpressure (Task 2, part 3 of 3).
 * Facts web-verified 2026-07-16 (see `sources`): async Batch APIs (OpenAI, Anthropic) run ~50% cheaper
 * on a SEPARATE quota but complete within a 24 h window → unusable for a 15-min SLA, ideal for replay.
 * Synchronous LLM APIs are bounded by per-tier RPM/TPM. Kafka's log is the buffer: at-least-once +
 * idempotent upsert make redelivery/replay safe (M6/M7). Consumer lag is the backpressure signal.
 */
export const m8: Module = {
  id: 'm8-llm-pipeline',
  num: 8,
  section: 's2-event-log',
  order: 3,
  level: 'senior',
  title: { en: 'The QC pipeline: LLM budget & backpressure', uk: 'QC-пайплайн: бюджет LLM і backpressure' },
  tagline: {
    en: '100% of dialogs scored within 15 min on a capped budget: cheap-model triage, batching, and lag as a feature.',
    uk: '100% діалогів оцінено за 15 хв на обмеженому бюджеті: тріаж дешевою моделлю, батчінг і лаг як фіча.',
  },
  readMins: 13,
  mentalModel: {
    en: 'An offline consumer’s superpower is falling behind on purpose — the log absorbs bursts so the LLM never has to.',
    uk: 'Суперсила офлайн-споживача — свідомо відставати: лог поглинає сплески, щоб LLM не мусив.',
  },
  topics: [
    {
      id: 'scoring-within-15-min',
      title: { en: 'The SLA is a lag budget, not a latency', uk: 'SLA — це бюджет lag, а не latency' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Read the requirement precisely: “**100% of dialogs scored within 15 minutes** of closing,” not “instantly.” Those fifteen minutes are the whole design freedom. They mean the QC consumer is *allowed* to lag by up to ~15 minutes of events, so it never has to be provisioned for the 2000/s peak — it is provisioned near the **average**, and the log (M6) absorbs the bursts as lag. This is backpressure done right: **the log is the buffer, lag is the queue depth, and the SLA becomes “keep p99 lag under 15 minutes of throughput.”** Scoring is triggered on `dialog.closed` (or a short debounce after the last message) — you score a *conversation*, not a line — so the unit of work matches the unit of ordering (the `dialogId` partition key from M7). The anti-pattern is **synchronous scoring** in the operator’s request path: it chains human-visible latency to the LLM, melts down on the first burst, and has nowhere to put backlog. Offline, buffered, and 15 minutes late by design is the correct shape.',
            uk: 'Прочитайте вимогу точно: «**100% діалогів оцінено за 15 хвилин** після закриття», а не «миттєво». Ці пʼятнадцять хвилин — уся свобода дизайну. Вони означають, що QC-consumer’у *дозволено* відставати до ~15 хвилин подій, тож його не треба провіжинити під пік 2000/с — його провіжинять близько до **середнього**, а лог (M6) поглинає сплески як lag. Це правильний backpressure: **лог — це буфер, lag — глибина черги, а SLA стає «тримай p99 lag меншим за 15 хвилин throughput».** Оцінка тригериться на `dialog.closed` (або короткий debounce після останнього повідомлення) — ви оцінюєте *розмову*, а не рядок — тож одиниця роботи збігається з одиницею порядку (ключ партиції `dialogId` з M7). Анти-патерн — **синхронна оцінка** в request-шляху оператора: вона чіпляє видиму людині latency до LLM, плавиться на першому сплеску й не має куди подіти backlog. Офлайн, буферизовано й на 15 хвилин пізніше за задумом — правильна форма.',
          },
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'Turn the SLA into one number', uk: 'Перетворіть SLA на одне число' },
          md: {
            en: 'Max tolerable lag (messages) ≈ 15 min × peak events/s. At 2000/s that is ~1.8M events of headroom before you miss the SLA — so “lag < 1.8M and not trending up” is both your alert threshold and your capacity target. Sizing, alerting, and the promise to the customer are now the same arithmetic.',
            uk: 'Максимально терпимий lag (повідомлень) ≈ 15 хв × пік подій/с. За 2000/с це ~1,8М подій запасу до зриву SLA — тож «lag < 1,8М і не росте» — це і поріг алерту, і ціль по потужності. Сайзинг, алертинг і обіцянка клієнту тепер одна арифметика.',
          },
        },
      ],
    },
    {
      id: 'cheap-vs-expensive-model-triage',
      title: { en: 'Triage: cheap model first, escalate the risky few', uk: 'Тріаж: спершу дешева модель, ескалюємо ризиковані одиниці' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The budget is capped, so running the expensive model on 100% of dialogs is off the table — and unnecessary, because most dialogs are obviously fine. The pattern is a **cascade**: a cheap, fast first pass scores *everything* (a small classifier, a distilled model, or even rules on keywords + sentiment), and only the fraction it flags as **risky or low-confidence** escalates to the expensive model for a real judgement. If the cheap pass costs ~1/100th of the expensive one and 5% escalate, the blended cost is roughly `cheap + 0.05 × expensive` — an order of magnitude under scoring everything expensively, for essentially the same catch rate on the cases that matter. Cost here is a **design variable you allocate**, exactly like latency: you spend it where risk lives. The number to watch is the **escalation rate**: it *is* your budget. A model or prompt change that quietly pushes escalation from 5% to 40% is a 4–8× cost incident with no error in the logs — so alert on it like an SLO.',
            uk: 'Бюджет обмежений, тож ганяти дорогу модель на 100% діалогів — виключено, та й непотрібно, бо більшість діалогів очевидно нормальні. Патерн — **каскад**: дешевий швидкий перший прохід оцінює *усе* (малий класифікатор, дистильована модель або навіть правила на ключових словах + sentiment), і лише частка, яку він позначив як **ризиковану чи з низькою впевненістю**, ескалюється до дорогої моделі за справжнім вироком. Якщо дешевий прохід коштує ~1/100 дорогого й ескалюється 5%, змішана вартість ≈ `cheap + 0.05 × expensive` — на порядок менше, ніж оцінювати все дорого, за практично тієї ж вилову на важливих випадках. Вартість тут — **проєктна змінна, яку ви розподіляєте**, точно як latency: витрачаєте її там, де живе ризик. Число, за яким стежити, — **escalation rate**: воно *і є* ваш бюджет. Зміна моделі чи промпта, що тихо піднімає ескалацію з 5% до 40%, — це інцидент вартості ×4–8 без жодної помилки в логах, тож алертьте на нього як на SLO.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'Two tiers, one budget — the cheap tier is a filter, the expensive tier is the verdict.',
            uk: 'Два рівні, один бюджет — дешевий рівень це фільтр, дорогий — вирок.',
          },
          head: [
            { en: 'Tier', uk: 'Рівень' },
            { en: 'Runs on', uk: 'Працює на' },
            { en: 'Job', uk: 'Робота' },
            { en: 'Cost lever', uk: 'Важіль вартості' },
          ],
          rows: [
            [
              { en: 'Cheap first pass', uk: 'Дешевий перший прохід' },
              { en: '100% of dialogs', uk: '100% діалогів' },
              { en: 'Filter out the obviously-fine', uk: 'Відсіяти очевидно-нормальні' },
              { en: 'Keep it tiny & cached', uk: 'Тримати крихітним і кешованим' },
            ],
            [
              { en: 'Expensive verdict', uk: 'Дорогий вирок' },
              { en: 'The flagged few (~5%)', uk: 'Позначені одиниці (~5%)' },
              { en: 'Real compliance judgement', uk: 'Справжній вирок compliance' },
              { en: 'Watch the escalation rate', uk: 'Стежити за escalation rate' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Confidence gates the spend', uk: 'Впевненість керує витратами' },
          md: {
            en: 'Escalate on the cheap model’s *uncertainty*, not on a fixed sample: send the expensive model exactly the dialogs the cheap one can’t confidently clear. This concentrates budget on ambiguity, and it degrades gracefully — if the budget tightens, raise the confidence threshold and escalate fewer; if a regulator wants more scrutiny, lower it. The knob is a single number, and it maps directly to dollars per hour.',
            uk: 'Ескалюйте за *невпевненістю* дешевої моделі, а не за фіксованим семплом: шліть дорогій моделі саме ті діалоги, які дешева не може впевнено закрити. Це концентрує бюджет на неоднозначності й деградує мʼяко — якщо бюджет стиснувся, підніміть поріг впевненості й ескалюйте менше; якщо регулятор хоче більше уваги, опустіть. Ручка — одне число, і воно прямо мапиться в долари за годину.',
          },
        },
      ],
    },
    {
      id: 'batching-and-rate-limits',
      title: { en: 'Batching, rate limits & the two API modes', uk: 'Батчінг, rate limits і два режими API' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'The LLM endpoint is the scarce resource, and it comes in **two modes that map onto two of our jobs**. The **synchronous** API is bounded by per-tier **RPM/TPM** (requests/tokens per minute); you serve the **15-minute live SLA** here by **micro-batching** — pack many dialogs into each request up to the token budget — and by fronting it with a **token bucket** (the exact M4 pattern, reused), so when the provider returns `429` the consumer simply *slows down*: lag grows, the log holds, nothing is lost. The **asynchronous Batch API** (OpenAI, Anthropic) is **~50% cheaper on a separate quota** that doesn’t touch your sync RPM/TPM — but it completes within a **24-hour window**, which **disqualifies it for the live path** and makes it **perfect for the 30-day replay** (M7): re-scoring history has no latency SLA, so you run it at half price on its own quota while live scoring keeps its budget. One pipeline, two lanes: sync + micro-batch for *now*, async Batch for *reprocessing*.',
            uk: 'LLM-ендпойнт — дефіцитний ресурс, і він приходить у **двох режимах, що лягають на дві наші роботи**. **Синхронний** API обмежений потарифними **RPM/TPM** (запити/токени за хвилину); **15-хвилинний live SLA** ви обслуговуєте тут **мікро-батчінгом** — пакуєте багато діалогів у кожен запит до бюджету токенів — і ставите попереду **token bucket** (той самий патерн M4, перевикористаний), тож коли провайдер повертає `429`, consumer просто *сповільнюється*: lag росте, лог тримає, нічого не втрачено. **Асинхронний Batch API** (OpenAI, Anthropic) — **~50% дешевший на окремій квоті**, що не чіпає ваші sync RPM/TPM — але завершується у **24-годинному вікні**, що **дискваліфікує його для live-шляху** і робить **ідеальним для 30-денного replay** (M7): переоцінка історії не має latency SLA, тож ви ганяєте її за півціни на власній квоті, поки live-оцінка тримає свій бюджет. Один пайплайн, дві смуги: sync + мікро-батч для *зараз*, async Batch для *переобробки*.',
          },
        },
        {
          kind: 'code',
          lang: 'typescript',
          code: `// Live lane: eachBatch + token bucket. A 429 grows lag; the log is the buffer, so nothing drops.
await consumer.run({
  eachBatch: async ({ batch, resolveOffset, commitOffsetsIfNecessary }) => {
    const dialogs = groupByDialog(batch.messages);          // one LLM call per micro-batch of dialogs
    await tokenBucket.take(estimateTokens(dialogs));        // M4's bucket = the provider's TPM budget
    try {
      const scores = await llm.scoreBatch(dialogs);         // sync API, packed to the token budget
      await scores.upsertAll();                             // idempotent write (next topic) …
      for (const m of batch.messages) resolveOffset(m.offset);
      await commitOffsetsIfNecessary();                     // …commit AFTER the write → at-least-once
    } catch (e) {
      if (isRateLimited(e)) { await sleep(retryAfter(e)); return; } // don't commit → redeliver, lag grows
      throw e;
    }
  },
});`,
          note: {
            en: 'Committing only after the scores are written is the whole at-least-once contract (M6): a crash mid-batch redelivers, the idempotent upsert absorbs the duplicate, and lag — not data loss — is the cost of a bad minute.',
            uk: 'Коміт лише після запису оцінок — це весь контракт at-least-once (M6): падіння посеред батча передоставляє, ідемпотентний upsert поглинає дубль, а ціною поганої хвилини стає lag, а не втрата даних.',
          },
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'Micro-batching must respect partition ordering', uk: 'Мікро-батчінг має поважати порядок партицій' },
          md: {
            en: 'Batch for throughput, but don’t reorder a dialog: since all events of a `dialogId` are in one partition (M7), score per-dialog in offset order and only parallelize *across* dialogs/partitions. A batch that mixes and reorders one dialog’s turns will hand the model a scrambled conversation. Concurrency lives between partitions, never inside one.',
            uk: 'Батчте заради throughput, але не переставляйте діалог: оскільки всі події `dialogId` в одній партиції (M7), оцінюйте по-діалогово в порядку offset і паралельте лише *між* діалогами/партиціями. Батч, що змішав і переставив репліки одного діалогу, віддасть моделі скремблену розмову. Конкурентність живе між партиціями, ніколи всередині однієї.',
          },
        },
      ],
    },
    {
      id: 'idempotent-scoring',
      title: { en: 'Idempotent scoring: the store is disposable', uk: 'Ідемпотентна оцінка: сховище одноразове' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'At-least-once redelivery (M6) and replay (M7) both hand the scorer the same event more than once — so the write **must be idempotent** or every safety net becomes a double-count. Key the score by **`(dialogId, modelVersion)`** and **UPSERT**: reprocessing converges to one row per dialog per model, autocommit is safe, and a v2 replay writes a parallel `modelVersion` without clobbering v1. Two reinforcing consequences. First, where the LLM call itself has a side effect worth money, pass an **idempotency key** so a retried request isn’t billed twice. Second — and this is the senior framing — **the scores table is a derived, disposable projection of the log**, exactly like Task 4’s search index (M11): losing it is not data loss, it is a *rebuild*, because the log still holds every event and a replay regenerates every score. Design it versioned by model and rebuildable by group, and “our scoring had a bug last week” stops being an archaeology project and becomes `qc-replay-v3`.',
            uk: 'Передоставка at-least-once (M6) і replay (M7) обидва віддають scorer’у ту саму подію не раз — тож запис **мусить бути ідемпотентним**, інакше кожна страхувальна сітка стає подвійним підрахунком. Ключуйте оцінку за **`(dialogId, modelVersion)`** і робіть **UPSERT**: переобробка сходиться до одного рядка на діалог на модель, autocommit безпечний, а v2-replay пише паралельний `modelVersion`, не затираючи v1. Два взаємопідсилювані наслідки. Перший: де сам виклик LLM має side effect, вартий грошей, передавайте **idempotency key**, щоб повторений запит не оплатили двічі. Другий — і це сеньйорська рамка — **таблиця оцінок це похідна, одноразова проєкція логу**, точно як пошуковий index Задачі 4 (M11): її втрата — не втрата даних, а *rebuild*, бо лог досі тримає кожну подію, і replay регенерує кожну оцінку. Проєктуйте її версіонованою за моделлю й відбудовуваною за групою — і «наша оцінка мала баг минулого тижня» перестає бути археологією й стає `qc-replay-v3`.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Scores are a cache of the log', uk: 'Оцінки — це кеш логу' },
          md: {
            en: 'Treat the scoring DB as rebuildable, not precious. It buys you fearless iteration: try a new prompt, a cheaper model, a stricter rule — worst case you replay and overwrite a `modelVersion`. The same disposability shows up in Task 4’s OpenSearch projection (M11) and is the general lesson of the log: keep exactly one source of truth (the events) and let every other store be a rebuildable view of it.',
            uk: 'Ставтеся до scoring-БД як до відбудовуваної, а не до коштовності. Це купує безстрашну ітерацію: пробуйте новий промпт, дешевшу модель, суворіше правило — у гіршому разі ви replay’ните й перезапишете `modelVersion`. Та сама одноразовість зʼявляється у OpenSearch-проєкції Задачі 4 (M11) і є загальним уроком логу: тримайте рівно одне джерело істини (події), а кожне інше сховище хай буде відбудовуваним видом на нього.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'The 15-minute SLA is a lag budget: the consumer may trail by ~15 min of events, so provision near average and let the log absorb bursts. Max lag ≈ 15 min × peak events/s is your alert and capacity number.',
      uk: '15-хвилинний SLA — це бюджет lag: consumer може відставати на ~15 хв подій, тож провіжиньте близько до середнього й дайте логу поглинати сплески. Макс. lag ≈ 15 хв × пік подій/с — ваше число для алерту й потужності.',
    },
    {
      en: 'A cheap first pass scores 100%, escalating only the risky/low-confidence few to the expensive model; blended cost ≈ cheap + escalation-rate × expensive. The escalation rate IS the budget — alert on it.',
      uk: 'Дешевий перший прохід оцінює 100%, ескалюючи до дорогої моделі лише ризиковані/невпевнені одиниці; змішана вартість ≈ cheap + escalation-rate × expensive. Escalation rate І Є бюджет — алертьте на нього.',
    },
    {
      en: 'Live path = synchronous API + micro-batching under a token bucket (M4); a 429 just grows lag. Replay path = the ~50%-cheaper async Batch API, whose 24 h window disqualifies it from the live SLA.',
      uk: 'Live-шлях = синхронний API + мікро-батчінг під token bucket (M4); 429 просто ростить lag. Replay-шлях = ~50% дешевший async Batch API, чиє 24-год вікно дискваліфікує його для live SLA.',
    },
    {
      en: 'Commit offsets only after the scores are written; a crash mid-batch redelivers and the idempotent upsert absorbs it — lag, not loss, is the cost of a bad minute.',
      uk: 'Комітьте offsets лише після запису оцінок; падіння посеред батча передоставляє, а ідемпотентний upsert це поглинає — ціна поганої хвилини це lag, а не втрата.',
    },
    {
      en: 'Key scores by (dialogId, modelVersion) and upsert: the store is a disposable projection of the log (like M11’s index), so a scoring bug is a replay, not an archaeology project.',
      uk: 'Ключуйте оцінки за (dialogId, modelVersion) і робіть upsert: сховище — одноразова проєкція логу (як index у M11), тож баг оцінки — це replay, а не археологія.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Scoring synchronously in the request path', uk: 'Синхронна оцінка в request-шляху' },
      body: {
        en: 'Calling the LLM while an operator waits chains human latency to a rate-limited model and has nowhere to put a burst — the first 2000/s spike melts it. Consume the log offline and let lag, bounded by the 15-min budget, be the shock absorber.',
        uk: 'Виклик LLM, поки оператор чекає, чіпляє людську latency до моделі з rate limit і не має куди подіти сплеск — перший пік 2000/с його плавить. Споживайте лог офлайн і дайте lag, обмеженому 15-хв бюджетом, бути амортизатором.',
      },
    },
    {
      title: { en: 'Running the expensive model on everything', uk: 'Ганяти дорогу модель на всьому' },
      body: {
        en: 'Skipping triage blows the capped budget for no extra safety, since most dialogs are obviously fine. Filter with a cheap pass and escalate only low-confidence cases; then watch the escalation rate, because a prompt regression that quietly doubles it doubles the bill with no error logged.',
        uk: 'Пропустити тріаж — злити обмежений бюджет без додаткової безпеки, бо більшість діалогів очевидно нормальні. Фільтруйте дешевим проходом і ескалюйте лише невпевнені; тоді стежте за escalation rate, бо регресія промпта, що тихо його подвоює, подвоює рахунок без жодної помилки в лозі.',
      },
    },
    {
      title: { en: 'Using the async Batch API for the live SLA', uk: 'Використати async Batch API для live SLA' },
      body: {
        en: 'The 50%-off Batch APIs complete within 24 hours, so they cannot meet “scored within 15 minutes.” They’re the right tool for the 30-day replay (no latency SLA, half price, separate quota) — not the live lane. Match the API mode to the latency requirement of each lane.',
        uk: 'Batch API зі знижкою 50% завершуються в межах 24 годин, тож не можуть виконати «оцінено за 15 хвилин». Це правильний інструмент для 30-денного replay (без latency SLA, півціни, окрема квота), а не для live-смуги. Підганяйте режим API під вимогу latency кожної смуги.',
      },
    },
    {
      title: { en: 'Non-idempotent score writes', uk: 'Не-ідемпотентні записи оцінок' },
      body: {
        en: 'If a score insert isn’t keyed and upserted, at-least-once redelivery and every replay duplicate it — corrupting metrics and, if the LLM call bills per request without an idempotency key, the invoice too. Make the write (dialogId, modelVersion)-keyed and the paid call idempotency-keyed before you rely on replay.',
        uk: 'Якщо insert оцінки не за ключем і не upsert, передоставка at-least-once і кожен replay його дублюють — псуючи метрики і, якщо виклик LLM тарифікується за запит без idempotency key, ще й рахунок. Зробіть запис за ключем (dialogId, modelVersion), а платний виклик — з idempotency key, перш ніж покладатись на replay.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'The requirement is “100% of dialogs scored within 15 minutes.” How does that number change your architecture versus “score in real time”?',
        uk: 'Вимога — «100% діалогів оцінено за 15 хвилин». Як це число змінює архітектуру проти «оцінювати в реальному часі»?',
      },
      a: {
        en: 'It converts a latency problem into a throughput-with-buffer problem. Fifteen minutes of allowed lag means I provision the LLM stage for average load, not peak, and let Kafka’s log hold bursts as consumer lag — max lag ≈ 15 min × peak rate is both my SLA alarm and my capacity target. Real-time scoring, by contrast, would force peak provisioning, put a rate-limited model in the user’s path, and have nowhere to absorb a spike. So the 15 minutes isn’t slack to apologize for — it’s the single assumption that makes the system cheap and burst-proof.',
        uk: 'Вона перетворює проблему latency на проблему throughput-із-буфером. Пʼятнадцять хвилин дозволеного lag означають, що я провіжиню стадію LLM під середнє навантаження, не під пік, і даю логу Kafka тримати сплески як consumer lag — макс. lag ≈ 15 хв × пік — це і мій алярм по SLA, і ціль по потужності. Оцінка в реальному часі натомість змусила б провіжинити під пік, поставила б модель із rate limit у шлях користувача й не мала б куди поглинути сплеск. Тож ці 15 хвилин — не запас, за який треба вибачатись, а єдине припущення, що робить систему дешевою й стійкою до сплесків.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'Your LLM budget is fixed but dialog volume doubled. Give me three levers before you ask for more money.',
        uk: 'Ваш бюджет LLM фіксований, а обсяг діалогів подвоївся. Дайте три важелі, перш ніж просити ще грошей.',
      },
      a: {
        en: 'One: raise the cheap-pass confidence threshold so fewer dialogs escalate to the expensive model — escalation rate is the dominant cost term. Two: micro-batch harder and cache — pack more dialogs per request to cut per-call overhead, and skip re-scoring identical templated messages. Three: move everything that isn’t the live 15-min SLA — the 30-day replay, ML sampling — onto the async Batch API at ~50% off on its own quota. If all three aren’t enough, then I ask for budget, but now with a cost-per-dialog curve that shows exactly what the money buys.',
        uk: 'Перший: підняти поріг впевненості дешевого проходу, щоб менше діалогів ескалювалось до дорогої моделі — escalation rate це домінантний доданок вартості. Другий: сильніше мікро-батчити й кешувати — пакувати більше діалогів на запит, щоб зрізати overhead на виклик, і не переоцінювати ідентичні шаблонні повідомлення. Третій: перенести все, що не є live 15-хв SLA — 30-денний replay, ML-семплінг — на async Batch API за ~50% на власній квоті. Якщо трьох замало, тоді прошу бюджет, але вже з кривою вартість-на-діалог, що показує, що саме купують гроші.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'A consumer crashes mid-batch after calling the LLM but before committing offsets. What happens to correctness and to cost?',
        uk: 'Consumer падає посеред батча після виклику LLM, але до коміту offsets. Що з коректністю й вартістю?',
      },
      a: {
        en: 'On restart the batch is redelivered from the last committed offset, so those dialogs are scored again — correctness is preserved because the write is keyed on (dialogId, modelVersion) and upserted, so the second pass overwrites rather than duplicates. Cost is the real exposure: the LLM call runs a second time. If it’s a paid synchronous call, I want an idempotency key so the retry isn’t billed twice, or I structure the batch so the expensive escalations are committed in smaller units. Net: at-least-once plus idempotent writes keeps the data correct; the money is protected by idempotency keys and small commit granularity around the expensive tier.',
        uk: 'Після рестарту батч передоставляється з останнього закоміченого offset, тож ті діалоги оцінюються знову — коректність збережена, бо запис за ключем (dialogId, modelVersion) і upsert, тож другий прохід перезаписує, а не дублює. Справжній ризик — вартість: виклик LLM іде вдруге. Якщо це платний синхронний виклик, я хочу idempotency key, щоб retry не оплатили двічі, або структурую батч так, щоб дорогі ескалації комітились меншими одиницями. Підсумок: at-least-once плюс ідемпотентні записи тримають дані коректними; гроші захищають idempotency keys і мала гранульованість коміту навколо дорогого рівня.',
      },
      level: 'staff',
    },
  ],
  seeAlso: ['m7-consumers-replay', 'm4-broadcast-pipeline', 'm11-history-derived', 'm13-transport-matrix'],
  sources: [
    { title: 'OpenAI — Batch API (≈50% cheaper, separate enqueued-token quota, 24 h window)', url: 'https://developers.openai.com/api/docs/guides/batch' },
    { title: 'OpenAI — Rate limits (RPM/TPM by tier)', url: 'https://developers.openai.com/api/docs/guides/rate-limits' },
    { title: 'Anthropic — Message Batches (50% off, up to 10k/batch, within 24 h)', url: 'https://platform.claude.com/docs/en/build-with-claude/batch-processing' },
    { title: 'Confluent — consumer configs (at-least-once via commit-after-process)', url: 'https://docs.confluent.io/platform/current/installation/configuration/consumer-configs.html' },
    { title: 'Apache Kafka — design: consumers & offsets (lag as backpressure)', url: 'https://kafka.apache.org/documentation/#intro_consumers' },
  ],
};
