import type { Module } from '../types';

/*
 * M2 · The skeleton method (Section I, part 2 of 2). Teaches the repeatable walk every task section
 * follows (requirements → entities → schema → data flow → deep dive → failures/scale → trade-offs),
 * how to read a brief as a set of constraints that pick components, and the guide's signature lesson:
 * the cost of a duplicate INVERTS across the four tasks — there is no global "exactly once", only the
 * right delivery contract per message. Beginner level; the method the rest of the guide executes.
 */
export const m2: Module = {
  id: 'm2-method',
  num: 2,
  section: 's0-context',
  order: 2,
  level: 'beginner',
  title: { en: 'The skeleton method', uk: 'Метод-скелет' },
  tagline: {
    en: 'Requirements → entities → schema → data flow → deep dive → failures/scale → trade-offs: the walk every task follows.',
    uk: 'Вимоги → сутності → схема → потік даних → deep dive → відмови/масштаб → trade-offs: маршрут кожної задачі.',
  },
  readMins: 7,
  mentalModel: {
    en: 'A system-design answer is a guided walk through constraints — the skeleton keeps you from touring components instead.',
    uk: 'Відповідь у system design — це проведена екскурсія обмеженнями; скелет не дає зʼїхати в екскурсію компонентами.',
  },
  topics: [
    {
      id: 'the-skeleton',
      title: { en: 'The skeleton: one walk, seven steps', uk: 'Скелет: один маршрут, сім кроків' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Every task section in this guide walks the **same seven steps**: **requirements → entities → schema → data flow → deep dive → failures & scale → trade-offs.** It is a skeleton, not a script — you can start deeper or double back — but the order is deliberate, because each step *feeds the next*. Requirements produce the entities; entities become a schema; the schema constrains the data flow; the flow exposes the one hard case worth a deep dive; the deep dive is stress-tested against failures and scale; and trade-offs name what you consciously gave up. The most common way to fail a system-design conversation is to skip straight to the data flow — “I’ll use Kafka and Redis” — a **tour of components** with no constraints behind it. The skeleton forces you to earn each component from a requirement, so every box on your diagram has a reason a sceptic would accept.',
            uk: 'Кожна задача в цьому гайді йде **тими самими сімома кроками**: **вимоги → сутності → схема → потік даних → deep dive → відмови й масштаб → trade-offs.** Це скелет, не сценарій — можна почати глибше чи повернутись назад — але порядок свідомий, бо кожен крок *живить наступний*. Вимоги дають сутності; сутності стають схемою; схема обмежує потік даних; потік оголює один складний кейс, вартий deep dive; deep dive стрес-тестується проти відмов і масштабу; а trade-offs називають те, чим ви свідомо пожертвували. Найпоширеніший спосіб завалити розмову з system design — зістрибнути одразу в потік даних — «візьму Kafka і Redis» — це **екскурсія компонентами** без обмежень за ними. Скелет змушує заробити кожен компонент із вимоги, щоб кожна коробка на діаграмі мала причину, яку прийняв би скептик.',
          },
        },
        {
          kind: 'figure',
          fig: 'skeleton-method',
          caption: {
            en: 'The seven-step spine. Each step is driven by a constraint read from the brief, not a favourite component. Step 5 — the deep dive — is where the one hard case earns its depth.',
            uk: 'Хребет із семи кроків. Кожен крок веде обмеження з умови, а не улюблений компонент. Крок 5 — deep dive — де один складний кейс заробляє свою глибину.',
          },
        },
        {
          kind: 'callout',
          tone: 'tip',
          title: { en: 'Pick one deep dive and go all the way', uk: 'Оберіть один deep dive і йдіть до кінця' },
          md: {
            en: 'A brief usually hints, repeatedly, at the *one* thing that is genuinely hard — “500k without exceeding 30 msg/s,” “one slot one buyer under contention,” “re-score 30 days without stopping live.” That hint is your deep dive. Going deep on the hard case (and staying shallow on the boilerplate) is what separates a senior answer from a checklist; the skeleton’s step 5 exists to make you choose it out loud.',
            uk: 'Умова зазвичай неодноразово натякає на *одну* по-справжньому складну річ — «500k без перевищення 30 msg/с», «один слот один покупець під конкуренцією», «перерахувати 30 днів без зупинки live». Цей натяк і є ваш deep dive. Занурення в складний кейс (і поверховість на boilerplate) — те, що відрізняє сеньйорську відповідь від чек-листа; крок 5 скелета існує, щоб ви обрали його вголос.',
          },
        },
      ],
    },
    {
      id: 'reading-requirements-as-constraints',
      title: { en: 'Reading requirements as constraints', uk: 'Читати вимоги як обмеження' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'A requirement is not a wish; it is a **constraint that eliminates options.** The skill is to translate each line of a brief into a constraint, and each constraint into a component decision — turning adjectives (“fast”, “reliable”, “at scale”) into numbers, and numbers into architecture. “Must re-score the last 30 days” is not a nice-to-have; it is a *retention-and-replay* constraint that eliminates a queue and selects a log. “One slot, one buyer” is a *uniqueness invariant* that eliminates a broker and selects a database constraint. Read this way, most of the design is **already decided by the brief** — your job is to surface the constraint each requirement hides and let it pick the component, rather than picking a component and hoping it fits.',
            uk: 'Вимога — це не побажання; це **обмеження, що вилучає варіанти.** Майстерність — перекласти кожен рядок умови в обмеження, а кожне обмеження — в рішення про компонент: перетворити прикметники («швидко», «надійно», «на масштабі») в числа, а числа — в архітектуру. «Треба перерахувати останні 30 днів» — не бажане, а обмеження *retention-і-replay*, що вилучає чергу й обирає лог. «Один слот, один покупець» — це *інваріант унікальності*, що вилучає брокер і обирає constraint бази. Прочитане так, більшість дизайну **вже вирішена умовою** — ваша робота оголити обмеження, яке ховає кожна вимога, і дати йому обрати компонент, а не обрати компонент і сподіватись, що підійде.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'Turning a brief into architecture: the requirement phrase, the constraint it hides, and what it decides.',
            uk: 'Перетворення умови в архітектуру: фраза вимоги, обмеження, яке вона ховає, і що воно вирішує.',
          },
          head: [
            { en: 'Requirement phrase', uk: 'Фраза вимоги' },
            { en: 'The constraint it hides', uk: 'Обмеження, яке ховає' },
            { en: 'What it decides', uk: 'Що вирішує' },
          ],
          rows: [
            [
              { en: '“re-score the last 30 days”', uk: '«перерахувати останні 30 днів»' },
              { en: 'Retention + replay to new consumers', uk: 'Retention + replay до нових consumers' },
              { en: 'A log (Kafka), not a queue', uk: 'Лог (Kafka), не черга' },
            ],
            [
              { en: '“one slot, one buyer”', uk: '«один слот, один покупець»' },
              { en: 'A uniqueness invariant, atomic', uk: 'Інваріант унікальності, атомарний' },
              { en: 'A DB constraint, not a broker', uk: 'Constraint бази, не брокер' },
            ],
            [
              { en: '“500k in 2h, 30 msg/s per bot”', uk: '«500k за 2 год, 30 msg/с на бота»' },
              { en: 'A rate budget to spend evenly', uk: 'Бюджет темпу, витратити рівно' },
              { en: 'A pacer + queue, not a firehose', uk: 'Pacer + черга, не firehose' },
            ],
            [
              { en: '“search 2 years, 2 languages”', uk: '«пошук 2 роки, 2 мови»' },
              { en: 'Full-text beyond the DB’s ceiling', uk: 'Повнотекст поза стелею БД' },
              { en: 'A derived search store (OpenSearch)', uk: 'Похідне пошукове сховище (OpenSearch)' },
            ],
            [
              { en: '“a duplicate is worse than a loss”', uk: '«дубль гірший за втрату»' },
              { en: 'The delivery contract (semantics)', uk: 'Контракт доставки (семантика)' },
              { en: 'At-most-once vs at-least-once', uk: 'At-most-once проти at-least-once' },
            ],
          ],
        },
      ],
    },
    {
      id: 'cost-of-a-duplicate-per-task',
      title: { en: 'The cost of a duplicate inverts', uk: 'Ціна дубля інвертується' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Here is the guide’s signature lesson, and the clearest proof that constraints — not tools — drive design: **the cost of a duplicate, and of a loss, is different in every task, so the delivery contract flips between them.** There is no universal “exactly once” to switch on; there is only the honest question, *for this message, which is worse — losing it or delivering it twice?* — and its answer picks the semantic. A duplicated marketing blast means complaints and unsubscribes, so Task 1 chooses **at-most-once** and would rather drop 0.1%. A duplicated QC score is erased by an upsert while a *missed* dialog is a compliance hole, so Task 2 chooses **at-least-once** with idempotent consumers. A double booking puts two customers in the store at one time, so Task 3 demands **exactly one active row** — enforced by a database constraint, because no *transport* can promise it. Same platform, opposite contracts, because the messages mean different things.',
            uk: 'Ось фірмовий урок гайду й найясніший доказ, що дизайн ведуть обмеження, а не інструменти: **ціна дубля й ціна втрати різні в кожній задачі, тож контракт доставки перемикається між ними.** Немає універсального «exactly once», який можна ввімкнути; є лише чесне питання: *для цього повідомлення що гірше — втратити його чи доставити двічі?* — і відповідь обирає семантику. Дубльована маркетингова розсилка — це скарги й відписки, тож Задача 1 обирає **at-most-once** і радше втратить 0.1%. Дубльована QC-оцінка стирається upsert’ом, тоді як *пропущений* діалог — діра в compliance, тож Задача 2 обирає **at-least-once** з ідемпотентними consumers. Подвійне бронювання ставить двох клієнтів у магазин на один час, тож Задача 3 вимагає **рівно один активний рядок** — забезпечений constraint’ом бази, бо жоден *транспорт* цього не пообіцяє. Та сама платформа, протилежні контракти, бо повідомлення означають різне.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'One platform, five contracts. What a loss costs, what a duplicate costs, and therefore the delivery semantic.',
            uk: 'Одна платформа, пʼять контрактів. Скільки коштує втрата, скільки — дубль, і отже семантика доставки.',
          },
          head: [
            { en: 'Message', uk: 'Повідомлення' },
            { en: 'Loss costs', uk: 'Втрата коштує' },
            { en: 'Duplicate costs', uk: 'Дубль коштує' },
            { en: 'Therefore', uk: 'Отже' },
          ],
          rows: [
            [
              { en: 'Inbound (Task A)', uk: 'Вхідне (Задача A)' },
              { en: 'High — a customer was ignored', uk: 'Висока — клієнта проігнорували' },
              { en: 'Cheap — idempotent write', uk: 'Дешевий — ідемпотентний запис' },
              { en: 'at-least-once + dedupe', uk: 'at-least-once + dedupe' },
            ],
            [
              { en: 'Marketing (Task 1)', uk: 'Маркетинг (Задача 1)' },
              { en: 'Cheap — 0.1% unnoticed', uk: 'Дешева — 0.1% непомітно' },
              { en: 'High — complaints, unsubscribes', uk: 'Високий — скарги, відписки' },
              { en: 'at-most-once', uk: 'at-most-once' },
            ],
            [
              { en: 'OTP / receipt (Task 1)', uk: 'OTP / чек (Задача 1)' },
              { en: 'High — user can’t log in', uk: 'Висока — юзер не увійде' },
              { en: 'Annoying, not fatal', uk: 'Дратує, не фатально' },
              { en: 'at-least-once, ≤5 s lane', uk: 'at-least-once, смуга ≤5 с' },
            ],
            [
              { en: 'QC score (Task 2)', uk: 'QC-оцінка (Задача 2)' },
              { en: 'High — a compliance gap', uk: 'Висока — діра в compliance' },
              { en: 'Cheap — upsert by event id', uk: 'Дешевий — upsert за event id' },
              { en: 'at-least-once + idempotent', uk: 'at-least-once + idempotent' },
            ],
            [
              { en: 'Booking (Task 3)', uk: 'Бронювання (Задача 3)' },
              { en: 'High — a lost reservation', uk: 'Висока — втрачена бронь' },
              { en: 'Unacceptable — a double-book', uk: 'Неприйнятний — подвійне бронювання' },
              { en: 'Exactly one row (DB constraint)', uk: 'Рівно один рядок (constraint БД)' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'There is no exactly-once transport — only an idempotent effect', uk: 'Немає exactly-once транспорту — лише ідемпотентний ефект' },
          md: {
            en: 'When a brief says “exactly once,” it is describing the *effect it wants*, not a delivery mode you can enable. Networks retry; crashes redeliver. So you get exactly-once *effect* two honest ways: make the operation **idempotent** (a keyed upsert, a claim, a unique constraint) so a redelivery changes nothing, or wrap the state change in a **transaction with a constraint** that admits exactly one outcome (Task 3). The transport is at-least-once or at-most-once; “exactly once” is something the *effect* achieves, not the pipe. Say that in an interview and you have shown you understand delivery semantics rather than reciting them.',
            uk: 'Коли умова каже «exactly once», вона описує *бажаний ефект*, а не режим доставки, який можна ввімкнути. Мережі ретраять; падіння передоставляють. Тож exactly-once *ефект* ви отримуєте двома чесними шляхами: зробити операцію **ідемпотентною** (keyed upsert, claim, unique constraint), щоб передоставка нічого не міняла, або обгорнути зміну стану в **транзакцію з constraint**, що допускає рівно один результат (Задача 3). Транспорт — at-least-once або at-most-once; «exactly once» — це те, чого досягає *ефект*, а не труба. Скажіть це на співбесіді — і ви показали, що розумієте семантику доставки, а не переказуєте її.',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'Every task walks one skeleton: requirements → entities → schema → data flow → deep dive → failures & scale → trade-offs. Each step feeds the next, so components get earned from constraints, not chosen first.',
      uk: 'Кожна задача йде одним скелетом: вимоги → сутності → схема → потік даних → deep dive → відмови й масштаб → trade-offs. Кожен крок живить наступний, тож компоненти заробляються з обмежень, а не обираються першими.',
    },
    {
      en: 'A requirement is a constraint that eliminates options: translate each brief line into a constraint, and the constraint into a component. Most of the design is already decided by the brief.',
      uk: 'Вимога — це обмеження, що вилучає варіанти: перекладіть кожен рядок умови в обмеження, а обмеження — в компонент. Більшість дизайну вже вирішена умовою.',
    },
    {
      en: 'Pick the one deep dive the brief keeps hinting at and go all the way; stay shallow on boilerplate. Step 5 is where a senior answer is made.',
      uk: 'Оберіть один deep dive, на який весь час натякає умова, і йдіть до кінця; будьте поверхові на boilerplate. Крок 5 — де народжується сеньйорська відповідь.',
    },
    {
      en: 'The cost of a duplicate (and of a loss) inverts across the four tasks — marketing wants at-most-once, QC wants at-least-once, booking wants exactly one row. The message’s meaning picks the contract.',
      uk: 'Ціна дубля (і втрати) інвертується між чотирма задачами — маркетинг хоче at-most-once, QC хоче at-least-once, бронювання хоче рівно один рядок. Зміст повідомлення обирає контракт.',
    },
    {
      en: 'There is no exactly-once transport; there is an exactly-once effect — via an idempotent operation or a transactional constraint. The pipe is at-least/at-most-once.',
      uk: 'Немає exactly-once транспорту; є exactly-once ефект — через ідемпотентну операцію чи транзакційний constraint. Труба — at-least/at-most-once.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Touring components instead of walking constraints', uk: 'Екскурсія компонентами замість маршруту обмеженнями' },
      body: {
        en: 'Opening with “I’ll use Kafka, Redis and Postgres” is a component tour — every box is unearned. Walk the skeleton so each component is forced by a named requirement; a diagram whose boxes have no constraint behind them does not survive a sceptic.',
        uk: 'Почати з «візьму Kafka, Redis і Postgres» — це екскурсія компонентами: кожна коробка не заслужена. Ідіть скелетом, щоб кожен компонент був змушений названою вимогою; діаграма, чиї коробки без обмеження за ними, не переживає скептика.',
      },
    },
    {
      title: { en: 'Chasing a global “exactly once”', uk: 'Гнатися за глобальним «exactly once»' },
      body: {
        en: 'Trying to make one transport deliver everything exactly once wastes effort on an impossibility and hides the real question. Ask per message which error is worse, pick at-most/at-least-once accordingly, and get exactly-once *effect* from idempotency or a constraint.',
        uk: 'Спроба змусити один транспорт доставляти все рівно раз витрачає зусилля на неможливе й ховає справжнє питання. Питайте на кожне повідомлення, яка помилка гірша, обирайте at-most/at-least-once відповідно, а exactly-once *ефект* беріть з ідемпотентності чи constraint.',
      },
    },
    {
      title: { en: 'Spreading depth evenly across every step', uk: 'Розмазувати глибину рівно по всіх кроках' },
      body: {
        en: 'Giving the schema and the boilerplate the same airtime as the hard case leaves no room for the deep dive that actually demonstrates seniority. Budget your time like the brief does — most of it on the one genuinely hard problem.',
        uk: 'Дати схемі й boilerplate стільки ж ефіру, скільки складному кейсу, не лишає місця для deep dive, що справді демонструє рівень. Бюджетуйте час, як це робить умова — більшість на одну по-справжньому складну проблему.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'How do you structure a system-design answer so it doesn’t become a list of technologies?',
        uk: 'Як структурувати відповідь у system design, щоб вона не стала списком технологій?',
      },
      a: {
        en: 'I walk a fixed skeleton — requirements, entities, schema, data flow, a deep dive, failures and scale, trade-offs — and I make each step earn the next. I start by turning the brief into constraints (numbers and invariants), so when I name a component it is forced by a constraint I already stated, not pulled from a favourites list. I spend most of the time on the single hard case the brief keeps hinting at, and I finish by naming what I traded away. The skeleton is what stops the answer degrading into “Kafka, Redis, Postgres, done.”',
        uk: 'Я йду фіксованим скелетом — вимоги, сутності, схема, потік даних, deep dive, відмови й масштаб, trade-offs — і роблю так, щоб кожен крок заробляв наступний. Починаю з перетворення умови в обмеження (числа й інваріанти), тож коли я називаю компонент, він змушений уже озвученим обмеженням, а не витягнутий зі списку улюбленого. Більшість часу витрачаю на єдиний складний кейс, на який весь час натякає умова, і завершую тим, чим пожертвував. Скелет — це те, що не дає відповіді виродитись у «Kafka, Redis, Postgres, готово».',
      },
      level: 'beginner',
    },
    {
      q: {
        en: 'The same company sends both marketing blasts and OTPs. Why would you give them opposite delivery guarantees?',
        uk: 'Та сама компанія шле і маркетингові розсилки, і OTP. Чому ви дали б їм протилежні гарантії доставки?',
      },
      a: {
        en: 'Because the cost of the errors is opposite. For marketing, a duplicate is a second “−30% today!” that earns complaints and unsubscribes, while dropping 0.1% is invisible — so at-most-once, drop before you double. For an OTP, a loss means the customer can’t log in, while a duplicate is a mildly annoying second code — so at-least-once, retry until delivered, and keep it idempotent. Same channel, opposite contract, chosen by asking which error hurts more for that specific message. A single “exactly once” setting would be wrong for both.',
        uk: 'Бо ціна помилок протилежна. Для маркетингу дубль — це друге «−30% сьогодні!», що збирає скарги й відписки, тоді як втрата 0.1% невидима — тож at-most-once, радше загуби, ніж подвій. Для OTP втрата означає, що клієнт не увійде, а дубль — трохи дратівливий другий код — тож at-least-once, ретрай до доставки, і тримай ідемпотентність. Той самий канал, протилежний контракт, обраний питанням, яка помилка болючіша для цього конкретного повідомлення. Єдине налаштування «exactly once» було б хибним для обох.',
      },
      level: 'middle',
    },
  ],
  seeAlso: ['m1-platform-context', 'm3-broadcast-model', 'm13-transport-matrix'],
  sources: [
    { title: 'Apache Kafka — message delivery semantics (at-least-once / at-most-once / exactly-once)', url: 'https://kafka.apache.org/documentation/#semantics' },
    { title: 'Confluent — exactly-once semantics: how Kafka does it (effect, not magic delivery)', url: 'https://www.confluent.io/blog/exactly-once-semantics-are-possible-heres-how-apache-kafka-does-it/' },
  ],
};
