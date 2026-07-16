import { useLang } from '../../i18n/lang';

/*
 * Static diagram (M10): the slot lifecycle as a state machine. free → held (5-min TTL) → booked, with
 * two "return" edges that keep the system honest without a human in the loop: a held slot auto-expires
 * back to free (the TTL sweep — no zombie holds), and a booked slot returns to free on cancel/reschedule
 * or a no-show. The hold lives OUTSIDE any DB lock (M9): it is a row with expires_at, not SELECT FOR
 * UPDATE held open for five minutes.
 */
export function SlotStates() {
  const { t } = useLang();
  const state = (x: number, label: string, sub: string, color: string, filled = false) => (
    <g key={label}>
      <rect x={x} y={110} width={150} height={62} rx={12} fill={filled ? 'var(--c-commit-soft)' : 'var(--surface)'} stroke={color} strokeWidth="1.8" />
      <text x={x + 75} y={137} textAnchor="middle" fontFamily="var(--font-display)" fontSize="15" fill={color}>
        {label}
      </text>
      <text x={x + 75} y={156} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">
        {sub}
      </text>
    </g>
  );
  return (
    <svg
      viewBox="0 0 720 300"
      width="100%"
      role="img"
      aria-label="Slot lifecycle: free becomes held when a buyer picks it (a 5-minute TTL hold); held becomes booked on confirm; a held slot auto-expires back to free when the TTL passes; a booked slot returns to free on cancel, reschedule, or a no-show."
      style={{ maxWidth: 720 }}
    >
      <title>Slot lifecycle — free · held (TTL) · booked, with auto-return edges</title>

      {state(40, t({ en: 'FREE', uk: 'ВІЛЬНИЙ' }), t({ en: 'listable', uk: 'у списку' }), 'var(--c-dist)')}
      {state(285, 'HELD', t({ en: '5-min TTL', uk: 'TTL 5 хв' }), 'var(--tone-warn)')}
      {state(530, 'BOOKED', t({ en: 'confirmed', uk: 'підтверджено' }), 'var(--c-commit)', true)}

      {/* free -> held */}
      <line x1="190" y1="141" x2="283" y2="141" stroke="var(--tx3)" strokeWidth="1.6" markerEnd="url(#ss-arrow)" />
      <text x="236" y="132" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">
        {t({ en: 'buyer picks', uk: 'покупець обрав' })}
      </text>

      {/* held -> booked */}
      <line x1="435" y1="141" x2="528" y2="141" stroke="var(--tx3)" strokeWidth="1.6" markerEnd="url(#ss-arrow)" />
      <text x="482" y="132" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--c-commit)">
        {t({ en: 'confirms', uk: 'підтверджує' })}
      </text>

      {/* held -> free (TTL expiry, top arc) */}
      <path d="M 360 110 C 360 56, 115 56, 115 108" fill="none" stroke="var(--tone-warn)" strokeWidth="1.5" strokeDasharray="4 3" markerEnd="url(#ss-arrow-warn)" />
      <text x="237" y="50" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tone-warn)">
        {t({ en: 'TTL expires → auto-free (sweeper, no human)', uk: 'TTL вийшов → авто-звільнення (sweeper, без людини)' })}
      </text>

      {/* booked -> free (cancel / no-show, bottom arc) */}
      <path d="M 605 172 C 605 244, 115 244, 115 174" fill="none" stroke="var(--tx3)" strokeWidth="1.5" markerEnd="url(#ss-arrow)" />
      <text x="360" y="262" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">
        {t({ en: 'cancel · reschedule · no-show → frees the slot', uk: 'скасування · перенос · no-show → звільняє слот' })}
      </text>

      {/* note: the hold is a row, not a lock */}
      <text x="360" y="196" textAnchor="middle" fontFamily="var(--font-body)" fontSize="10.5" fill="var(--tx3)">
        {t({
          en: 'the hold is a row with expires_at — never a DB lock kept open for 5 minutes',
          uk: 'hold — це рядок з expires_at — ніколи не DB-лок, відкритий на 5 хвилин',
        })}
      </text>

      <defs>
        <marker id="ss-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tx3)" />
        </marker>
        <marker id="ss-arrow-warn" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tone-warn)" />
        </marker>
      </defs>
    </svg>
  );
}
