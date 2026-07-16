import { useLang } from '../../i18n/lang';

/*
 * Static diagram (M13): the one question that decides the transport — "what IS the message?" — and its
 * three honest answers. Work to finish once → a queue (BullMQ / RabbitMQ). An event that happened →
 * a log (Kafka). A row that must not conflict → a database (PostgreSQL + Redis). Secondary needs
 * (replay, per-message control, a UNIQUE constraint) confirm the branch. Product names stay English
 * (they double as the smoke canaries "Kafka" / "BullMQ").
 */
export function TransportDecision() {
  const { t } = useLang();
  const branch = (
    x: number,
    q: string,
    verdict: string,
    chips: string[],
    extra: string,
    color: string,
  ) => (
    <g>
      {/* question box */}
      <rect x={x} y="92" width="200" height="52" rx="9" fill="var(--surface)" stroke={color} strokeWidth="1.5" />
      <text x={x + 100} y="123" textAnchor="middle" fontFamily="var(--font-body)" fontSize="11" fill="var(--tx)">{q}</text>
      {/* connector */}
      <line x1={x + 100} y1="144" x2={x + 100} y2="182" stroke={color} strokeWidth="1.5" markerEnd="url(#td-arrow)" />
      {/* verdict */}
      <rect x={x + 24} y="182" width="152" height="48" rx="9" fill="var(--surface)" stroke={color} strokeWidth="1.9" />
      <text x={x + 100} y="205" textAnchor="middle" fontFamily="var(--font-display)" fontSize="14" fill={color}>{verdict}</text>
      <text x={x + 100} y="221" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">{chips.join(' · ')}</text>
      {/* secondary confirm */}
      <text x={x + 100} y="252" textAnchor="middle" fontFamily="var(--font-body)" fontSize="9" fill="var(--tx3)">{extra}</text>
    </g>
  );
  return (
    <svg
      viewBox="0 0 800 320"
      width="100%"
      role="img"
      aria-label="Transport decision: the question 'what is the message?' branches three ways — work to finish once leads to a queue (BullMQ or RabbitMQ); an event that happened leads to a log (Kafka); a row that must not conflict leads to a database (PostgreSQL plus Redis). Two of the four tasks need no broker at all."
      style={{ maxWidth: 800 }}
    >
      <title>What is the message? — queue vs log vs database</title>

      {/* root */}
      <rect x="300" y="20" width="200" height="46" rx="10" fill="var(--c-storage-soft)" stroke="var(--c-storage)" strokeWidth="1.7" />
      <text x="400" y="48" textAnchor="middle" fontFamily="var(--font-display)" fontSize="14" fill="var(--tx)">
        {t({ en: 'What IS the message?', uk: 'Чим Є повідомлення?' })}
      </text>

      {/* root -> three branches */}
      <path d="M 400 66 L 400 78 L 140 78 L 140 90" fill="none" stroke="var(--tx3)" strokeWidth="1.4" markerEnd="url(#td-arrow)" />
      <path d="M 400 66 L 400 90" fill="none" stroke="var(--tx3)" strokeWidth="1.4" markerEnd="url(#td-arrow)" />
      <path d="M 400 66 L 400 78 L 660 78 L 660 90" fill="none" stroke="var(--tx3)" strokeWidth="1.4" markerEnd="url(#td-arrow)" />

      {branch(
        40,
        t({ en: 'Work to finish once', uk: 'Робота на один раз' }),
        t({ en: 'Queue', uk: 'Черга' }),
        ['BullMQ', 'RabbitMQ'],
        t({ en: '+ per-message delay / priority / retry', uk: '+ per-message delay / priority / retry' }),
        'var(--accent)',
      )}
      {branch(
        300,
        t({ en: 'Event that happened', uk: 'Подія, що сталася' }),
        t({ en: 'Log', uk: 'Лог' }),
        ['Kafka'],
        t({ en: '+ replay & many independent readers', uk: '+ replay і багато незалежних читачів' }),
        'var(--c-dist)',
      )}
      {branch(
        560,
        t({ en: 'Row that must not conflict', uk: 'Рядок без конфлікту' }),
        t({ en: 'Database', uk: 'База даних' }),
        ['PostgreSQL', 'Redis'],
        t({ en: '+ a UNIQUE constraint decides', uk: '+ вирішує UNIQUE constraint' }),
        'var(--c-commit)',
      )}

      <text x="400" y="300" textAnchor="middle" fontFamily="var(--font-body)" fontSize="11.5" fill="var(--tx3)">
        {t({ en: 'Two of the four tasks need no broker at all.', uk: 'Дві з чотирьох задач не потребують брокера взагалі.' })}
      </text>

      <defs>
        <marker id="td-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tx3)" />
        </marker>
      </defs>
    </svg>
  );
}
