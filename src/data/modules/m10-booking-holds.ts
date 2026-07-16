import type { Module } from '../types';

/*
 * M10 · Slot booking — holds, reminders & deliberate simplicity (Task 3, part 2 of 2).
 * Hosts the `slot-states` figure. No sim (M9 carries slot-race).
 * Facts web-verified 2026-07-16 (see `sources`): a hold is a bookings row (status='held', expires_at),
 * reusing M9's partial unique index (held is an occupying status) — NOT a row lock held open. Expiry is a
 * background sweep PLUS reclaim-on-conflict via INSERT … ON CONFLICT DO UPDATE … WHERE (a partial index
 * predicate can't reference now()). Reminders reuse Task A outbound; schedule via BullMQ delayed jobs;
 * enqueue after commit or via a transactional outbox to avoid the dual-write. Aligns with stand 04.
 */
export const m10: Module = {
  id: 'm10-booking-holds',
  num: 10,
  section: 's3-booking',
  order: 2,
  level: 'middle',
  title: { en: 'Holds, reminders & deliberate simplicity', uk: 'Hold’и, нагадування і свідома простота' },
  tagline: {
    en: 'A 5-minute hold with auto-expire, reminders through Task A’s outbound, and why this system stays monolith-simple.',
    uk: 'Hold на 5 хвилин з auto-expire, нагадування через outbound задачі A — і чому ця система лишається простою.',
  },
  readMins: 12,
  mentalModel: {
    en: 'Scale is a property of numbers, not of importance: 60k bookings/day is small — designing it big is the failure mode.',
    uk: 'Масштаб — властивість чисел, а не важливості: 60 тис. броней/день — це мало; спроєктувати «по-великому» і є відмовою.',
  },
  topics: [
    {
      id: 'hold-with-ttl',
      title: { en: 'The 5-minute hold is a row, not a lock', uk: '5-хвилинний hold — це рядок, а не лок' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'When a buyer picks a slot, they get **5 minutes to confirm details** while the slot is theirs — a *hold*. The instinct after M9 is to grab a lock and keep it for those five minutes, and that instinct is exactly wrong: a `SELECT … FOR UPDATE` held across a human step blocks the hot slot for everyone, ties up a connection, and evaporates the moment that connection drops — the hold would not even survive a deploy. Model the hold as **data, not a lock**: a `bookings` row with `status = \'held\'` and `expires_at = now() + interval \'5 minutes\'`. The beauty is that it costs nothing new to make it exclusive, because M9 already made `\'held\'` an **occupying** status — the same partial unique index that stops double-booking also stops a second buyer from holding a slot someone is holding. Confirming is a one-line state transition, `held → confirmed`, that clears `expires_at`; the index stays satisfied throughout because there is still exactly one occupying row. A hold-as-row is durable (survives restarts), visible (an admin sees who is holding what), and freeable by a background job — everything an open lock is not. The lock decided the race in M9 in microseconds; the *hold* is a deliberately slow, human-paced reservation, and those two jobs must not be done by the same mechanism.',
            uk: 'Коли покупець обирає слот, він отримує **5 хвилин на підтвердження деталей**, поки слот його — *hold*. Інстинкт після M9 — схопити лок і тримати ті пʼять хвилин, і цей інстинкт саме хибний: `SELECT … FOR UPDATE`, що тримається через людський крок, блокує гарячий слот для всіх, займає зʼєднання й випаровується, щойно те зʼєднання впаде — hold не пережив би навіть деплой. Моделюйте hold як **дані, не лок**: рядок `bookings` зі `status = \'held\'` і `expires_at = now() + interval \'5 minutes\'`. Краса в тому, що зробити його ексклюзивним не коштує нічого нового, бо M9 уже зробив `\'held\'` **займаючим** статусом — той самий частковий unique index, що спиняє подвійне бронювання, спиняє й другого покупця тримати слот, який хтось тримає. Підтвердження — це однорядковий перехід стану, `held → confirmed`, що очищає `expires_at`; index лишається задоволеним весь час, бо займаючий рядок і далі рівно один. Hold-як-рядок durable (переживає рестарти), видимий (адмін бачить, хто що тримає) і звільнюваний фоновим job’ом — усе, чим відкритий лок не є. Лок вирішив гонку в M9 за мікросекунди; *hold* — це свідомо повільна, у людському темпі резервація, і ці дві роботи не має робити той самий механізм.',
          },
        },
        {
          kind: 'figure',
          fig: 'slot-states',
          caption: {
            en: 'The slot lifecycle: free → held (5-min TTL) → booked, with two auto-return edges — a held slot expires back to free with no human, and a booked slot returns to free on cancel, reschedule or no-show.',
            uk: 'Життєвий цикл слота: вільний → held (TTL 5 хв) → заброньований, з двома авто-поверненнями — held сам вертається у вільний без людини, а заброньований вертається у вільний на скасуванні, переносі чи no-show.',
          },
        },
        {
          kind: 'code',
          lang: 'sql',
          code: `-- Take a hold: the SAME insert as booking, just status='held' with a TTL. Reuses M9's unique index.
INSERT INTO bookings (slot_id, buyer_id, status, expires_at)
VALUES ($1, $2, 'held', now() + interval '5 minutes')
ON CONFLICT (slot_id) WHERE status IN ('held','confirmed')
DO NOTHING
RETURNING id;          -- row = you hold it; no row = someone else does

-- Confirm within 5 minutes: held → confirmed, drop the TTL. Still exactly one occupying row.
UPDATE bookings SET status = 'confirmed', expires_at = NULL
WHERE id = $1 AND status = 'held' AND expires_at > now();`,
          note: {
            en: 'Hold and booking are the same mechanism at different stages, so there is only one code path and one invariant to reason about — not a separate "reservation service" bolted beside the booking one.',
            uk: 'Hold і бронь — це той самий механізм на різних стадіях, тож є лише один шлях коду й один інваріант для міркування — а не окремий «сервіс резервацій», прикручений збоку від бронювання.',
          },
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'Reuse the invariant, don’t invent a second one', uk: 'Перевикористайте інваріант, не вигадуйте другий' },
          md: {
            en: 'Because `\'held\'` and `\'confirmed\'` are both occupying states under one partial index, hold-exclusivity, booking-exclusivity, and the free-slot list are all the *same* rule seen from three angles. A design that adds a separate `holds` table, or a Redis `SETNX slot:123` as the hold, immediately owns two sources of truth that can disagree — a Redis hold with no Postgres booking, or vice versa. One table, one constraint, one truth: the hold is just a booking that has not grown up yet.',
            uk: 'Оскільки `\'held\'` і `\'confirmed\'` — обидва займаючі стани під одним частковим index’ом, ексклюзивність hold’а, ексклюзивність броні й список вільних слотів — це все *те саме* правило під трьома кутами. Дизайн, що додає окрему таблицю `holds` чи Redis `SETNX slot:123` як hold, одразу володіє двома джерелами істини, які можуть розійтися — hold у Redis без броні в Postgres, або навпаки. Одна таблиця, один constraint, одна істина: hold — це просто бронь, яка ще не подорослішала.',
          },
        },
      ],
    },
    {
      id: 'no-shows-and-freeing',
      title: { en: 'Auto-expiry, cancellations & no-shows', uk: 'Авто-expiry, скасування і no-show' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'A hold that occupies a slot must **free itself** when its five minutes pass — and here is the subtle part: the partial unique index cannot do it, because an index predicate must be immutable and `now()` is not, so `WHERE status IN (\'held\',\'confirmed\')` keeps counting an expired hold as occupying until *something* changes its row. Two mechanisms cover the gap, and you want **both**. First, a **sweeper**: a tiny periodic job (every few seconds) that runs `UPDATE bookings SET status=\'expired\' WHERE status=\'held\' AND expires_at < now()`, so holds free within seconds and the listings stay clean. Second — so freeing never *depends* on how fast the sweep runs — the booking path **reclaims an expired hold on conflict**: `INSERT … ON CONFLICT DO UPDATE … WHERE the conflicting row is an expired hold`. If the conflicting row is a live hold or a confirmed booking, the conditional update matches nothing and the buyer gets a clean "taken"; if it is a stale hold, it is atomically handed to the new buyer. Cancellation and reschedule are the same shape: flip `status` to `\'cancelled\'` (a reschedule is cancel-old-then-hold-new in one transaction), and the partial index instantly frees the slot. A **no-show** is bookkeeping for the 1-year attendance history — a past `\'confirmed\'` booking with no check-in becomes `\'no_show\'` on an hourly sweep — which matters for analytics, not for real-time contention, since the slot\'s time has already passed. Every transition is a cheap single-row `UPDATE`; there is no workflow engine here, just a status column and two janitors.',
            uk: 'Hold, що займає слот, має **звільнити себе**, коли його пʼять хвилин минають — і ось тонкість: частковий unique index цього не зробить, бо предикат index’а має бути immutable, а `now()` — ні, тож `WHERE status IN (\'held\',\'confirmed\')` рахує протермінований hold як займаючий, доки *щось* не змінить його рядок. Проміжок закривають два механізми, і потрібні **обидва**. Перший — **sweeper**: крихітний періодичний job (щокілька секунд), що виконує `UPDATE bookings SET status=\'expired\' WHERE status=\'held\' AND expires_at < now()`, тож hold’и звільняються за секунди, а списки лишаються чистими. Другий — щоб звільнення ніколи не *залежало* від швидкості sweep’а — шлях бронювання **реклеймить протермінований hold на конфлікті**: `INSERT … ON CONFLICT DO UPDATE … WHERE конфліктний рядок — це протермінований hold`. Якщо конфліктний рядок — живий hold чи підтверджена бронь, умовний update не збігається ні з чим, і покупець отримує чесне «зайнято»; якщо це застарілий hold — він атомарно передається новому покупцеві. Скасування й перенос тієї ж форми: перемкніть `status` на `\'cancelled\'` (перенос — це скасувати-старе-потім-hold-нове в одній транзакції), і частковий index миттєво звільняє слот. **No-show** — це бухгалтерія для річної історії відвідуваності: минула `\'confirmed\'` бронь без check-in стає `\'no_show\'` на щогодинному sweep’і — що важить для аналітики, не для real-time конкуренції, бо час слота вже минув. Кожен перехід — дешевий однорядковий `UPDATE`; тут немає workflow-двигуна, лише стовпець статусу й двоє прибиральників.',
          },
        },
        {
          kind: 'code',
          lang: 'sql',
          code: `-- Freeing #1: the sweeper (every few seconds) — holds free promptly, listings stay clean.
UPDATE bookings SET status = 'expired'
WHERE status = 'held' AND expires_at < now();

-- Freeing #2: reclaim-on-conflict — so a booking never waits for the sweeper.
INSERT INTO bookings (slot_id, buyer_id, status, expires_at)
VALUES ($1, $2, 'held', now() + interval '5 minutes')
ON CONFLICT (slot_id) WHERE status IN ('held','confirmed')
DO UPDATE SET buyer_id = EXCLUDED.buyer_id, status = 'held', expires_at = EXCLUDED.expires_at
WHERE bookings.status = 'held' AND bookings.expires_at < now()   -- only steal an EXPIRED hold
RETURNING id;   -- row = held (fresh or reclaimed); no row = a live hold/booking owns it → "taken"`,
          note: {
            en: 'The `WHERE` on `DO UPDATE` is the safety: it overwrites only a hold that is already expired. A live hold or a confirmed booking fails the predicate, updates nothing, returns no row — the constraint still protects the slot.',
            uk: '`WHERE` на `DO UPDATE` — це запобіжник: він перезаписує лише вже протермінований hold. Живий hold чи підтверджена бронь не проходять предикат, нічого не оновлюють, не повертають рядок — constraint і далі захищає слот.',
          },
        },
        {
          kind: 'callout',
          tone: 'warn',
          title: { en: 'A TTL is only real if something enforces it', uk: 'TTL реальний, лише якщо щось його застосовує' },
          md: {
            en: 'Writing `expires_at` and assuming the slot is "free after 5 minutes" is a trap: nothing reads that column on its own. Without the sweeper *and* the reclaim, a buyer who abandons the confirm step silently parks the hot slot forever, because the partial index still sees an occupying row. Expiry is not a fact you store; it is an action something must take. Test it by abandoning a hold and confirming the slot rebooks — both via the sweep and, with the sweep paused, via reclaim-on-conflict.',
            uk: 'Записати `expires_at` і вважати, що слот «вільний за 5 хвилин» — пастка: ніщо не читає той стовпець само собою. Без sweeper’а *і* reclaim покупець, що покинув крок підтвердження, тихо паркує гарячий слот назавжди, бо частковий index і далі бачить займаючий рядок. Expiry — не факт, який ви зберігаєте; це дія, яку щось має вчинити. Перевірте це, покинувши hold і підтвердивши, що слот перебронюється — і через sweep, і, зі спиненим sweep’ом, через reclaim-on-conflict.',
          },
        },
      ],
    },
    {
      id: 'reminders-via-task-a',
      title: { en: 'Reminders: reuse Task A, don’t rebuild it', uk: 'Нагадування: перевикористай задачу A, не переписуй' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Two hours before the visit, the buyer gets a reminder in their channel. This is not a new subsystem — it is **one transactional message through the outbound you already built in Task A/1**: the same TG/Viber/SMS pipeline, the same OTP-class priority lane (a reminder is transactional, not marketing, so it rides the fast lane, not the 500k broadcast). The only real question is *scheduling* "2 hours before". The clean answer reuses Task 1\'s BullMQ: at booking time, enqueue a **delayed job** with `delay = starts_at − 2h − now`. Two reliability details make it production-grade. First, do not schedule inside the database transaction — that is a **dual-write** to Postgres and Redis that can half-fail; enqueue **after commit** (a reminder lost to a crash in that tiny window is tolerable — a missed reminder is nothing like an overbooking), or, if you want it airtight, write a reminder row in the same transaction and let an **outbox** relay enqueue it (the exact pattern Task 4/M12 uses for search sync). Second, make the job **idempotent and self-checking**: when it fires, it re-reads the booking and sends only if it is still `\'confirmed\'` — so a cancelled or rescheduled booking simply sends nothing, and you never have to hunt down and delete a scheduled job. The booking\'s correctness never depends on the reminder: the row is valid whether or not the message goes out.',
            uk: 'За дві години до візиту покупець отримує нагадування у свій канал. Це не нова підсистема — це **одне транзакційне повідомлення через outbound, який ви вже збудували в Задачі A/1**: той самий пайплайн TG/Viber/SMS, та сама OTP-класна пріоритетна смуга (нагадування транзакційне, не маркетингове, тож їде швидкою смугою, не 500k-розсилкою). Єдине справжнє питання — *планування* «за 2 години до». Чиста відповідь перевикористовує BullMQ Задачі 1: під час бронювання поставте в чергу **delayed job** з `delay = starts_at − 2h − now`. Дві деталі надійності роблять це продакшн-рівнем. Перше: не плануйте всередині транзакції бази — це **dual-write** у Postgres і Redis, що може напів-впасти; ставте в чергу **після коміту** (нагадування, втрачене через краш у тому крихітному вікні, прийнятне — пропущене нагадування ніщо порівняно з overbooking), або, якщо хочете залізно, запишіть рядок-нагадування в тій самій транзакції й хай **outbox**-relay поставить його в чергу (саме той патерн, що Задача 4/M12 використовує для синку пошуку). Друге: зробіть job **ідемпотентним і самоперевіряючим**: коли він спрацьовує, він перечитує бронь і надсилає, лише якщо вона досі `\'confirmed\'` — тож скасована чи перенесена бронь просто не надсилає нічого, і вам ніколи не треба вистежувати й видаляти заплановану job’у. Коректність броні ніколи не залежить від нагадування: рядок валідний, надіслалося повідомлення чи ні.',
          },
        },
        {
          kind: 'compare',
          a: { en: 'Belongs in the booking transaction', uk: 'Належить транзакції бронювання' },
          b: { en: 'Belongs outside it (a side effect)', uk: 'Належить поза нею (side effect)' },
          rows: [
            [
              { en: 'The uniqueness decision', uk: 'Рішення про унікальність' },
              { en: 'INSERT … ON CONFLICT — atomic, must be ACID', uk: 'INSERT … ON CONFLICT — атомарно, має бути ACID' },
              { en: '—', uk: '—' },
            ],
            [
              { en: 'The reminder message', uk: 'Повідомлення-нагадування' },
              { en: '—', uk: '—' },
              { en: 'Enqueued after commit / via outbox; idempotent', uk: 'У чергу після коміту / через outbox; ідемпотентно' },
            ],
            [
              { en: 'If it fails', uk: 'Якщо впаде' },
              { en: 'The booking must fail too', uk: 'Бронь теж має впасти' },
              { en: 'The booking still stands; retry the message', uk: 'Бронь лишається; повторіть повідомлення' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'security',
          title: { en: 'Don’t couple correctness to a side effect', uk: 'Не звʼязуйте коректність із side effect’ом' },
          md: {
            en: 'The failure that bites teams here is a single transaction that both inserts the booking and calls the messaging system: now a slow or down channel API can roll back a perfectly good booking, and a committed booking can still owe a message the transaction "sent" but that never left. Keep the ACID part (the row + constraint) separate from the at-least-once part (the reminder). Commit the truth first; deliver the notification after, idempotently. This is the same discipline Task 1 applied to delivery and Task 2 to scoring.',
            uk: 'Відмова, що кусає команди тут, — одна транзакція, що і вставляє бронь, і кличе систему повідомлень: тепер повільний чи мертвий channel API може відкотити цілком добру бронь, а закомічена бронь усе ще винна повідомлення, яке транзакція «надіслала», та яке ніколи не пішло. Тримайте ACID-частину (рядок + constraint) окремо від at-least-once частини (нагадування). Комітьте істину першою; доставляйте нотифікацію після, ідемпотентно. Це та сама дисципліна, що Задача 1 застосувала до доставки, а Задача 2 — до оцінювання.',
          },
        },
      ],
    },
    {
      id: 'why-no-kafka-here',
      title: { en: 'Why there is no Kafka here', uk: 'Чому тут немає Kafka' },
      blocks: [
        {
          kind: 'prose',
          md: {
            en: 'Task 3 is where a good engineer proves discipline by **leaving things out**. The numbers are small — 30–60k bookings/day, tens of requests per second even at a ×5 holiday peak — and the requirements point unambiguously at one tool: a synchronous **≤1 s** answer plus a **hard uniqueness invariant** is the definition of a database transaction, not an event log, not a message queue, not a fleet of services. Walk the temptations and each one *removes* the thing that solves the problem. **Kafka** gives ordering, replay and fan-out — none of which a booking needs — and it fundamentally *cannot* enforce "one slot, one buyer": there is no cross-partition uniqueness, so the decision would still have to happen in Postgres, and you would have wrapped a simple synchronous constraint in an eventually-consistent saga with new failure modes. **A separate NoSQL store** buys a query shape you do not have and forfeits the constraint that is the entire solution. **Microservices** split one tiny bounded context across a network, turning a local `INSERT … ON CONFLICT` into a distributed transaction — the exact thing you were trying to avoid. The senior instinct is subtraction: the four tasks in this guide each land on a *different* tool precisely because their shapes differ (a queue for broadcasting, a log for QC, **ACID for booking**, a derived store for search), and Task 3\'s honest answer is the smallest one. "We could add Kafka" is a description of what is possible, never a reason.',
            uk: 'Задача 3 — це де добрий інженер доводить дисципліну тим, що **лишає речі поза**. Числа малі — 30–60 тис. броней/день, десятки запитів/с навіть на ×5 святковому піку — і вимоги однозначно вказують на один інструмент: синхронна відповідь **≤1 с** плюс **жорсткий інваріант унікальності** — це визначення транзакції бази, не логу подій, не черги повідомлень, не флоту сервісів. Пройдіть спокуси, і кожна *прибирає* те, що розвʼязує задачу. **Kafka** дає порядок, replay і fan-out — нічого з чого броні не треба — і фундаментально *не може* застосувати «один слот — один покупець»: немає між-партиційної унікальності, тож рішення все одно мусило б статися в Postgres, а ви обгорнули б простий синхронний constraint в eventually-consistent сагу з новими режимами відмов. **Окреме NoSQL-сховище** купує форму запиту, якої у вас нема, і втрачає constraint, що є всім рішенням. **Мікросервіси** ділять один крихітний bounded context через мережу, перетворюючи локальний `INSERT … ON CONFLICT` на розподілену транзакцію — саме те, чого ви уникали. Сеньйорський інстинкт — віднімання: чотири задачі цього гайда сідають кожна на *інший* інструмент саме тому, що їхні форми різні (черга для розсилок, лог для QC, **ACID для бронювання**, похідне сховище для пошуку), і чесна відповідь Задачі 3 — найменша. «Ми могли б додати Kafka» — це опис можливого, ніколи не причина.',
          },
        },
        {
          kind: 'table',
          caption: {
            en: 'Each task, a different tool — because the SHAPE differs, not the ambition. Task 3 is the ACID corner.',
            uk: 'Кожна задача — інший інструмент, бо різниться ФОРМА, не амбіція. Задача 3 — це кут ACID.',
          },
          head: [
            { en: 'Task', uk: 'Задача' },
            { en: 'Shape of the problem', uk: 'Форма задачі' },
            { en: 'Honest tool', uk: 'Чесний інструмент' },
          ],
          rows: [
            [
              { en: '1 · Broadcasting', uk: '1 · Розсилки' },
              { en: 'Work to finish under rate limits', uk: 'Робота під rate limits' },
              { en: 'A queue (BullMQ / RabbitMQ)', uk: 'Черга (BullMQ / RabbitMQ)' },
            ],
            [
              { en: '2 · AI QC', uk: '2 · AI QC' },
              { en: 'One event stream, many independent readers + replay', uk: 'Один потік подій, багато незалежних читачів + replay' },
              { en: 'A log (Kafka)', uk: 'Лог (Kafka)' },
            ],
            [
              { en: '3 · Booking', uk: '3 · Бронювання' },
              { en: 'A synchronous row that must not conflict', uk: 'Синхронний рядок без конфліктів' },
              { en: 'A database transaction (PG + Redis)', uk: 'Транзакція бази (PG + Redis)' },
            ],
            [
              { en: '4 · History & search', uk: '4 · Історія й пошук' },
              { en: 'Heavy queries over a huge derived corpus', uk: 'Важкі запити над великим похідним корпусом' },
              { en: 'A search projection (PG + OpenSearch + S3)', uk: 'Пошукова проєкція (PG + OpenSearch + S3)' },
            ],
          ],
        },
        {
          kind: 'callout',
          tone: 'senior',
          title: { en: 'The hardest design decision is what to leave out', uk: 'Найважче проєктне рішення — що лишити поза' },
          md: {
            en: 'Adding technology is easy to justify and hard to reverse; every component is a standing cost in operations, failure surface and cognitive load. The strongest answer to "should we use Kafka / NoSQL / microservices for bookings?" is a crisp *no* with the reason: the problem is small and its core is a single-row invariant that a Postgres constraint enforces perfectly. Being able to defend simplicity — to resist resume-driven design — is as much a senior signal as being able to design something big. Task 3 exists in this guide partly to practise saying no.',
            uk: 'Додати технологію легко виправдати й важко відкотити; кожен компонент — постійна ціна в експлуатації, поверхні відмов і когнітивному навантаженні. Найсильніша відповідь на «чи використати Kafka / NoSQL / мікросервіси для броней?» — чітке *ні* з причиною: задача мала, а її ядро — однорядковий інваріант, який constraint Postgres застосовує ідеально. Уміти захищати простоту — опиратися resume-driven design — такий самий сеньйорський сигнал, як уміти спроєктувати щось велике. Задача 3 існує в цьому гайді почасти щоб потренувати казати «ні».',
          },
        },
      ],
    },
  ],
  keyPoints: [
    {
      en: 'The 5-minute hold is a bookings row (status=held, expires_at), not a lock — durable, admin-visible, restart-proof — and it reuses M9’s partial unique index for free, since held is an occupying status. Confirm is held → confirmed.',
      uk: '5-хвилинний hold — це рядок bookings (status=held, expires_at), не лок — durable, видимий адміну, стійкий до рестартів — і задарма перевикористовує частковий unique index M9, бо held — займаючий статус. Підтвердження — held → confirmed.',
    },
    {
      en: 'Expiry needs a background sweeper (holds free within seconds) AND reclaim-on-conflict (INSERT … ON CONFLICT DO UPDATE … WHERE the hold is expired), because a partial index predicate can’t reference now(). A TTL is only real if something enforces it.',
      uk: 'Expiry потребує фонового sweeper’а (hold’и звільняються за секунди) І reclaim-on-conflict (INSERT … ON CONFLICT DO UPDATE … WHERE hold протермінований), бо предикат часткового index’а не може посилатися на now(). TTL реальний, лише якщо щось його застосовує.',
    },
    {
      en: 'Reminders (2 h before) reuse Task A’s outbound as one transactional-class message; schedule via a BullMQ delayed job. Enqueue after commit or via an outbox to dodge the PG↔Redis dual-write; make the job idempotent and re-check status before sending.',
      uk: 'Нагадування (за 2 год) перевикористовують outbound задачі A як одне повідомлення транзакційного класу; плануються через delayed job BullMQ. У чергу після коміту або через outbox, щоб уникнути dual-write PG↔Redis; job ідемпотентний і перевіряє статус перед надсиланням.',
    },
    {
      en: 'Keep side effects out of the booking transaction: a booking is valid even if its reminder fails. Cancel/reschedule/no-show are cheap single-row status UPDATEs that the partial index turns into instant freeing — no workflow engine.',
      uk: 'Тримайте side effect’и поза транзакцією бронювання: бронь валідна, навіть якщо нагадування впало. Скасування/перенос/no-show — дешеві однорядкові UPDATE статусу, які частковий index перетворює на миттєве звільнення — без workflow-двигуна.',
    },
    {
      en: 'Deliberate simplicity: 30–60k bookings/day is small, and a synchronous PG transaction + constraint is the honest tool. Kafka can’t enforce one-slot-one-buyer, NoSQL forfeits the constraint, microservices distribute a local invariant — subtraction is the senior move.',
      uk: 'Свідома простота: 30–60 тис. броней/день — це мало, і синхронна транзакція PG + constraint — чесний інструмент. Kafka не застосує один-слот-один-покупець, NoSQL втрачає constraint, мікросервіси розподіляють локальний інваріант — віднімання є сеньйорським ходом.',
    },
  ],
  pitfalls: [
    {
      title: { en: 'Implementing the hold as an open row lock', uk: 'Реалізувати hold як відкритий row lock' },
      body: {
        en: 'A SELECT … FOR UPDATE kept open for the 5-minute confirm blocks the hot slot for everyone, pins a connection, and vanishes if that connection drops — the hold would not survive a deploy. Model the hold as a row with expires_at and let the partial unique index give exclusivity; keep locks to single fast writes only.',
        uk: 'SELECT … FOR UPDATE, тримане відкритим на 5-хвилинне підтвердження, блокує гарячий слот для всіх, приколює зʼєднання й зникає, якщо те зʼєднання впаде — hold не пережив би деплой. Моделюйте hold як рядок з expires_at і хай частковий unique index дає ексклюзивність; локи — лише для одиничних швидких записів.',
      },
    },
    {
      title: { en: 'Storing expires_at but never enforcing it', uk: 'Зберігати expires_at, але ніколи не застосовувати' },
      body: {
        en: 'Nothing reads expires_at on its own, so a written TTL with no sweeper and no reclaim-on-conflict leaves an abandoned hold occupying the hot slot forever (the partial index still counts it). Run the sweep for prompt freeing and reclaim expired holds on the booking path so freeing never waits on the sweep.',
        uk: 'Ніщо не читає expires_at само, тож записаний TTL без sweeper’а й без reclaim-on-conflict лишає покинутий hold, що займає гарячий слот назавжди (частковий index його рахує). Запускайте sweep для швидкого звільнення й реклеймте протерміновані hold’и на шляху бронювання, щоб звільнення не чекало sweep.',
      },
    },
    {
      title: { en: 'Enqueuing the reminder inside the DB transaction', uk: 'Ставити нагадування в чергу всередині транзакції' },
      body: {
        en: 'Scheduling the BullMQ job in the same transaction as the booking is a dual-write to Postgres and Redis: a rolled-back booking leaks a job, and a failed enqueue can wedge the commit. Enqueue after commit (reminders tolerate the tiny loss window) or via a transactional outbox, and make the job idempotent.',
        uk: 'Планування job’и BullMQ у тій самій транзакції, що й бронь, — це dual-write у Postgres і Redis: відкочена бронь лишає job’у-сироту, а невдале enqueue може заклинити коміт. Ставте в чергу після коміту (нагадування терплять крихітне вікно втрати) або через транзакційний outbox, і робіть job ідемпотентною.',
      },
    },
    {
      title: { en: 'Over-engineering a small problem', uk: 'Переускладнити малу задачу' },
      body: {
        en: 'Modelling bookings as a Kafka stream, a CQRS read model, or a cluster of microservices for a tens-of-req/s workload trades a perfect local uniqueness constraint for eventual consistency and distributed-transaction failure modes. Match the tool to the shape and the scale: here that is one Postgres, one Redis, one service.',
        uk: 'Моделювати броні як Kafka-потік, CQRS read-модель чи кластер мікросервісів для навантаження десятки-запитів/с — це проміняти ідеальний локальний constraint унікальності на eventual consistency і режими відмов розподілених транзакцій. Підбирайте інструмент під форму й масштаб: тут це один Postgres, один Redis, один сервіс.',
      },
    },
  ],
  interview: [
    {
      q: {
        en: 'How do you implement the "hold the slot for 5 minutes while I confirm" step?',
        uk: 'Як ви реалізуєте крок «утримай слот 5 хвилин, поки я підтверджую»?',
      },
      a: {
        en: 'As a row, not a lock. The hold is a bookings row with status=held and expires_at = now() + 5 minutes, inserted with the same INSERT … ON CONFLICT that a booking uses — because held is an occupying status under the partial unique index, holding a slot automatically excludes everyone else, with no new mechanism. Confirming is an UPDATE held → confirmed that clears expires_at. Freeing is a small sweeper that expires past-due holds every few seconds, plus reclaim-on-conflict on the booking path so a new buyer can take an expired-but-not-yet-swept hold immediately. I deliberately avoid SELECT FOR UPDATE for this, because a lock held across a human confirmation would block the hot slot and die with the connection.',
        uk: 'Як рядок, не лок. Hold — це рядок bookings зі status=held і expires_at = now() + 5 хвилин, вставлений тим самим INSERT … ON CONFLICT, що й бронь — бо held займаючий статус під частковим unique index, тримання слота автоматично виключає всіх інших, без нового механізму. Підтвердження — UPDATE held → confirmed, що очищає expires_at. Звільнення — маленький sweeper, що протерміновує прострочені hold’и щокілька секунд, плюс reclaim-on-conflict на шляху бронювання, щоб новий покупець міг узяти протермінований, але ще не прибраний hold негайно. Я свідомо уникаю SELECT FOR UPDATE для цього, бо лок, тримане через людське підтвердження, блокував би гарячий слот і вмирав би зі зʼєднанням.',
      },
      level: 'middle',
    },
    {
      q: {
        en: 'A hold expires, the sweeper hasn’t run yet, and a new buyer books that slot. Walk me through what happens.',
        uk: 'Hold протермінувався, sweeper ще не спрацював, і новий покупець бронює той слот. Проведіть мене, що стається.',
      },
      a: {
        en: 'The new booking is an INSERT … ON CONFLICT DO UPDATE whose DO UPDATE carries a WHERE that only matches an expired hold — bookings.status=held AND expires_at < now(). So on conflict with the stale hold, the update fires, the row is atomically reassigned to the new buyer with a fresh TTL, and RETURNING gives them the row: they win, without waiting for the sweeper. If instead the conflicting row were a live hold or a confirmed booking, the WHERE matches nothing, DO UPDATE changes nothing, RETURNING is empty, and the buyer gets a clean "just taken, here are neighbours". This is why freeing does not depend on sweep latency: the sweeper keeps listings and analytics tidy, but the correctness of reclaiming an expired hold lives in the booking statement itself, enforced by the same constraint at READ COMMITTED.',
        uk: 'Нова бронь — це INSERT … ON CONFLICT DO UPDATE, чий DO UPDATE несе WHERE, що збігається лише з протермінованим hold — bookings.status=held AND expires_at < now(). Тож на конфлікті зі застарілим hold update спрацьовує, рядок атомарно перепризначається новому покупцеві зі свіжим TTL, і RETURNING дає йому рядок: він виграє, не чекаючи sweeper’а. Якщо ж конфліктний рядок — живий hold чи підтверджена бронь, WHERE не збігається ні з чим, DO UPDATE нічого не змінює, RETURNING порожній, і покупець отримує чесне «щойно зайняли, ось сусідні». Ось чому звільнення не залежить від затримки sweep’а: sweeper тримає списки й аналітику в порядку, але коректність реклейму протермінованого hold’а живе в самому statement’і броні, застосована тим самим constraint на READ COMMITTED.',
      },
      level: 'senior',
    },
    {
      q: {
        en: 'A teammate proposes moving bookings onto Kafka "for scalability and a clean audit log". Make and then answer the case.',
        uk: 'Колега пропонує перенести броні на Kafka «заради масштабованості й чистого audit log». Наведіть і потім розберіть аргумент.',
      },
      a: {
        en: 'The case for is real on its face: an append-only event stream is a natural audit trail, it decouples producers from consumers, and Kafka scales to volumes far past ours — plus events (booking.created, booking.cancelled) could feed analytics and Task 2 directly. But it does not survive contact with the requirements. Booking needs a synchronous ≤1 s decision and a hard "one slot, one buyer" invariant, and Kafka cannot enforce uniqueness — there is no cross-partition constraint — so the decision would still have to happen in Postgres; Kafka would sit in front of it, converting a simple atomic constraint into an eventually-consistent saga with ordering, dedup and reconciliation to build and operate. And the scale argument is moot: this is tens of requests per second, five orders of magnitude below where a log earns its keep. The audit log I do want is cheap without Kafka — an append-only booking_events table, or logical decoding if I need a stream later. So: keep the decision in a Postgres transaction, and if analytics wants events, publish them from an outbox after commit. The scalable choice here is the small one; adding Kafka would remove the very constraint that makes the system correct.',
        uk: 'Аргумент «за» на позір реальний: append-only потік подій — природний audit trail, він розчіплює producer’ів і consumer’ів, і Kafka масштабується на обсяги далеко за нашими — плюс події (booking.created, booking.cancelled) могли б живити аналітику й Задачу 2 напряму. Але він не переживає контакту з вимогами. Бронювання потребує синхронного рішення ≤1 с і жорсткого інваріанта «один слот — один покупець», а Kafka не може застосувати унікальність — немає між-партиційного constraint — тож рішення все одно мусило б статися в Postgres; Kafka сиділа б перед ним, перетворюючи простий атомарний constraint на eventually-consistent сагу з порядком, dedup і звіркою, які треба збудувати й експлуатувати. І аргумент масштабу неактуальний: це десятки запитів/с, на пʼять порядків нижче, ніж де лог виправдовує себе. Audit log, який я справді хочу, дешевий без Kafka — append-only таблиця booking_events, або logical decoding, якщо потік знадобиться пізніше. Тож: тримайте рішення в транзакції Postgres, а якщо аналітиці потрібні події — публікуйте їх з outbox після коміту. Масштабований вибір тут — малий; додавання Kafka прибрало б той самий constraint, що робить систему коректною.',
      },
      level: 'staff',
    },
  ],
  seeAlso: ['m9-booking-concurrency', 'm4-broadcast-pipeline', 'm13-transport-matrix'],
  sources: [
    { title: 'PostgreSQL 18 — INSERT … ON CONFLICT DO UPDATE (conditional upsert to reclaim expired holds)', url: 'https://www.postgresql.org/docs/18/sql-insert.html' },
    { title: 'PostgreSQL 18 — Partial Indexes (why an index predicate can’t reference now(), so expiry must be swept)', url: 'https://www.postgresql.org/docs/18/indexes-partial.html' },
    { title: 'BullMQ — Delayed jobs (schedule the 2-hour-before reminder at booking time)', url: 'https://docs.bullmq.io/guide/jobs/delayed' },
    { title: 'microservices.io — Transactional Outbox (reliable enqueue without a PG↔Redis dual-write)', url: 'https://microservices.io/patterns/data/transactional-outbox.html' },
  ],
};
