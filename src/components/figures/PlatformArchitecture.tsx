import { useLang } from '../../i18n/lang';

/*
 * Static diagram (M1): Task A — the platform core every later task hangs off.
 * Channels (TG/Viber/IG/Email) → idempotent webhook ingress → PostgreSQL (the source of truth:
 * dialogs, messages) → routed to the AI agent (tool-calling into OMS/CRM) or a human operator
 * (bot↔human handoff, escalation) → outbound back into the same channel (bot first reply ≤5 s).
 * The four design tasks are satellites of this core; technical labels stay English.
 */
export function PlatformArchitecture() {
  const { t } = useLang();
  return (
    <svg
      viewBox="0 0 800 380"
      width="100%"
      role="img"
      aria-label="Platform core: messenger channels deliver webhooks into an idempotent ingress, which persists to PostgreSQL as the source of truth; dialogs are routed to an AI agent with tool calling or to a human operator with escalation, and replies flow outbound back into the same channel. The four design tasks are satellites of this core."
      style={{ maxWidth: 800 }}
    >
      <title>Task A — the platform core the four tasks build on</title>

      {/* Channels */}
      <rect x="16" y="78" width="120" height="150" rx="10" fill="var(--c-query-soft)" stroke="var(--c-query)" strokeWidth="1.5" />
      <text x="76" y="102" textAnchor="middle" fontFamily="var(--font-display)" fontSize="13" fill="var(--tx)">
        {t({ en: 'Channels', uk: 'Канали' })}
      </text>
      {['Telegram', 'Viber', 'Instagram', 'Email · SMS'].map((l, i) => (
        <text key={l} x="76" y={126 + i * 22} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--tx2)">{l}</text>
      ))}

      {/* Webhook ingress */}
      <rect x="168" y="120" width="120" height="64" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.6" />
      <text x="228" y="146" textAnchor="middle" fontFamily="var(--font-display)" fontSize="12.5" fill="var(--accent-bright)">Webhook</text>
      <text x="228" y="164" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">
        {t({ en: 'normalize · idempotent', uk: 'нормалізація · idempotent' })}
      </text>
      <line x1="136" y1="152" x2="166" y2="152" stroke="var(--tx3)" strokeWidth="1.5" markerEnd="url(#pa-arrow)" />
      <text x="151" y="144" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">in</text>

      {/* PostgreSQL — source of truth */}
      <rect x="320" y="78" width="140" height="150" rx="10" fill="var(--c-storage-soft)" stroke="var(--c-storage)" strokeWidth="1.5" />
      <text x="390" y="102" textAnchor="middle" fontFamily="var(--font-display)" fontSize="13.5" fill="var(--tx)">PostgreSQL</text>
      <text x="390" y="119" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">source of truth</text>
      {['dialogs', 'messages (2y)', 'tenants · operators'].map((l, i) => (
        <text key={l} x="390" y={144 + i * 20} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--tx2)">{l}</text>
      ))}
      <line x1="288" y1="152" x2="318" y2="152" stroke="var(--tx3)" strokeWidth="1.5" markerEnd="url(#pa-arrow)" />
      <text x="303" y="144" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">save</text>

      {/* AI agent */}
      <rect x="494" y="72" width="150" height="58" rx="9" fill="var(--c-dist-soft)" stroke="var(--c-dist)" strokeWidth="1.5" />
      <text x="569" y="94" textAnchor="middle" fontFamily="var(--font-display)" fontSize="12.5" fill="var(--tx)">
        {t({ en: 'AI agent', uk: 'AI agent' })}
      </text>
      <text x="569" y="111" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">tool calling · OMS/CRM</text>
      <text x="569" y="123" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">1–5 s · rate-limited</text>
      <line x1="460" y1="112" x2="492" y2="102" stroke="var(--tx3)" strokeWidth="1.4" markerEnd="url(#pa-arrow)" />

      {/* Operator panel */}
      <rect x="494" y="176" width="150" height="58" rx="9" fill="var(--c-commit-soft)" stroke="var(--c-commit)" strokeWidth="1.5" />
      <text x="569" y="198" textAnchor="middle" fontFamily="var(--font-display)" fontSize="12.5" fill="var(--tx)">
        {t({ en: 'Operator panel', uk: 'Панель оператора' })}
      </text>
      <text x="569" y="215" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">
        {t({ en: 'human · full history', uk: 'людина · вся історія' })}
      </text>
      <line x1="460" y1="194" x2="492" y2="204" stroke="var(--tx3)" strokeWidth="1.4" markerEnd="url(#pa-arrow)" />

      {/* Escalation AI -> operator */}
      <line x1="569" y1="130" x2="569" y2="174" stroke="var(--tone-warn)" strokeWidth="1.5" strokeDasharray="4 3" markerEnd="url(#pa-arrow-warn)" />
      <text x="577" y="156" textAnchor="start" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tone-warn)">
        {t({ en: 'escalate', uk: 'ескалація' })}
      </text>
      <text x="569" y="252" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">
        {t({ en: 'escalate: low confidence · N fails · “operator”', uk: 'ескалація: low confidence · N спроб · «оператор»' })}
      </text>

      {/* Outbound + return */}
      <rect x="676" y="112" width="64" height="86" rx="9" fill="var(--surface)" stroke="var(--line2)" strokeWidth="1.4" />
      <text x="708" y="158" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10" fill="var(--tx)" transform="rotate(-90 708 158)">
        {t({ en: 'Outbound', uk: 'Outbound' })}
      </text>
      <line x1="644" y1="101" x2="674" y2="140" stroke="var(--tx3)" strokeWidth="1.3" markerEnd="url(#pa-arrow)" />
      <line x1="644" y1="205" x2="674" y2="170" stroke="var(--tx3)" strokeWidth="1.3" markerEnd="url(#pa-arrow)" />

      {/* return arc: outbound -> channels */}
      <path d="M 708 198 L 708 300 L 76 300 L 76 230" fill="none" stroke="var(--c-analytics)" strokeWidth="1.4" strokeDasharray="5 4" markerEnd="url(#pa-arrow-back)" />
      <text x="392" y="292" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--c-analytics)">
        {t({ en: 'reply in the same channel — bot first reply ≤ 5 s', uk: 'відповідь у той самий канал — перша відповідь бота ≤ 5 с' })}
      </text>

      {/* satellites caption */}
      <text x="400" y="342" textAnchor="middle" fontFamily="var(--font-body)" fontSize="11" fill="var(--tx3)">
        {t({
          en: 'The four tasks are satellites of this core: broadcasting (II), QC event log (III), booking (IV), history & search (V).',
          uk: 'Чотири задачі — супутники цього ядра: розсилки (II), лог QC (III), бронювання (IV), історія й пошук (V).',
        })}
      </text>

      <defs>
        <marker id="pa-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tx3)" />
        </marker>
        <marker id="pa-arrow-warn" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tone-warn)" />
        </marker>
        <marker id="pa-arrow-back" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--c-analytics)" />
        </marker>
      </defs>
    </svg>
  );
}
