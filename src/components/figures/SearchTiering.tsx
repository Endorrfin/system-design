import { useLang } from '../../i18n/lang';

/*
 * Static diagram (M12): tiering by age. Monthly indices roll over and OpenSearch ISM transitions each
 * one HOT → WARM → COLD → delete by min_index_age. HOT is fast SSD with full replicas and takes most
 * queries; WARM is cheaper with fewer replicas; COLD is a snapshot in S3, restored only on the rare
 * deep query; past retention it is deleted. One read alias spans HOT+WARM. Cost falls and latency rises
 * left → right — the policy is "fresh 3 months searched ~20× more" written as configuration.
 */
export function SearchTiering() {
  const { t } = useLang();
  const box = (
    x: number,
    color: string,
    soft: string,
    tier: string,
    age: string,
    l1: string,
    l2: string,
    dashed = false,
  ) => (
    <g>
      <rect
        x={x}
        y={78}
        width={150}
        height={104}
        rx={10}
        fill={soft}
        stroke={color}
        strokeWidth={dashed ? 1.2 : 1.7}
        strokeDasharray={dashed ? '4 3' : undefined}
      />
      <text x={x + 75} y={104} textAnchor="middle" fontFamily="var(--font-display)" fontSize="15" fill={color}>
        {tier}
      </text>
      <text x={x + 75} y={124} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">
        {age}
      </text>
      <text x={x + 75} y={146} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx3)">
        {l1}
      </text>
      <text x={x + 75} y={160} textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx3)">
        {l2}
      </text>
    </g>
  );
  return (
    <svg
      viewBox="0 0 760 300"
      width="100%"
      role="img"
      aria-label="Search tiering by index age: HOT (0 to 3 months, SSD, full replicas, most queries) transitions to WARM (3 to 12 months, cheaper nodes, fewer replicas) to COLD (1 to 2 years, snapshot in S3, restored on deep queries) to delete past retention, driven by OpenSearch ISM min_index_age. One read alias spans HOT and WARM. Cost falls and latency rises from left to right."
      style={{ maxWidth: 760 }}
    >
      <title>Search tiering — HOT · WARM · COLD · delete, by index age (OpenSearch ISM)</title>

      {box(
        24,
        'var(--c-commit)',
        'var(--c-commit-soft)',
        'HOT',
        t({ en: '0–3 months', uk: '0–3 місяці' }),
        t({ en: 'SSD · full replicas', uk: 'SSD · повні репліки' }),
        t({ en: 'most queries land here', uk: 'більшість запитів тут' }),
      )}
      {box(
        210,
        'var(--tone-warn)',
        'var(--surface)',
        'WARM',
        t({ en: '3–12 months', uk: '3–12 місяців' }),
        t({ en: 'cheaper nodes', uk: 'дешевші вузли' }),
        t({ en: 'fewer replicas · merged', uk: 'менше реплік · merged' }),
      )}
      {box(
        396,
        'var(--e-s3)',
        'var(--surface)',
        'COLD',
        t({ en: '1–2 years', uk: '1–2 роки' }),
        t({ en: 'snapshot in S3', uk: 'snapshot у S3' }),
        t({ en: 'restored on deep query', uk: 'відновлення на глиб. запит' }),
      )}
      {box(
        582,
        'var(--tx3)',
        'var(--surface)',
        'DELETE',
        t({ en: 'past retention', uk: 'поза retention' }),
        t({ en: 'gone — free & final', uk: 'зникло — дешево й назавжди' }),
        '',
        true,
      )}

      {/* ISM transition arrows */}
      <line x1="174" y1="130" x2="208" y2="130" stroke="var(--tx3)" strokeWidth="1.4" markerEnd="url(#st-arrow)" />
      <line x1="360" y1="130" x2="394" y2="130" stroke="var(--tx3)" strokeWidth="1.4" markerEnd="url(#st-arrow)" />
      <line x1="546" y1="130" x2="580" y2="130" stroke="var(--tx3)" strokeWidth="1.4" markerEnd="url(#st-arrow)" />
      <text x="472" y="66" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">
        {t({ en: 'ISM transitions · min_index_age', uk: 'ISM-переходи · min_index_age' })}
      </text>

      {/* read alias spans HOT + WARM */}
      <path d="M24,62 L24,52 L360,52 L360,62" fill="none" stroke="var(--e-opensearch)" strokeWidth="1.3" />
      <text x="192" y="44" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--e-opensearch)">
        {t({ en: 'read alias — searchable', uk: 'read alias — пошуковий' })}
      </text>

      {/* monthly indices note */}
      <text x="99" y="200" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">messages-2026-07 · -08 …</text>

      {/* age + cost/latency axis */}
      <line x1="24" y1="238" x2="732" y2="238" stroke="var(--line2)" strokeWidth="1.2" markerEnd="url(#st-arrow2)" />
      <text x="30" y="256" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">
        {t({ en: 'newer', uk: 'новіші' })}
      </text>
      <text x="378" y="256" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx3)">
        {t({ en: 'index age →   (cost ↓ · latency ↑)', uk: 'вік index’а →   (ціна ↓ · latency ↑)' })}
      </text>
      <text x="700" y="256" textAnchor="end" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">
        {t({ en: 'older', uk: 'старіші' })}
      </text>

      <defs>
        <marker id="st-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tx3)" />
        </marker>
        <marker id="st-arrow2" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--line2)" />
        </marker>
      </defs>
    </svg>
  );
}
