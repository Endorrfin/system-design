import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import {
  AXES,
  AXIS_QUESTION,
  SCENARIOS,
  TRANSPORT_META,
  createState,
  isComplete,
  ranked,
  step,
} from '../../lib/transportPicker';
import type {
  AxisId,
  PickState,
  Requirements,
  Transport,
} from '../../lib/transportPicker';
import type { Localized } from '../../data/types';

/*
 * ★ Transport picker (M13 · #/decide). UI over the pure engine in lib/transportPicker.ts. Answer the
 * requirement questions (or load one of the four tasks as a preset) and step through the axes: watch
 * the four candidates — PG+Redis, BullMQ, RabbitMQ, Kafka — score, and watch hard constraints cross
 * some off ("a row rules out every broker"; "a replay clause rules out both queues"). Play/pause/step
 * + reveal-all + prefers-reduced-motion fallback (step only) + ARIA live region. Deterministic.
 */

type Opt<T extends string> = { value: T; label: Localized };

const CONTROLS: { axis: AxisId; key: keyof Requirements; opts: Opt<string>[] }[] = [
  {
    axis: 'message-is',
    key: 'messageIs',
    opts: [
      { value: 'work', label: { en: 'work to finish', uk: 'робота на виконання' } },
      { value: 'event', label: { en: 'event that happened', uk: 'подія, що сталася' } },
      { value: 'row', label: { en: 'a row (no conflict)', uk: 'рядок (без конфлікту)' } },
    ],
  },
  {
    axis: 'replay',
    key: 'replay',
    opts: [
      { value: 'no', label: { en: 'no replay', uk: 'без replay' } },
      { value: 'yes', label: { en: 'must replay', uk: 'потрібен replay' } },
    ],
  },
  {
    axis: 'per-message-control',
    key: 'perMessageControl',
    opts: [
      { value: 'no', label: { en: 'not needed', uk: 'не треба' } },
      { value: 'yes', label: { en: 'delay/priority/rate', uk: 'delay/priority/rate' } },
    ],
  },
  {
    axis: 'consumers',
    key: 'consumers',
    opts: [
      { value: 'one-of-n', label: { en: 'one of N workers', uk: 'один з N workers' } },
      { value: 'few-fixed', label: { en: 'a few fixed readers', uk: 'кілька фіксованих' } },
      { value: 'many-evolving', label: { en: 'many, evolving', uk: 'багато, змінних' } },
    ],
  },
  {
    axis: 'scale',
    key: 'scale',
    opts: [
      { value: 'low', label: { en: 'tens/s', uk: 'десятки/с' } },
      { value: 'high', label: { en: 'thousands/s', uk: 'тисячі/с' } },
      { value: 'very-high', label: { en: '100k+/s', uk: '100k+/с' } },
    ],
  },
  {
    axis: 'ordering',
    key: 'ordering',
    opts: [
      { value: 'none', label: { en: 'none', uk: 'жодного' } },
      { value: 'per-key', label: { en: 'per key', uk: 'на ключ' } },
      { value: 'strict-global', label: { en: 'strict global', uk: 'строгий глобальний' } },
    ],
  },
  {
    axis: 'reliability',
    key: 'worseError',
    opts: [
      { value: 'loss', label: { en: 'loss is worse', uk: 'втрата гірша' } },
      { value: 'duplicate', label: { en: 'a duplicate is worse', uk: 'дубль гірший' } },
    ],
  },
  {
    axis: 'stack',
    key: 'stack',
    opts: [
      { value: 'node-redis', label: { en: 'Node + Redis', uk: 'Node + Redis' } },
      { value: 'polyglot', label: { en: 'polyglot', uk: 'polyglot' } },
      { value: 'have-kafka', label: { en: 'already run Kafka', uk: 'вже маємо Kafka' } },
    ],
  },
];

// boolean axes serialize their two options as 'yes' / 'no'
const BOOL_KEYS: (keyof Requirements)[] = ['replay', 'perMessageControl'];

function readReq(reqs: Requirements, key: keyof Requirements): string {
  const v = reqs[key];
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  return v;
}
function writeReq(reqs: Requirements, key: keyof Requirements, value: string): Requirements {
  const next = { ...reqs };
  if (BOOL_KEYS.includes(key)) (next[key] as boolean) = value === 'yes';
  else (next[key] as string) = value;
  return next;
}

const TRANSPORT_COLOR: Record<Transport, string> = {
  'pg-redis': 'var(--c-commit)',
  bullmq: 'var(--accent)',
  rabbitmq: 'var(--e-rabbitmq)',
  kafka: 'var(--c-dist)',
};

const RANK_GLYPH = ['①', '②', '③', '④'];

function deltaChip(delta: number, eliminates?: boolean) {
  if (eliminates) return { text: '✗', color: 'var(--c-danger)' };
  if (delta > 0) return { text: `+${delta}`, color: 'var(--c-commit)' };
  if (delta < 0) return { text: `${delta}`, color: 'var(--c-danger)' };
  return { text: '±0', color: 'var(--tx3)' };
}

function CandidateCard({ state, id, rank }: { state: PickState; id: Transport; rank: number }) {
  const { t } = useLang();
  const c = state.candidates.find((x) => x.id === id)!;
  const meta = TRANSPORT_META[id];
  const out = c.outAt !== null;
  const color = out ? 'var(--tx3)' : TRANSPORT_COLOR[id];
  const done = isComplete(state);
  const isTop = rank === 0 && !out;
  return (
    <div
      role="listitem"
      style={{
        border: `1.5px solid ${isTop && done ? 'var(--c-commit)' : 'var(--line)'}`,
        borderLeft: `4px solid ${color}`,
        background: isTop && done ? 'var(--c-commit-soft)' : 'var(--surface)',
        borderRadius: 'var(--r-md)',
        padding: '8px 12px',
        marginBottom: 8,
        opacity: out ? 0.72 : 1,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span className="mono" style={{ fontSize: '0.9rem', color: 'var(--tx2)' }}>{RANK_GLYPH[rank] ?? rank + 1}</span>
        <strong style={{ fontSize: '0.95rem', color, textDecoration: out ? 'line-through' : 'none' }}>{meta.label}</strong>
        <span className="dim" style={{ fontSize: '0.72rem' }}>{t(meta.shape)}</span>
        <span style={{ flex: 1 }} />
        {out ? (
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--c-danger)' }}>
            {t({ en: 'ruled out', uk: 'вибув' })} · {t(AXIS_QUESTION[c.outAt!])}
          </span>
        ) : (
          <span className="mono" style={{ fontSize: '0.82rem', fontWeight: 700, color: isTop && done ? 'var(--c-commit)' : 'var(--tx)' }}>
            {c.score > 0 ? `+${c.score}` : c.score}
          </span>
        )}
        {isTop && done && <span className="chip" style={{ color: 'var(--c-commit)', borderColor: 'var(--c-commit)' }}>★ {t({ en: 'pick', uk: 'вибір' })}</span>}
      </div>
      {c.reasons.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '6px 0 0' }}>
          {c.reasons.map((r, i) => {
            const chip = deltaChip(r.delta, r.eliminates);
            return (
              <li key={i} style={{ display: 'flex', gap: 8, fontSize: '0.74rem', lineHeight: 1.5, marginBottom: 2 }}>
                <span className="mono" style={{ minWidth: 22, color: chip.color, fontWeight: 700 }}>{chip.text}</span>
                <span style={{ color: r.eliminates ? 'var(--c-danger)' : 'var(--tx2)' }}>{t(r.text)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function TransportPickerSim() {
  const { t } = useLang();
  const [scenarioId, setScenarioId] = useState<string>(SCENARIOS[0].id);
  const [reqs, setReqs] = useState<Requirements>(SCENARIOS[0].reqs);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [state, setState] = useState<PickState>(() => createState(SCENARIOS[0].reqs));

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Changing requirements restarts the walk (determinism over surprise).
  useEffect(() => {
    setPlaying(false);
    setState(createState(reqs));
  }, [reqs]);

  const done = isComplete(state);

  // Autoplay (~1.4 axes/s). Reduced motion → step only. Stops when the ranking is complete.
  useEffect(() => {
    if (!playing || reduced || done) return;
    const idv = window.setInterval(() => setState((s) => step(s)), 720);
    return () => window.clearInterval(idv);
  }, [playing, reduced, done]);

  const loadScenario = useCallback((id: string) => {
    const sc = SCENARIOS.find((s) => s.id === id);
    if (!sc) return;
    setScenarioId(id);
    setReqs(sc.reqs); // triggers the restart effect
  }, []);

  const onControl = useCallback((key: keyof Requirements, value: string) => {
    setScenarioId('custom');
    setReqs((r) => writeReq(r, key, value));
  }, []);

  const doStep = useCallback(() => setState((s) => step(s)), []);
  const doReveal = useCallback(() => setState((s) => { let n = s; while (!isComplete(n)) n = step(n); return n; }), []);
  const doReset = useCallback(() => { setPlaying(false); setState(createState(reqs)); }, [reqs]);

  const order = useMemo(() => ranked(state), [state]);
  const activeScenario = SCENARIOS.find((s) => s.id === scenarioId);

  return (
    <div className="sim" aria-label="Transport picker">
      {/* scenario presets */}
      <div className="dim" style={{ fontSize: '0.72rem', marginBottom: 4 }}>{t({ en: 'Load a scenario', uk: 'Завантажити сценарій' })}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {SCENARIOS.map((s) => {
          const active = s.id === scenarioId;
          return (
            <button
              key={s.id}
              className="btn"
              onClick={() => loadScenario(s.id)}
              aria-pressed={active}
              style={{ fontSize: '0.7rem', borderColor: active ? 'var(--accent)' : 'var(--line)', color: active ? 'var(--accent)' : 'var(--tx2)', fontWeight: active ? 700 : 400 }}
            >
              {t(s.name)}
            </button>
          );
        })}
        <button
          className="btn"
          onClick={() => setScenarioId('custom')}
          aria-pressed={scenarioId === 'custom'}
          style={{ fontSize: '0.7rem', borderColor: scenarioId === 'custom' ? 'var(--accent)' : 'var(--line)', color: scenarioId === 'custom' ? 'var(--accent)' : 'var(--tx2)', fontWeight: scenarioId === 'custom' ? 700 : 400 }}
        >
          {t({ en: 'Custom', uk: 'Свій' })}
        </button>
      </div>
      {activeScenario && (
        <p className="dim" style={{ fontSize: '0.76rem', margin: '0 0 12px' }}>{t(activeScenario.blurb)}</p>
      )}

      {/* requirement controls */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '8px 16px', marginBottom: 12 }}>
        {CONTROLS.map((ctrl) => {
          const cur = readReq(reqs, ctrl.key);
          const applied = AXES.indexOf(ctrl.axis) < state.step;
          return (
            <div key={ctrl.axis} role="group" aria-label={t(AXIS_QUESTION[ctrl.axis])}>
              <div style={{ fontSize: '0.72rem', color: applied ? 'var(--tx)' : 'var(--tx3)', marginBottom: 3, display: 'flex', gap: 6, alignItems: 'baseline' }}>
                <span className="mono" style={{ color: 'var(--tx3)' }}>{String(AXES.indexOf(ctrl.axis) + 1).padStart(2, '0')}</span>
                {t(AXIS_QUESTION[ctrl.axis])}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {ctrl.opts.map((o) => {
                  const on = o.value === cur;
                  return (
                    <button
                      key={o.value}
                      className="btn"
                      onClick={() => onControl(ctrl.key, o.value)}
                      aria-pressed={on}
                      style={{ fontSize: '0.68rem', padding: '2px 8px', borderColor: on ? 'var(--accent)' : 'var(--line)', color: on ? 'var(--accent-bright)' : 'var(--tx3)', fontWeight: on ? 700 : 400 }}
                    >
                      {t(o.label)}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        {!reduced && (
          <button className="btn" onClick={() => setPlaying((p) => !p)} disabled={done}>
            {playing ? `⏸ ${t(ui.pause)}` : `▶ ${t(ui.play)}`}
          </button>
        )}
        <button className="btn" onClick={doStep} disabled={done}>{t(ui.showStep)} +1</button>
        <button className="btn" onClick={doReveal} disabled={done}>{t({ en: 'Reveal all', uk: 'Показати все' })}</button>
        <button className="btn" onClick={doReset}>{t(ui.reset)}</button>
        <span className="mono dim" style={{ fontSize: '0.74rem' }}>
          {t({ en: 'axis', uk: 'вісь' })} {state.step}/{AXES.length}
        </span>
        {state.lastAxis && (
          <span className="chip" style={{ fontSize: '0.7rem' }}>{t(AXIS_QUESTION[state.lastAxis])}</span>
        )}
      </div>

      {/* ranking */}
      <div role="list" aria-label="Transport ranking" style={{ marginBottom: 8 }}>
        {order.map((c, i) => (
          <CandidateCard key={c.id} state={state} id={c.id} rank={i} />
        ))}
      </div>

      {/* narration / live region */}
      <p aria-live="polite" className="muted" style={{ fontSize: '0.8rem', minHeight: '1.2em' }}>{t(state.live)}</p>
      <p className="dim" style={{ fontSize: '0.74rem' }}>
        {t({
          en: 'Try: load “Task 3 · Slot booking” and step once — the very first axis (“a row that must not conflict”) rules out all three brokers before throughput or ordering is even considered. Now load “Task 2” and watch the replay clause cross off both queues, leaving the log. The transport follows the meaning of the message.',
          uk: 'Спробуйте: завантажте «Задача 3 · Бронювання» і зробіть один крок — найперша вісь («рядок без конфлікту») вибиває всі три брокери ще до того, як зважиться throughput чи порядок. Тепер завантажте «Задача 2» і дивіться, як пункт про replay викреслює обидві черги, лишаючи лог. Транспорт іде за змістом повідомлення.',
        })}
      </p>
    </div>
  );
}
