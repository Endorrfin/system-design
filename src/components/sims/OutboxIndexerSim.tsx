import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import {
  DEFAULT_CONFIG,
  createState,
  lag,
  replayLastBatch,
  startRebuild,
  step,
  toggleBurst,
} from '../../lib/outboxIndexer';
import type { Config, State } from '../../lib/outboxIndexer';

/*
 * ★ Outbox-indexer simulator (M12). UI over the pure engine in lib/outboxIndexer.ts. Postgres is the
 * source of truth; a transactional outbox feeds an at-least-once, idempotent (id-keyed) indexer into
 * an OpenSearch projection. Drive it:
 *   · steady state → the indexer keeps up, lag ≈ 0;
 *   · Broadcast wave → producers outrun the drain, lag builds, then drains when the wave passes (≤30 s);
 *   · Rebuild → reindex from Postgres into a fresh index and swap the alias, search never going dark;
 *   · Re-run indexer → 0 new docs (id-keyed upsert), the proof that at-least-once is safe.
 * Play/pause/step + prefers-reduced-motion fallback (Step only) + ARIA live region. Deterministic.
 */

function StoreBox({
  title,
  sub,
  value,
  color,
  soft,
}: {
  title: string;
  sub: string;
  value: number;
  color: string;
  soft: string;
}) {
  return (
    <div
      role="img"
      aria-label={`${title}: ${value} — ${sub}`}
      style={{
        border: `1.5px solid ${color}`,
        background: soft,
        borderRadius: 'var(--r-md)',
        padding: '10px 14px',
        minWidth: 132,
      }}
    >
      <div className="mono" style={{ fontSize: '0.72rem', color, fontWeight: 700 }}>
        {title}
      </div>
      <div style={{ fontSize: '1.4rem', fontWeight: 700, lineHeight: 1.1, marginTop: 2, color: 'var(--tx)' }}>
        {value.toLocaleString('en-US')}
      </div>
      <div className="mono dim" style={{ fontSize: '0.68rem', marginTop: 2 }}>
        {sub}
      </div>
    </div>
  );
}

function LagSpark({ history }: { history: number[] }) {
  const maxLag = Math.max(1, ...history);
  const n = Math.max(1, history.length - 1);
  const pts = history.map((v, i) => `${(i / n) * 100},${30 - (v / maxLag) * 28}`).join(' ');
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" width="100%" height="34" role="img" aria-label={`lag over time, peak ${maxLag}`}>
      <polyline points={pts} fill="none" stroke="var(--c-danger)" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function OutboxIndexerSim() {
  const { t } = useLang();
  const [indexRate, setIndexRate] = useState(DEFAULT_CONFIG.indexRate);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const liveRef = useRef<HTMLParagraphElement>(null);

  const cfg: Config = useMemo(() => ({ ...DEFAULT_CONFIG, indexRate }), [indexRate]);
  const [state, setState] = useState<State>(() => createState());

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Autoplay (~2.4 ticks/s). Reduced motion → Step-only. Runs continuously; pause to stop.
  useEffect(() => {
    if (!playing || reduced) return;
    const idv = window.setInterval(() => setState((s) => step(s, cfg)), 420);
    return () => window.clearInterval(idv);
  }, [playing, reduced, cfg]);

  const doStep = useCallback(() => setState((s) => step(s, cfg)), [cfg]);
  const doReset = useCallback(() => {
    setPlaying(false);
    setState(createState());
  }, []);
  const doBurst = useCallback(() => setState((s) => toggleBurst(s)), []);
  const doRebuild = useCallback(() => setState((s) => startRebuild(s)), []);
  const doReplay = useCallback(() => setState((s) => replayLastBatch(s, cfg)), [cfg]);

  const l = lag(state);
  const caughtUp = l === 0 && !state.rebuilding;
  const lagColor = state.rebuilding ? 'var(--tone-warn)' : l > 0 ? 'var(--c-danger)' : 'var(--c-commit)';

  return (
    <div className="sim" aria-label="Outbox indexer simulator">
      {/* controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        {!reduced && (
          <button className="btn" onClick={() => setPlaying((p) => !p)}>
            {playing ? `⏸ ${t(ui.pause)}` : `▶ ${t(ui.play)}`}
          </button>
        )}
        <button className="btn" onClick={doStep}>
          {t(ui.showStep)} +1
        </button>
        <button className="btn" onClick={doReset}>
          {t(ui.reset)}
        </button>
        <button
          className="btn"
          onClick={doBurst}
          aria-pressed={state.bursting}
          style={{
            borderColor: state.bursting ? 'var(--c-danger)' : 'var(--line)',
            color: state.bursting ? 'var(--c-danger)' : 'var(--tx2)',
            fontWeight: state.bursting ? 700 : 400,
          }}
        >
          {state.bursting ? '⏹ ' : '⚡ '}
          {t({ en: 'Broadcast wave', uk: 'Розсилкова хвиля' })}
        </button>
        <button className="btn" onClick={doRebuild} disabled={state.rebuilding}>
          ♻ {t({ en: 'Rebuild index', uk: 'Rebuild index’а' })}
        </button>
        <button className="btn" onClick={doReplay}>
          ↺ {t({ en: 'Re-run indexer', uk: 'Перезапуск indexer’а' })}
        </button>
        <span className="mono dim" style={{ fontSize: '0.74rem' }}>
          t={state.tick}
        </span>
      </div>

      {/* index rate slider */}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.76rem', marginBottom: 12 }} className="dim">
        {t({ en: 'Indexer rate', uk: 'Швидкість indexer’а' })}: <span className="mono">{indexRate}/tick</span>
        <input
          type="range"
          min={1}
          max={8}
          value={indexRate}
          onChange={(e) => setIndexRate(Number(e.target.value))}
          aria-label="indexer drain rate per tick"
        />
        <span className="mono dim">
          {t({ en: 'wave', uk: 'хвиля' })} {DEFAULT_CONFIG.burstRate}/tick
        </span>
      </label>

      {/* the flow: Postgres → outbox → OpenSearch */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBottom: 12 }}>
        <StoreBox
          title="Postgres"
          sub={t({ en: 'source of truth', uk: 'source of truth' })}
          value={state.pgCount}
          color="var(--e-postgres)"
          soft="var(--surface)"
        />
        <span aria-hidden style={{ color: 'var(--tx3)', fontSize: '1.1rem' }}>→</span>
        {/* outbox pipe */}
        <div style={{ minWidth: 150 }}>
          <div className="mono" style={{ fontSize: '0.72rem', color: lagColor, fontWeight: 700 }}>
            outbox · {t({ en: 'lag', uk: 'lag' })} {l}
          </div>
          <div
            style={{
              height: 12,
              borderRadius: 999,
              border: '1px solid var(--line)',
              background: 'var(--surface)',
              overflow: 'hidden',
              marginTop: 4,
            }}
            role="img"
            aria-label={`outbox backlog ${l} rows`}
          >
            <div
              style={{
                height: '100%',
                width: `${Math.min(100, (l / 60) * 100)}%`,
                background: lagColor,
                transition: 'width 0.3s',
              }}
            />
          </div>
          <div className="mono dim" style={{ fontSize: '0.66rem', marginTop: 3 }}>
            {state.rebuilding
              ? `rebuild v${state.aliasVersion + 1}: ${state.rebuildDone}/${state.rebuildTarget}`
              : caughtUp
                ? t({ en: 'drained · caught up', uk: 'злито · наздогнав' })
                : t({ en: 'draining via _bulk…', uk: 'зливається через _bulk…' })}
          </div>
        </div>
        <span aria-hidden style={{ color: 'var(--tx3)', fontSize: '1.1rem' }}>→</span>
        <StoreBox
          title="OpenSearch"
          sub={`alias → v${state.aliasVersion}`}
          value={state.indexedCount}
          color="var(--e-opensearch)"
          soft={caughtUp ? 'var(--c-commit-soft)' : 'var(--surface)'}
        />
      </div>

      {/* lag sparkline + tallies */}
      <div style={{ marginBottom: 10 }}>
        <div className="dim" style={{ fontSize: '0.72rem', marginBottom: 2 }}>
          {t({ en: 'lag over time (index behind source of truth)', uk: 'lag у часі (index позаду source of truth)' })}
        </div>
        <LagSpark history={state.lagHistory} />
      </div>
      <div style={{ fontSize: '0.8rem', lineHeight: 1.7, marginBottom: 6 }}>
        <span className="dim">{t({ en: 'alias gen', uk: 'генерація alias' })}: </span>
        <strong className="mono">v{state.aliasVersion}</strong>
        <span className="dim"> · {t({ en: 'idempotent re-indexes', uk: 'ідемпотентні re-index’и' })}: </span>
        <strong className="mono" style={{ color: 'var(--c-commit)' }}>{state.overwrites}</strong>
        <span className="dim"> {t({ en: '(new docs: 0)', uk: '(нових docs: 0)' })}</span>
        <span className="dim"> · {t({ en: 'search', uk: 'пошук' })}: </span>
        <strong className="mono" style={{ color: 'var(--c-commit)' }}>{t({ en: 'always up', uk: 'завжди доступний' })}</strong>
      </div>

      {/* narration / live region */}
      <p ref={liveRef} aria-live="polite" className="muted" style={{ fontSize: '0.8rem', minHeight: '1.2em' }}>
        {state.lastEvent}
      </p>
      <p className="dim" style={{ fontSize: '0.74rem' }}>
        {t({
          en: 'Try: hit Broadcast wave and watch the outbox lag climb (producers outrun the indexer) — that is fine, search may lag ≤30 s; end the wave and the _bulk drain empties the backlog. Now hit Rebuild: a fresh index fills from Postgres while OpenSearch keeps serving the old alias, then the alias swaps with no downtime. Finally Re-run indexer: 0 new docs, because the _id is the message id — at-least-once made safe by idempotency.',
          uk: 'Спробуйте: тисніть «Розсилкову хвилю» й дивіться, як росте outbox lag (producers обганяють indexer) — це нормально, пошук може відставати ≤30 с; завершіть хвилю, і _bulk-злив спорожнить backlog. Тепер тисніть «Rebuild»: свіжий index наповнюється з Postgres, поки OpenSearch далі обслуговує старий alias, а тоді alias перемикається без downtime. Нарешті «Перезапуск indexer’а»: 0 нових docs, бо _id — це id повідомлення — at-least-once, убезпечений ідемпотентністю.',
        })}
      </p>
    </div>
  );
}
