import { useLang } from '../../i18n/lang';

/*
 * Static diagram (M2): the skeleton every task walks — requirements → entities → schema → data flow →
 * deep dive → failures & scale → trade-offs. The point of the picture is the caption: each step is
 * driven by a CONSTRAINT read out of the brief, not by a favourite component. English method keywords
 * stay English (they double as the smoke canaries "deep dive" / "trade-offs").
 */
export function SkeletonMethod() {
  const { t } = useLang();
  const steps: { label: string; key: string; driver: string }[] = [
    { label: t({ en: 'Requirements', uk: 'Вимоги' }), key: 'read the brief', driver: t({ en: 'scale · SLA · loss vs dup', uk: 'масштаб · SLA · втрата vs дубль' }) },
    { label: t({ en: 'Entities', uk: 'Сутності' }), key: 'nouns', driver: t({ en: 'what must stay consistent', uk: 'що має лишатись консистентним' }) },
    { label: t({ en: 'Schema', uk: 'Схема' }), key: 'source of truth', driver: t({ en: 'keys · constraints', uk: 'ключі · constraints' }) },
    { label: t({ en: 'Data flow', uk: 'Потік даних' }), key: 'the transport', driver: t({ en: 'queue · log · DB', uk: 'черга · лог · БД' }) },
    { label: t({ en: 'Deep dive', uk: 'Deep dive' }), key: 'deep dive', driver: t({ en: 'the one hard case', uk: 'один складний кейс' }) },
    { label: t({ en: 'Failures & scale', uk: 'Відмови й масштаб' }), key: 'what breaks', driver: t({ en: 'crash · pause · retry', uk: 'падіння · пауза · retry' }) },
    { label: t({ en: 'Trade-offs', uk: 'Trade-offs' }), key: 'trade-offs', driver: t({ en: 'what you gave up', uk: 'чим пожертвували' }) },
  ];
  const n = steps.length;
  const gap = 115;
  const x0 = 12;
  const w = 96;
  return (
    <svg
      viewBox="0 0 820 250"
      width="100%"
      role="img"
      aria-label="The skeleton method: a spine of seven steps — requirements, entities, schema, data flow, deep dive, failures and scale, trade-offs — each driven by a constraint read from the brief rather than a chosen component."
      style={{ maxWidth: 820 }}
    >
      <title>The skeleton — one guided walk through constraints, in seven steps</title>

      <text x="410" y="30" textAnchor="middle" fontFamily="var(--font-display)" fontSize="14" fill="var(--tx)">
        {t({ en: 'One walk, seven steps — each driven by a constraint, not a component', uk: 'Один маршрут, сім кроків — кожен веде обмеження, а не компонент' })}
      </text>

      {steps.map((s, i) => {
        const x = x0 + i * gap;
        const cx = x + w / 2;
        const accent = i === 4 ? 'var(--accent)' : 'var(--c-query)';
        return (
          <g key={i}>
            {i < n - 1 && (
              <line x1={x + w} y1="92" x2={x + gap} y2="92" stroke="var(--tx3)" strokeWidth="1.5" markerEnd="url(#sm-arrow)" />
            )}
            <rect x={x} y="62" width={w} height="60" rx="9" fill={i === 4 ? 'var(--accent-soft)' : 'var(--surface)'} stroke={accent} strokeWidth={i === 4 ? 1.9 : 1.4} />
            <text x={cx} y="80" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">{String(i + 1).padStart(2, '0')}</text>
            <text x={cx} y="97" textAnchor="middle" fontFamily="var(--font-display)" fontSize="11.5" fill="var(--tx)">{s.label}</text>
            <text x={cx} y="113" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="7.6" fill="var(--tx2)">{s.key}</text>
            {/* driver constraint below */}
            <line x1={cx} y1="122" x2={cx} y2="150" stroke="var(--line2)" strokeWidth="1" strokeDasharray="2 3" />
            <text x={cx} y="166" textAnchor="middle" fontFamily="var(--font-body)" fontSize="8.6" fill="var(--tx3)">{s.driver}</text>
          </g>
        );
      })}

      <text x="410" y="210" textAnchor="middle" fontFamily="var(--font-body)" fontSize="11" fill="var(--tx3)">
        {t({
          en: 'Step 5 (deep dive) is where the interview is won — pick the one hard case the brief keeps hinting at.',
          uk: 'Крок 5 (deep dive) — де виграється співбесіда: оберіть один складний кейс, на який весь час натякає умова.',
        })}
      </text>

      <defs>
        <marker id="sm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tx3)" />
        </marker>
      </defs>
    </svg>
  );
}
