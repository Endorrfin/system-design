import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import { hrefModule } from '../../lib/hashRouter';
import { TransportCompassSim } from '../sims/TransportCompassSim';

/*
 * #/decide — the Transport Compass page. // CHANGED (s7): the general, task-agnostic decision tool
 * replaced the task-coupled Transport Picker here (the Picker still teaches inside M13 —
 * TRANSPORT-COMPASS-SPEC §2b: two tools, one profile SSOT). Describe any workload in eight
 * plain-language questions and the Compass ranks eight curated transport shapes — PG+Redis, BullMQ,
 * RabbitMQ, Kafka, Redis Streams, NATS/JetStream, managed cloud queues, Temporal — with an argued
 * verdict: runner-up, the winner's honest "when NOT", what would flip the decision, and deep links to
 * where this guide proves each claim. The URL carries your answers — share it.
 */
export function DecidePage({ query }: { query?: string }) {
  const { t } = useLang();
  return (
    <div className="content">
      <header style={{ marginBottom: '1.2rem', borderTop: '3px solid var(--c-storage)', paddingTop: '1rem' }}>
        <h1 style={{ marginBottom: '0.4rem' }}>{t(ui.decide)}</h1>
        <p className="muted" style={{ maxWidth: 720 }}>
          {t({
            en: 'Requirements first, transport second — for ANY workload, not just this guide’s four tasks. Answer up to eight plain-language questions (or load an archetype) and the compass ranks eight honest shapes: PostgreSQL + Redis (no broker), BullMQ (a work queue), RabbitMQ (a broker), Kafka (an event log), Redis Streams (a log-lite), NATS / JetStream (a lightweight polyglot broker+stream), a managed cloud queue/stream (SQS / Pub/Sub), and Temporal (a durable workflow). The verdict argues itself: why the winner beats the runner-up, what it will cost you, when NOT to use it, and which single answer would flip the decision. Your answers live in the URL — share the link and the verdict travels with it.',
            uk: 'Спершу вимоги, потім транспорт — для БУДЬ-ЯКОГО workload, а не лише чотирьох задач цього гайду. Дайте відповідь на до восьми простих питань (або завантажте архетип) — і compass ранжує вісім чесних форм: PostgreSQL + Redis (без брокера), BullMQ (work queue), RabbitMQ (broker), Kafka (лог подій), Redis Streams (log-lite), NATS / JetStream (легкий polyglot broker+stream), managed-черга/потік у хмарі (SQS / Pub/Sub) і Temporal (durable workflow). Вердикт аргументує сам себе: чому переможець обходить другий вибір, скільки він коштуватиме, коли його НЕ брати і яка одна відповідь перевернула б рішення. Відповіді живуть в URL — поділіться посиланням, і вердикт поїде разом із ним.',
          })}
        </p>
      </header>

      <TransportCompassSim initialQuery={query} />

      <p className="dim" style={{ fontSize: '0.82rem', marginTop: '1.4rem' }}>
        {t({
          en: 'The generated 8-transport matrix, “when PG+Redis is enough / when NoSQL earns its place”, and the task-coupled Transport Picker (watch this guide’s four tasks resolve) live in ',
          uk: 'Згенерована матриця 8 транспортів, «коли досить PG+Redis / коли NoSQL виправданий» і task-звʼязаний Transport Picker (як резолвляться чотири задачі гайду) — у ',
        })}
        <a href={hrefModule('m13-transport-matrix')}>
          {t({ en: 'Module 13 · Queue vs broker vs log', uk: 'Модулі 13 · Черга проти брокера проти логу' })}
        </a>
        .
      </p>
    </div>
  );
}
