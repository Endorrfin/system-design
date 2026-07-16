import { useLang } from '../../i18n/lang';

/*
 * Static diagram (M11/M12): one truth, two reads. PostgreSQL is the source of truth (messages,
 * partitioned by month); a transactional OUTBOX written in the same tx feeds an idempotent indexer
 * (at-least-once, id-keyed _bulk) into the OpenSearch projection; S3 holds attachments, exports and
 * cold snapshots. Discovery ("which dialogs, how many by channel") reads OpenSearch; opening a full
 * dialog reads PostgreSQL by id. The index is rebuildable — losing it is downtime, never data loss.
 */
export function HistoryArchitecture() {
  const { t } = useLang();
  return (
    <svg
      viewBox="0 0 760 360"
      width="100%"
      role="img"
      aria-label="Dialog history architecture: bot and operators write messages into PostgreSQL, the source of truth, partitioned by month, alongside a transactional outbox table in the same transaction. An indexer polls the outbox and bulk-indexes into OpenSearch, the rebuildable search projection, using the message id so re-delivery is idempotent. S3 (MinIO) holds attachments, exports and cold snapshots. Supervisors search OpenSearch for facets and snippets but open the full dialog from PostgreSQL by id. GDPR-delete must visit PostgreSQL, OpenSearch and S3."
      style={{ maxWidth: 760 }}
    >
      <title>Dialog history — PostgreSQL source of truth, outbox → indexer → OpenSearch projection, S3</title>

      {/* writers (Task A) */}
      <rect x="16" y="150" width="118" height="58" rx="10" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.4" />
      <text x="75" y="174" textAnchor="middle" fontFamily="var(--font-body)" fontSize="12" fill="var(--tx)">
        {t({ en: 'Messages in', uk: 'Повідомлення' })}
      </text>
      <text x="75" y="191" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">bot · operators · Task A</text>

      {/* PostgreSQL — source of truth + outbox */}
      <rect x="166" y="58" width="224" height="164" rx="10" fill="var(--surface)" stroke="var(--e-postgres)" strokeWidth="1.8" />
      <text x="278" y="82" textAnchor="middle" fontFamily="var(--font-display)" fontSize="13.5" fill="var(--e-postgres)">PostgreSQL 18</text>
      <text x="278" y="100" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">
        {t({ en: 'messages · partitioned by month', uk: 'messages · партиції по місяцях' })}
      </text>
      <rect x="186" y="112" width="184" height="26" rx="7" fill="var(--e-postgres)" opacity="0.12" />
      <text x="278" y="130" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--e-postgres)">
        {t({ en: 'the source of truth', uk: 'source of truth' })}
      </text>
      <rect x="186" y="150" width="184" height="58" rx="7" fill="var(--surface)" stroke="var(--accent)" strokeWidth="1.2" strokeDasharray="4 3" />
      <text x="278" y="170" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="10" fill="var(--accent)">outbox</text>
      <text x="278" y="186" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">
        {t({ en: 'written in the SAME tx', uk: 'пишеться в ТІЙ САМІЙ tx' })}
      </text>
      <text x="278" y="200" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">
        {t({ en: 'closes the dual-write gap', uk: 'закриває розрив dual-write' })}
      </text>

      {/* writers -> PG */}
      <line x1="134" y1="176" x2="164" y2="150" stroke="var(--tx3)" strokeWidth="1.5" markerEnd="url(#ha-arrow)" />
      <text x="120" y="140" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx2)">write</text>

      {/* Indexer */}
      <rect x="430" y="120" width="126" height="66" rx="10" fill="var(--surface)" stroke="var(--c-dist)" strokeWidth="1.5" />
      <text x="493" y="142" textAnchor="middle" fontFamily="var(--font-body)" fontSize="11.5" fill="var(--tx)">
        {t({ en: 'Indexer (relay)', uk: 'Indexer (relay)' })}
      </text>
      <text x="493" y="158" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx2)">poll → _bulk</text>
      <text x="493" y="171" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">idempotent _id · at-least-once</text>

      {/* PG outbox -> indexer */}
      <line x1="370" y1="179" x2="428" y2="153" stroke="var(--accent)" strokeWidth="1.6" markerEnd="url(#ha-arrow-acc)" />
      <text x="372" y="150" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx2)">≤30 s lag</text>

      {/* OpenSearch — the projection */}
      <rect x="600" y="44" width="150" height="126" rx="10" fill="var(--surface)" stroke="var(--e-opensearch)" strokeWidth="1.8" />
      <text x="675" y="67" textAnchor="middle" fontFamily="var(--font-display)" fontSize="13" fill="var(--e-opensearch)">OpenSearch 3</text>
      <text x="675" y="85" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">
        {t({ en: 'search projection', uk: 'пошукова проєкція' })}
      </text>
      <text x="675" y="99" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">BM25 · analyzers · facets</text>
      <rect x="616" y="112" width="118" height="46" rx="7" fill="var(--e-opensearch)" opacity="0.12" />
      <text x="675" y="130" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--e-opensearch)">
        {t({ en: 'rebuildable', uk: 'відбудовувана' })}
      </text>
      <text x="675" y="146" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">
        {t({ en: 'not the truth', uk: 'не істина' })}
      </text>

      {/* indexer -> OpenSearch */}
      <line x1="556" y1="140" x2="598" y2="120" stroke="var(--e-opensearch)" strokeWidth="1.6" markerEnd="url(#ha-arrow-os)" />

      {/* S3 */}
      <rect x="600" y="212" width="150" height="92" rx="10" fill="var(--surface)" stroke="var(--e-s3)" strokeWidth="1.6" />
      <text x="675" y="234" textAnchor="middle" fontFamily="var(--font-display)" fontSize="12.5" fill="var(--e-s3)">S3 (MinIO)</text>
      <text x="675" y="252" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">
        {t({ en: 'attachments · exports', uk: 'вкладення · експорти' })}
      </text>
      <text x="675" y="267" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">
        {t({ en: 'cold snapshots (ISM)', uk: 'cold-snapshot’и (ISM)' })}
      </text>
      <text x="675" y="285" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx3)">
        {t({ en: 'hot / warm / cold by age', uk: 'hot / warm / cold за віком' })}
      </text>

      {/* OpenSearch -> S3 (snapshots) */}
      <line x1="675" y1="170" x2="675" y2="210" stroke="var(--e-s3)" strokeWidth="1.3" strokeDasharray="3 3" markerEnd="url(#ha-arrow-s3)" />

      {/* reader */}
      <rect x="300" y="284" width="190" height="60" rx="10" fill="var(--surface)" stroke="var(--c-commit)" strokeWidth="1.4" />
      <text x="395" y="306" textAnchor="middle" fontFamily="var(--font-body)" fontSize="11.5" fill="var(--tx)">
        {t({ en: 'Supervisor & compliance', uk: 'Супервізор і compliance' })}
      </text>
      <text x="395" y="322" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx2)">
        {t({ en: 'search · export · GDPR-delete', uk: 'пошук · export · GDPR-delete' })}
      </text>

      {/* reader -> OpenSearch (search) */}
      <line x1="490" y1="300" x2="640" y2="172" stroke="var(--e-opensearch)" strokeWidth="1.4" markerEnd="url(#ha-arrow-os)" />
      <text x="556" y="250" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx2)">
        {t({ en: 'search + facets (≤2 s)', uk: 'пошук + facets (≤2 с)' })}
      </text>

      {/* reader -> PG (open dialog by id) */}
      <line x1="340" y1="284" x2="300" y2="212" stroke="var(--e-postgres)" strokeWidth="1.4" markerEnd="url(#ha-arrow-pg)" />
      <text x="196" y="258" fontFamily="var(--font-mono)" fontSize="8" fill="var(--tx2)">
        {t({ en: 'open dialog · by id', uk: 'відкрити діалог · за id' })}
      </text>

      <defs>
        <marker id="ha-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tx3)" />
        </marker>
        <marker id="ha-arrow-acc" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--accent)" />
        </marker>
        <marker id="ha-arrow-os" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--e-opensearch)" />
        </marker>
        <marker id="ha-arrow-pg" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--e-postgres)" />
        </marker>
        <marker id="ha-arrow-s3" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--e-s3)" />
        </marker>
      </defs>
    </svg>
  );
}
