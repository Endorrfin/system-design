import { useLang } from '../../i18n/lang';

/*
 * Static diagram (M9/M10): the deliberately SMALL booking stack. One API, one Postgres (the source of
 * truth + the UNIQUE constraint that decides the race), Redis as a read cache for the ≤300 ms slot list
 * + a TTL sweep for expired holds, and reminders reusing Task A's outbound. The point of the picture is
 * the absence: no Kafka, no NoSQL, no microservices — 30–60k bookings/day is small, and the honesty is
 * in refusing to over-build it. Compare its weight with Task 2's event-log cluster.
 */
export function BookingArchitecture() {
  const { t } = useLang();
  return (
    <svg
      viewBox="0 0 720 350"
      width="100%"
      role="img"
      aria-label="Booking architecture: the bot calls one booking API, which reads and writes PostgreSQL (the source of truth, holding the unique constraint that prevents double-booking) and uses Redis as a slot-list cache and hold-expiry sweep; reminders reuse Task A's existing outbound. No Kafka, no NoSQL, no microservices."
      style={{ maxWidth: 720 }}
    >
      <title>Booking architecture — one API, one Postgres, Redis as a cache</title>

      {/* bot (Task A) */}
      <rect x="18" y="130" width="120" height="54" rx="10" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.5" />
      <text x="78" y="152" textAnchor="middle" fontFamily="var(--font-body)" fontSize="12.5" fill="var(--tx)">
        {t({ en: 'Buyer in bot', uk: 'Покупець у боті' })}
      </text>
      <text x="78" y="169" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">Task A</text>

      {/* API */}
      <rect x="200" y="122" width="140" height="70" rx="10" fill="var(--surface)" stroke="var(--c-commit)" strokeWidth="1.6" />
      <text x="270" y="150" textAnchor="middle" fontFamily="var(--font-display)" fontSize="14" fill="var(--tx)">
        {t({ en: 'Booking API', uk: 'Booking API' })}
      </text>
      <text x="270" y="169" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">NestJS · 1 service</text>
      <text x="270" y="182" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx3)">book · list · cancel</text>

      {/* bot -> API */}
      <line x1="138" y1="157" x2="198" y2="157" stroke="var(--tx3)" strokeWidth="1.5" markerEnd="url(#ba-arrow)" />

      {/* PostgreSQL — source of truth + the constraint */}
      <rect x="430" y="40" width="250" height="96" rx="10" fill="var(--surface)" stroke="var(--e-postgres)" strokeWidth="1.8" />
      <text x="555" y="64" textAnchor="middle" fontFamily="var(--font-display)" fontSize="13.5" fill="var(--e-postgres)">PostgreSQL 18</text>
      <text x="555" y="82" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">slots · bookings · holds</text>
      <rect x="452" y="94" width="206" height="30" rx="7" fill="var(--e-postgres)" opacity="0.12" />
      <text x="555" y="113" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9.5" fill="var(--e-postgres)">
        UNIQUE(slot) WHERE active — {t({ en: 'the referee', uk: 'арбітр' })}
      </text>

      {/* Redis — cache + TTL sweep */}
      <rect x="430" y="164" width="250" height="80" rx="10" fill="var(--surface)" stroke="var(--e-redis)" strokeWidth="1.6" />
      <text x="555" y="187" textAnchor="middle" fontFamily="var(--font-display)" fontSize="13" fill="var(--e-redis)">Redis 8</text>
      <text x="555" y="205" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx2)">
        {t({ en: 'slot-list cache · ≤300 ms', uk: 'кеш списку слотів · ≤300 мс' })}
      </text>
      <text x="555" y="221" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx3)">
        {t({ en: 'read cache, not the truth', uk: 'кеш читання, не істина' })}
      </text>

      {/* API -> PG (writes: the race) */}
      <line x1="340" y1="140" x2="428" y2="98" stroke="var(--e-postgres)" strokeWidth="1.6" markerEnd="url(#ba-arrow-pg)" />
      <text x="366" y="108" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">book / hold (ACID)</text>

      {/* API -> Redis (reads) */}
      <line x1="340" y1="176" x2="428" y2="200" stroke="var(--e-redis)" strokeWidth="1.4" markerEnd="url(#ba-arrow-redis)" />
      <text x="360" y="196" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">list (cached)</text>

      {/* sweeper */}
      <rect x="200" y="250" width="140" height="46" rx="9" fill="var(--surface)" stroke="var(--tone-warn)" strokeWidth="1.3" />
      <text x="270" y="270" textAnchor="middle" fontFamily="var(--font-body)" fontSize="11" fill="var(--tx)">
        {t({ en: 'Hold sweeper', uk: 'Sweeper hold’ів' })}
      </text>
      <text x="270" y="285" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">expires_at &lt; now()</text>
      <line x1="300" y1="250" x2="470" y2="138" stroke="var(--tone-warn)" strokeWidth="1.2" strokeDasharray="3 3" markerEnd="url(#ba-arrow-warn)" />

      {/* reminders reuse Task A */}
      <rect x="430" y="272" width="250" height="42" rx="9" fill="var(--accent-soft)" stroke="var(--accent)" strokeWidth="1.2" />
      <text x="555" y="292" textAnchor="middle" fontFamily="var(--font-body)" fontSize="10.5" fill="var(--tx)">
        {t({ en: 'Reminders · 2 h before', uk: 'Нагадування · за 2 год' })}
      </text>
      <text x="555" y="306" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="8.5" fill="var(--tx2)">
        {t({ en: "reuse Task A outbound — no new channel code", uk: 'через outbound задачі A — без нового коду каналів' })}
      </text>
      <line x1="340" y1="180" x2="340" y2="293" stroke="var(--tx3)" strokeWidth="1" strokeDasharray="2 3" />
      <line x1="340" y1="293" x2="428" y2="293" stroke="var(--accent)" strokeWidth="1.2" markerEnd="url(#ba-arrow-acc)" />

      {/* the absence — the whole point */}
      <rect x="18" y="250" width="150" height="64" rx="9" fill="var(--surface)" stroke="var(--line2)" strokeDasharray="4 3" />
      <text x="93" y="270" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx3)">no Kafka</text>
      <text x="93" y="285" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx3)">no NoSQL</text>
      <text x="93" y="300" textAnchor="middle" fontFamily="var(--font-mono)" fontSize="9" fill="var(--tx3)">no microservices</text>

      <defs>
        <marker id="ba-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tx3)" />
        </marker>
        <marker id="ba-arrow-pg" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--e-postgres)" />
        </marker>
        <marker id="ba-arrow-redis" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--e-redis)" />
        </marker>
        <marker id="ba-arrow-warn" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--tone-warn)" />
        </marker>
        <marker id="ba-arrow-acc" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M0,0 L8,4 L0,8 z" fill="var(--accent)" />
        </marker>
      </defs>
    </svg>
  );
}
