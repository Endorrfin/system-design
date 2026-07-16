import { useLang } from '../../i18n/lang';

/*
 * Static diagram (M4): the dispatch path of Smart Broadcasting.
 * Left→right: PG (snapshot, source of truth) → pacer → per-channel queues with token buckets
 * (marketing) + the transactional fast lane → providers. Webhooks flow back into statuses +
 * counters → SSE dashboard. Technical labels stay English; the lane annotations are bilingual.
 */
export function BroadcastArchitecture() {
  const { t } = useLang();
  return (
    <svg
      viewBox="0 0 720 400"
      width="100%"
      role="img"      aria-label="Dispatch architecture: PostgreSQL snapshot feeds a pacer, which fills per-channel rate-limited marketing queues; a separate transactional lane shares the same channel budgets; providers return webhooks into statuses and counters."
      style={{ maxWidth: 720 }}
    >
      <title>Smart Broadcasting — dispatch architecture</title>

      {/* PG — source of truth */}
      <rect x="16" y="60" width="150" height="150" rx="10" fill="var(--c-storage-soft)" stroke="var(--c-storage)" strokeWidth="1.5" />
      <text x="91" y="84" textAnchor="middle" fontFamily="var(--font-display)" fontSize="14" fill="var(--tx)">PostgreSQL</text>
      <text x="91" y="102" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--tx2)">source of truth</text>
      {['campaigns + cursor', 'recipients snapshot', 'attempts (90d parts)', 'counters (forever)'].map((l, i) => (
        <text key={l} x="91" y={124 + i * 18} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--tx2)">{l}</text>
      ))}

      {/* Pacer */}
      <rect x="206" y="106" width="104" height="58" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.6" />
      <text x="258" y="130" textAnchor="middle" fontFamily="var(--font-display)" fontSize="13" fill="var(--accent-bright)">Pacer</text>
      <text x="258" y="147" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">batch ≤ 30s · checkpoint</text>
      <line x1="166" y1="135" x2="204" y2="135" stroke="var(--tx3)" strokeWidth="1.4" markerEnd="url(#ba-arrow)" />
      <text x="185" y="127" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx3)">cursor</text>

      {/* Marketing queues */}
      {(
        [
          ['mkt:telegram · 30/s', 'var(--c-query)'],
          ['mkt:viber · batch API', 'var(--c-dist)'],
          ['mkt:sms · 100/s shared', 'var(--c-commit)'],
        ] as const
      ).map(([label, color], i) => {
        const y = 78 + i * 44;
        return (
          <g key={label}>
            <line x1="310" y1="135" x2="348" y2={y + 15} stroke="var(--tx3)" strokeWidth="1.2" markerEnd="url(#ba-arrow)" />
            <rect x="350" y={y} width="168" height="30" rx="7" fill="var(--surface)" stroke={color} strokeWidth="1.4" />
            <text x="434" y={y + 19} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--tx)">{label}</text>
          </g>
        );
      })}
      <text x="434" y="66" textAnchor="middle" fontFamily="var(--font-body)" fontSize="10" fill="var(--tx2)">
        {t({ en: 'marketing lane — pausable, at-most-once', uk: 'смуга маркетингу — пауза, at-most-once' })}
      </text>

      {/* Transactional lane */}
      <rect x="350" y="228" width="168" height="30" rx="7" fill="var(--c-danger-soft)" stroke="var(--c-danger)" strokeWidth="1.4" />
      <text x="434" y="247" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--tx)">tx:* · OTP, receipts</text>
      <text x="434" y="276" textAnchor="middle" fontFamily="var(--font-body)" fontSize="10" fill="var(--c-danger)">
        {t({ en: 'fast lane — spends tokens first, ≤ 5 s', uk: 'швидка смуга — витрачає токени першою, ≤ 5 с' })}
      </text>
      <line x1="286" y1="243" x2="348" y2="243" stroke="var(--c-danger)" strokeWidth="1.3" markerEnd="url(#ba-arrow)" />
      <text x="284" y="247" textAnchor="end" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">API / Task A</text>

      {/* Senders / token buckets */}
      <rect x="552" y="92" width="88" height="166" rx="9" fill="var(--surface)" stroke="var(--line2)" strokeWidth="1.4" />
      <text x="596" y="114" textAnchor="middle" fontFamily="var(--font-display)" fontSize="12" fill="var(--tx)">Senders</text>
      <text x="596" y="130" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">token buckets</text>
      {['◔ 30/s', '◔ acct', '◔ 100/s'].map((l, i) => (
        <text key={l} x="596" y={154 + i * 22} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10" fill="var(--tx2)">{l}</text>
      ))}
      <text x="596" y="222" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--c-danger)">tx first</text>
      <text x="596" y="238" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">429 → wait</text>
      {[93, 137, 181, 243].map((y) => (
        <line key={y} x1="518" y1={y} x2="550" y2={y} stroke="var(--tx3)" strokeWidth="1.2" markerEnd="url(#ba-arrow)" />
      ))}

      {/* Providers */}
      <rect x="664" y="120" width="44" height="110" rx="8" fill="var(--c-query-soft)" stroke="var(--c-query)" strokeWidth="1.3" />
      <text x="686" y="180" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx)" transform="rotate(-90 686 180)">TG · Viber · SMS</text>
      <line x1="640" y1="175" x2="662" y2="175" stroke="var(--tx3)" strokeWidth="1.3" markerEnd="url(#ba-arrow)" />

      {/* Webhooks back */}
      <path d="M 686 232 L 686 330 L 200 330" fill="none" stroke="var(--c-analytics)" strokeWidth="1.4" strokeDasharray="5 4" markerEnd="url(#ba-arrow-back)" />
      <text x="440" y="322" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--c-analytics)">
        webhooks: delivered / read — idempotent upsert, monotonic status
      </text>
      <path d="M 196 330 L 91 330 L 91 214" fill="none" stroke="var(--c-analytics)" strokeWidth="1.4" strokeDasharray="5 4" markerEnd="url(#ba-arrow-back)" />

      {/* Dashboard */}
      <rect x="206" y="352" width="230" height="34" rx="8" fill="var(--surface)" stroke="var(--line2)" />
      <text x="321" y="373" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--tx2)">
        Redis counters → SSE → {t({ en: 'live progress', uk: 'живий прогрес' })}
      </text>

      <defs>
        <marker id="ba-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tx3)" />
        </marker>
        <marker id="ba-arrow-back" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--c-analytics)" />
        </marker>
      </defs>
    </svg>
  );
}
