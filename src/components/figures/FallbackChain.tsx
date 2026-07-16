import { useLang } from '../../i18n/lang';

/*
 * Static diagram (M4): the fallback chain TG → Viber → SMS.
 * Two distinct moments: presence routing at pacing time (left column) vs permanent-error hops
 * at send time (horizontal arrows). The red loop shows why transient errors retry in place.
 */
export function FallbackChain() {
  const { t } = useLang();
  const ch = (x: number, label: string, color: string) => (
    <g key={label}>
      <rect x={x} y={120} width={130} height={44} rx={9} fill="var(--surface)" stroke={color} strokeWidth="1.6" />
      <text x={x + 65} y={147} textAnchor="middle" fontFamily="var(--font-display)" fontSize="14" fill="var(--tx)">
        {label}
      </text>
    </g>
  );
  return (
    <svg
      viewBox="0 0 700 330"
      width="100%"
      role="img"
      aria-label="Fallback chain: a recipient is routed to the first channel they own; the chain advances to the next channel only on permanent provider errors, while transient errors retry on the same channel."
      style={{ maxWidth: 700 }}
    >
      <title>Fallback chain — presence routing vs permanent-error hops</title>

      {/* Recipient */}
      <rect x="20" y="30" width="150" height="40" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.5" />
      <text x="95" y="55" textAnchor="middle" fontFamily="var(--font-body)" fontSize="12.5" fill="var(--tx)">
        {t({ en: 'recipient (snapshot)', uk: 'одержувач (snapshot)' })}
      </text>

      {/* presence routing */}
      <line x1="95" y1="70" x2="95" y2="118" stroke="var(--tx3)" strokeWidth="1.4" markerEnd="url(#fc-arrow)" />
      <text x="106" y="96" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--tx2)">
        {t({ en: 'pacing time: first channel they OWN', uk: 'на pacing: перший канал, який Є' })}
      </text>

      {ch(30, 'Telegram', 'var(--c-query)')}
      {ch(285, 'Viber', 'var(--c-dist)')}
      {ch(540, 'SMS 💰', 'var(--c-commit)')}

      {/* permanent-error hops */}
      <line x1="160" y1="142" x2="283" y2="142" stroke="var(--tx3)" strokeWidth="1.5" markerEnd="url(#fc-arrow)" />
      <line x1="415" y1="142" x2="538" y2="142" stroke="var(--tx3)" strokeWidth="1.5" markerEnd="url(#fc-arrow)" />
      <text x="221" y="132" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">permanent only</text>
      <text x="476" y="132" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">permanent only</text>

      {/* permanent list */}
      <text x="95" y="196" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tone-warn)">403 bot blocked</text>
      <text x="95" y="210" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tone-warn)">chat not found</text>
      <text x="350" y="196" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tone-warn)">not a Viber user</text>
      <text x="605" y="196" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tone-warn)">invalid number → failed</text>

      {/* transient loop */}
      <path d="M 60 164 C 30 210, 100 210, 88 168" fill="none" stroke="var(--c-danger)" strokeWidth="1.5" markerEnd="url(#fc-arrow-red)" />
      <text x="63" y="232" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--c-danger)">429 / timeout / 5xx</text>
      <text x="63" y="245" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--c-danger)">retry HERE, never hop</text>

      {/* bottom rationale */}
      <rect x="20" y="264" width="660" height="48" rx="9" fill="var(--surface)" stroke="var(--line2)" />
      <text x="350" y="284" textAnchor="middle" fontFamily="var(--font-body)" fontSize="11" fill="var(--tx2)">
        {t({
          en: 'Hopping on a timeout risks a DOUBLE message (it may have been delivered) — for marketing the costliest failure.',
          uk: 'Стрибок на timeout ризикує ПОДВІЙНИМ повідомленням (воно могло дійти) — для маркетингу найдорожча відмова.',
        })}
      </text>
      <text x="350" y="302" textAnchor="middle" fontFamily="var(--font-body)" fontSize="11" fill="var(--tx2)">
        {t({
          en: 'Bounded retries → skipped. SMS is last: it is the only channel that costs money per message.',
          uk: 'Обмежені ретраї → skipped. SMS останній: єдиний канал, де кожне повідомлення коштує грошей.',
        })}
      </text>

      <defs>
        <marker id="fc-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tx3)" />
        </marker>
        <marker id="fc-arrow-red" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--c-danger)" />
        </marker>
      </defs>
    </svg>
  );
}
