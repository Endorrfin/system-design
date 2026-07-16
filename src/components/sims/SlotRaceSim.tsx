import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import {
  DEFAULT_CONFIG,
  counts,
  createState,
  isOverbooked,
  isPessimistic,
  step,
} from '../../lib/slotRace';
import type { Config, Phase, State, Strategy } from '../../lib/slotRace';
import type { Localized } from '../../data/types';

/*
 * ★ Slot-race simulator (M9). UI over the pure engine in lib/slotRace.ts: one HOT slot (Sat 12:00),
 * several buyers pressing it at once. Flip the strategy and watch the same race end differently:
 *   · naive check-then-insert → the slot OVERBOOKS (every stale read becomes a row);
 *   · UNIQUE constraint (optimistic) → one winner, the rest get a clean "taken, here are neighbours";
 *   · FOR UPDATE / advisory (pessimistic) → one winner too, but buyers QUEUE behind the lock and the
 *     winner blocks them for the whole confirm window (the tail-latency trap M10's TTL hold avoids).
 * Play/pause/step + prefers-reduced-motion fallback (Step only) + ARIA live region. Deterministic.
 */

const PHASE_STYLE: Record<Phase, { label: Localized; color: string }> = {
  incoming: { label: { en: 'incoming', uk: 'надходить' }, color: 'var(--tx3)' },
  queued: { label: { en: 'queued · blocked', uk: 'у черзі · blocked' }, color: 'var(--tone-warn)' },
  reading: { label: { en: 'SELECT (free?)', uk: 'SELECT (вільно?)' }, color: 'var(--c-dist)' },
  holding: { label: { en: 'confirming…', uk: 'підтверджує…' }, color: 'var(--tone-warn)' },
  committing: { label: { en: 'INSERT', uk: 'INSERT' }, color: 'var(--accent)' },
  won: { label: { en: 'BOOKED', uk: 'ЗАБРОНЬОВАНО' }, color: 'var(--c-commit)' },
  lost: { label: { en: 'taken → neighbours', uk: 'зайнято → сусідні' }, color: 'var(--tx3)' },
};

const STRATEGY_META: Record<Strategy, { code: string; note: Localized; recommended?: boolean }> = {
  naive: {
    code: 'check-then-INSERT',
    note: {
      en: 'SELECT “no active booking?” then INSERT. Nothing guards the gap — the bug, shown on purpose.',
      uk: 'SELECT «немає активної броні?» потім INSERT. Проміжок нічим не захищений — це баг, показаний навмисне.',
    },
  },
  constraint: {
    code: 'UNIQUE + ON CONFLICT',
    note: {
      en: 'A partial UNIQUE index is the one place that says “no” atomically. Optimistic, non-blocking, ≤1 s.',
      uk: 'Частковий UNIQUE index — єдине місце, що атомарно каже «ні». Оптимістично, без блокувань, ≤1 с.',
    },
    recommended: true,
  },
  'for-update': {
    code: 'SELECT … FOR UPDATE',
    note: {
      en: 'A row lock serializes the critical section. One winner — but buyers queue behind the lock.',
      uk: 'Row lock серіалізує критичну секцію. Один переможець — але покупці стають у чергу за локом.',
    },
  },
  advisory: {
    code: 'pg_advisory_xact_lock',
    note: {
      en: 'An app-chosen key lock — serializes even before the row exists. One winner; buyers queue too.',
      uk: 'Лок за ключем застосунку — серіалізує ще до існування рядка. Один переможець; черга теж є.',
    },
  },
};

function SlotCard({ state }: { state: State }) {
  const { t } = useLang();
  const over = isOverbooked(state);
  const booked = state.rows >= 1;
  const border = over ? 'var(--c-danger)' : booked ? 'var(--c-commit)' : 'var(--line)';
  const bg = over ? 'var(--c-danger-soft)' : booked ? 'var(--c-commit-soft)' : 'var(--surface)';
  return (
    <div
      role="img"
      aria-label={
        over
          ? `hot slot overbooked: ${state.rows} bookings`
          : booked
            ? `hot slot booked by B${state.ownerId}`
            : 'hot slot free'
      }
      style={{ border: `1.5px solid ${border}`, background: bg, borderRadius: 'var(--r-md)', padding: '10px 14px', minWidth: 190 }}
    >
      <div className="mono" style={{ fontSize: '0.74rem', color: 'var(--tx2)' }}>
        {t({ en: 'Hot slot · Sat 12:00', uk: 'Гарячий слот · Сб 12:00' })}
      </div>
      <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: 2, color: over ? 'var(--c-danger)' : booked ? 'var(--c-commit)' : 'var(--tx3)' }}>
        {over
          ? `⚠ ${t({ en: 'OVERBOOKED', uk: 'ПЕРЕБРОНЬОВАНО' })} ×${state.rows}`
          : booked
            ? `✓ B${state.ownerId}`
            : t({ en: 'free', uk: 'вільний' })}
      </div>
      <div className="mono dim" style={{ fontSize: '0.72rem', marginTop: 2 }}>
        {t({ en: 'active rows', uk: 'активних рядків' })}: <strong style={{ color: over ? 'var(--c-danger)' : 'var(--tx)' }}>{state.rows}</strong>
        {over && <span style={{ color: 'var(--c-danger)' }}> · {t({ en: 'two buyers, one time', uk: 'два покупці, один час' })}</span>}
      </div>
    </div>
  );
}

function BookerLane({ id, state }: { id: number; state: State }) {
  const { t } = useLang();
  const b = state.bookers.find((x) => x.id === id)!;
  const st = PHASE_STYLE[b.phase];
  // A naive "win" that overbooked is a FALSE win — colour it as danger, not success.
  const falseWin = b.phase === 'won' && isOverbooked(state);
  const color = falseWin ? 'var(--c-danger)' : st.color;
  const isHolder = state.lockHolder === b.id;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
      <span className="mono" style={{ width: 26, fontSize: '0.78rem', fontWeight: 700, color: 'var(--tx2)' }}>
        B{id}
      </span>
      <span
        className="mono"
        style={{
          fontSize: '0.72rem',
          padding: '2px 8px',
          borderRadius: 999,
          border: `1px solid ${color}`,
          color,
          background: 'var(--surface)',
          minWidth: 128,
          textAlign: 'center',
        }}
      >
        {falseWin ? t({ en: 'BOOKED (dupe!)', uk: 'ЗАБРОНЬ. (дубль!)' }) : t(st.label)}
      </span>
      {isHolder && (b.phase === 'reading' || b.phase === 'holding' || b.phase === 'committing') && (
        <span className="mono" style={{ fontSize: '0.68rem', color: 'var(--accent)' }} title="holds the lock">
          🔒 {t({ en: 'holds lock', uk: 'тримає лок' })}
        </span>
      )}
    </div>
  );
}

export function SlotRaceSim() {
  const { t } = useLang();
  const [strategy, setStrategy] = useState<Strategy>('naive');
  const [bookers, setBookers] = useState(DEFAULT_CONFIG.bookers);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const liveRef = useRef<HTMLParagraphElement>(null);

  const cfg: Config = useMemo(() => ({ ...DEFAULT_CONFIG, bookers }), [bookers]);
  const [state, setState] = useState<State>(() => createState(cfg, strategy));

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Changing the strategy or buyer count restarts the race (determinism over surprise).
  useEffect(() => {
    setPlaying(false);
    setState(createState(cfg, strategy));
  }, [cfg, strategy]);

  const done = state.bookers.every((b) => b.phase === 'won' || b.phase === 'lost');

  // Autoplay (~2.5 ticks/s). Reduced motion → Step-only. Stops when the race settles.
  useEffect(() => {
    if (!playing || reduced || done) return;
    const idv = window.setInterval(() => setState((s) => step(s, cfg)), 420);
    return () => window.clearInterval(idv);
  }, [playing, reduced, done, cfg]);

  const doStep = useCallback(() => setState((s) => step(s, cfg)), [cfg]);
  const doReset = useCallback(() => {
    setPlaying(false);
    setState(createState(cfg, strategy));
  }, [cfg, strategy]);

  const c = counts(state);
  const meta = STRATEGY_META[strategy];
  const over = isOverbooked(state);

  return (
    <div className="sim" aria-label="Slot race simulator">
      {/* strategy selector */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {(Object.keys(STRATEGY_META) as Strategy[]).map((s) => {
          const active = s === strategy;
          const m = STRATEGY_META[s];
          return (
            <button
              key={s}
              className="btn"
              onClick={() => setStrategy(s)}
              aria-pressed={active}
              style={{
                fontSize: '0.72rem',
                borderColor: active ? (s === 'naive' ? 'var(--c-danger)' : 'var(--c-commit)') : 'var(--line)',
                color: active ? (s === 'naive' ? 'var(--c-danger)' : 'var(--c-commit)') : 'var(--tx2)',
                fontWeight: active ? 700 : 400,
              }}
            >
              {m.code}
              {m.recommended ? ' ★' : ''}
            </button>
          );
        })}
      </div>
      <p className="dim" style={{ fontSize: '0.76rem', margin: '0 0 12px' }}>
        {meta.recommended && <strong style={{ color: 'var(--c-commit)' }}>{t({ en: 'Recommended · ', uk: 'Рекомендовано · ' })}</strong>}
        {t(meta.note)}
      </p>

      {/* controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        {!reduced && (
          <button className="btn" onClick={() => setPlaying((p) => !p)} disabled={done}>
            {playing ? `⏸ ${t(ui.pause)}` : `▶ ${t(ui.play)}`}
          </button>
        )}
        <button className="btn" onClick={doStep} disabled={done}>
          {t(ui.showStep)} +1
        </button>
        <button className="btn" onClick={doReset}>
          {t(ui.reset)}
        </button>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.76rem', marginLeft: 4 }} className="dim">
          {t({ en: 'Buyers', uk: 'Покупців' })}: {bookers}
          <input type="range" min={2} max={8} value={bookers} onChange={(e) => setBookers(Number(e.target.value))} aria-label="concurrent buyers on the hot slot" />
        </label>
        <span className="mono dim" style={{ fontSize: '0.74rem' }}>
          t={state.tick}
        </span>
      </div>

      {/* the slot + tallies */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, alignItems: 'center', marginBottom: 14 }}>
        <SlotCard state={state} />
        <div style={{ fontSize: '0.8rem', lineHeight: 1.7 }}>
          <div>
            <span className="dim">{t({ en: 'won', uk: 'виграли' })}: </span>
            <strong className="mono" style={{ color: over ? 'var(--c-danger)' : 'var(--c-commit)' }}>{c.won}</strong>
            <span className="dim"> · {t({ en: 'lost', uk: 'програли' })}: </span>
            <strong className="mono">{c.lost}</strong>
            <span className="dim"> · {t({ en: 'in flight', uk: 'у процесі' })}: </span>
            <strong className="mono">{c.inflight}</strong>
          </div>
          <div className="chip" style={{ color: over ? 'var(--c-danger)' : done ? 'var(--c-commit)' : 'var(--tx2)' }}>
            {over
              ? t({ en: '✗ double-booked — two buyers in the store at once', uk: '✗ подвійне бронювання — два покупці в магазині водночас' })
              : done
                ? t({ en: '✓ one slot, one buyer', uk: '✓ один слот, один покупець' })
                : isPessimistic(strategy)
                  ? t({ en: 'serialized through one lock…', uk: 'серіалізація через один лок…' })
                  : t({ en: 'racing…', uk: 'гонка…' })}
          </div>
        </div>
      </div>

      {/* buyer lanes */}
      <div style={{ marginBottom: 8 }}>
        <div className="dim" style={{ fontSize: '0.74rem', marginBottom: 6 }}>
          {t({
            en: 'Buyers pressing the same slot (each: SELECT → confirm → INSERT):',
            uk: 'Покупці тиснуть на той самий слот (кожен: SELECT → підтвердження → INSERT):',
          })}
        </div>
        {state.bookers.map((b) => (
          <BookerLane key={b.id} id={b.id} state={state} />
        ))}
      </div>

      {/* narration / live region */}
      <p ref={liveRef} aria-live="polite" className="muted" style={{ fontSize: '0.8rem', minHeight: '1.2em' }}>
        {state.lastEvent}
      </p>
      <p className="dim" style={{ fontSize: '0.74rem' }}>
        {t({
          en: 'Try: run “check-then-INSERT” to completion — the slot ends OVERBOOKED (every buyer read “free” before anyone committed). Now switch to “UNIQUE + ON CONFLICT”: exactly one wins, the rest get a clean “taken, here are neighbours,” and nobody blocks. Then FOR UPDATE: one winner again, but watch the buyers queue behind the lock — the winner blocks them for the whole confirm window.',
          uk: 'Спробуйте: проженіть «check-then-INSERT» до кінця — слот виявиться ПЕРЕБРОНЬОВАНИМ (кожен покупець побачив «вільно» до того, як хтось закомітив). Тепер перемкніть на «UNIQUE + ON CONFLICT»: виграє рівно один, решта отримують чесне «зайнято, ось сусідні», і ніхто не блокується. Далі FOR UPDATE: знову один переможець, але дивіться, як покупці стають у чергу за локом — переможець блокує їх на весь час підтвердження.',
        })}
      </p>
    </div>
  );
}
