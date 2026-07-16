import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import { hrefModule } from '../../lib/hashRouter';
import { TransportPickerSim } from '../sims/TransportPickerSim';

/*
 * #/decide — the Transport Picker page (ships with Section VI, M13). A themed home for the
 * ★ transport-picker sim: requirements in, a ranked BullMQ / RabbitMQ / Kafka / plain PG+Redis out,
 * with the reasoning shown one axis at a time. The engine + the write-up live in M13.
 */
export function DecidePage() {
  const { t } = useLang();
  return (
    <div className="content">
      <header style={{ marginBottom: '1.2rem', borderTop: '3px solid var(--c-storage)', paddingTop: '1rem' }}>
        <h1 style={{ marginBottom: '0.4rem' }}>{t(ui.decide)}</h1>
        <p className="muted" style={{ maxWidth: 720 }}>
          {t({
            en: 'Requirements first, transport second. Describe the workload — what the message is, who reads it, whether you must replay, how much per-message control you need — and the picker ranks four honest candidates: plain PostgreSQL + Redis (no broker), BullMQ (a work queue on Redis), RabbitMQ (a message broker) and Kafka (an event log). Load one of the four tasks as a preset, or build your own; step through the axes to see why each candidate rises — or gets ruled out.',
            uk: 'Спершу вимоги, потім транспорт. Опишіть workload — чим є повідомлення, хто його читає, чи потрібен replay, скільки per-message control треба — і picker ранжує чотири чесні кандидати: чистий PostgreSQL + Redis (без брокера), BullMQ (work queue на Redis), RabbitMQ (message broker) і Kafka (лог подій). Завантажте одну з чотирьох задач як пресет або зберіть свою; проходьте осі, щоб побачити, чому кожен кандидат піднімається — або вибуває.',
          })}
        </p>
      </header>

      <TransportPickerSim />

      <p className="dim" style={{ fontSize: '0.82rem', marginTop: '1.4rem' }}>
        {t({ en: 'The full decision matrix, the four tasks compared, and “when PG+Redis is enough / when NoSQL earns its place” live in ', uk: 'Повна матриця рішень, порівняння чотирьох задач і «коли досить PG+Redis / коли NoSQL виправданий» — у ' })}
        <a href={hrefModule('m13-transport-matrix')}>
          {t({ en: 'Module 13 · Queue vs broker vs log', uk: 'Модулі 13 · Черга проти брокера проти логу' })}
        </a>
        .
      </p>
    </div>
  );
}
