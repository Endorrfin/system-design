import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import {
  QUESTIONS,
  QUESTION_ORDER,
  SCENARIOS,
  createState,
  isComplete,
  runToEnd,
  step,
} from '../../lib/transportPicker';
import type {
  Answers,
  CompassState,
  QuestionId,
  RankedTransport,
} from '../../lib/transportPicker';

/*
 * ★ Transport picker (M13). UI over the shared compass brain (lib/transportCompass.ts) bound to the
 * four transports this platform actually runs — see lib/transportPicker.ts.
 * // CHANGED (s7): refactored onto the profile SSOT + generic questions (TRANSPORT-COMPASS-SPEC §2b):
 * the questions no longer name the tasks — the PRESETS do. Load one of the four tasks (or the
 * RabbitMQ-shaped routing job) and step through the questions: watch PG+Redis, BullMQ, RabbitMQ and
 * Kafka score, and watch hard constraints cross some off ("a row rules out every broker"; "the full
 * history rules out both queues"). Play/pause/step + reveal-all + prefers-reduced-motion fallback
 * (step only) + ARIA live region. Deterministic. The general 8-candidate Transport Compass — with the
 * verdict card, flips and share links — lives at #/decide.
 */

const RANK_GLYPH = ['①', '②', '③', '④'];

function deltaChip(delta: number, eliminates?: boolean) {
  if (eliminates) return { text: '✗', color: 'var(--c-danger)' };
  if (delta > 0) return { text: `+${delta}`, color: 'var(--c-commit)' };
  if (delta < 0) return { text: `${delta}`, color: 'var(--c-danger)' };
  return { text: '±0', color: 'var(--tx3)' };
}

function promptOf(qid: QuestionId) {
  return QUESTIONS.find((q) => q.id === qid)!.prompt;
}

function CandidateCard({ c, rank, done }: { c: RankedTransport; rank: number; done: boolean }) {
  const { t } = useLang();
  const out = c.outAt !== null;
  const color = out ? 'var(--tx3)' : c.profile.token;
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
        <strong style={{ fontSize: '0.95rem', color, textDecoration: out ? 'line-through' : 'none' }}>{c.profile.name}</strong>
        <span className="dim" style={{ fontSize: '0.72rem' }}>{t(c.profile.identity)}</span>
        <span style={{ flex: 1 }} />
        {out ? (
          <span className="mono" style={{ fontSize: '0.7rem', color: 'var(--c-danger)' }}>
            {t({ en: 'ruled out', uk: 'вибув' })} · {t(promptOf(c.outAt!))}
          </span>
        ) : (
          <span className="mono" style={{ fontSize: '0.82rem', fontWeight: 700, color: isTop && done ? 'var(--c-commit)' : 'var(--tx)' }}>
            {c.score}
          </span>
        )}
        {isTop && done && <span className="chip" style={{ color: 'var(--c-commit)', borderColor: 'var(--c-commit)' }}>★ {t({ en: 'pick', uk: 'вибір' })}</span>}
      </div>
      {(c.reasons.length > 0 || c.fit < 100) && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '6px 0 0' }}>
          {c.fit < 100 && (
            <li style={{ display: 'flex', gap: 8, fontSize: '0.72rem', lineHeight: 1.5, marginBottom: 2 }}>
              <span className="mono" style={{ minWidth: 26, color: 'var(--tx3)' }}>{c.fit}</span>
              <span className="dim">{t({ en: 'axis fit vs the targets your answers imply', uk: 'fit осей проти цілей, що випливають із відповідей' })}</span>
            </li>
          )}
          {c.reasons.map((r, i) => {
            const chip = deltaChip(r.delta, r.eliminates);
            return (
              <li key={i} style={{ display: 'flex', gap: 8, fontSize: '0.74rem', lineHeight: 1.5, marginBottom: 2 }}>
                <span className="mono" style={{ minWidth: 26, color: chip.color, fontWeight: 700 }}>{chip.text}</span>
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
  const [answers, setAnswers] = useState<Answers>(SCENARIOS[0].answers);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [sim, setSim] = useState<CompassState>(() => createState(SCENARIOS[0].answers));

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Changing answers restarts the walk (determinism over surprise).
  useEffect(() => {
    setPlaying(false);
    setSim(createState(answers));
  }, [answers]);

  const done = isComplete(sim);

  // Autoplay (~1.25 questions/s). Reduced motion → step only. Stops when the ranking is complete.
  useEffect(() => {
    if (!playing || reduced || done) return;
    const idv = window.setInterval(() => setSim((s) => step(s)), 800);
    return () => window.clearInterval(idv);
  }, [playing, reduced, done]);

  const loadScenario = useCallback((id: string) => {
    const sc = SCENARIOS.find((s) => s.id === id);
    if (!sc) return;
    setScenarioId(id);
    setAnswers({ ...sc.answers }); // triggers the restart effect
  }, []);

  const onAnswer = useCallback((qid: QuestionId, oid: string) => {
    setScenarioId('custom');
    setAnswers((cur) => {
      const next = { ...cur };
      if (next[qid] === oid) delete next[qid]; // toggle off → unanswered (an honest "don't know")
      else next[qid] = oid;
      return next;
    });
  }, []);

  const doStep = useCallback(() => setSim((s) => step(s)), []);
  const doReveal = useCallback(() => setSim((s) => runToEnd(s)), []);
  const doReset = useCallback(() => { setPlaying(false); setSim(createState(answers)); }, [answers]);

  const activeScenario = useMemo(() => SCENARIOS.find((s) => s.id === scenarioId), [scenarioId]);

  return (
    <div className="sim" aria-label="Transport picker">
      {/* scenario presets — the guide's four tasks (+ the RabbitMQ-shaped routing job) */}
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

      {/* the eight requirement questions (shared with the Compass — generic, task-free wording) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '8px 16px', marginBottom: 12 }}>
        {QUESTION_ORDER.map((qid, qi) => {
          const q = QUESTIONS.find((x) => x.id === qid)!;
          const chosen = answers[qid];
          const applied = qi < sim.step;
          return (
            <div key={qid} role="group" aria-label={t(q.prompt)}>
              <div style={{ fontSize: '0.72rem', color: applied ? 'var(--tx)' : 'var(--tx3)', marginBottom: 3, display: 'flex', gap: 6, alignItems: 'baseline' }}>
                <span className="mono" style={{ color: 'var(--tx3)' }}>{String(qi + 1).padStart(2, '0')}</span>
                {t(q.prompt)}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {q.options.map((o) => {
                  const on = chosen === o.id;
                  return (
                    <button
                      key={o.id}
                      className="btn"
                      onClick={() => onAnswer(qid, o.id)}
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
          {t({ en: 'question', uk: 'питання' })} {sim.step}/{QUESTION_ORDER.length}
        </span>
        {sim.lastQuestion && (
          <span className="chip" style={{ fontSize: '0.7rem' }}>{t(promptOf(sim.lastQuestion))}</span>
        )}
      </div>

      {/* ranking */}
      <div role="list" aria-label="Transport ranking" style={{ marginBottom: 8 }}>
        {sim.ranked.map((c, i) => (
          <CandidateCard key={c.key} c={c} rank={i} done={done} />
        ))}
      </div>

      {/* narration / live region */}
      <p aria-live="polite" className="muted" style={{ fontSize: '0.8rem', minHeight: '1.2em' }}>{t(sim.live)}</p>
      <p className="dim" style={{ fontSize: '0.74rem' }}>
        {t({
          en: 'Try: load “Task 3 · Slot booking” and step once — the very first question (“a row that must not conflict”) rules out all three brokers before throughput or ordering is even considered. Now load “Task 2” and watch the full-history clause cross off both queues, leaving the log. The transport follows the meaning of the message.',
          uk: 'Спробуйте: завантажте «Задача 3 · Бронювання» і зробіть один крок — найперше питання («рядок, що не має конфліктувати») вибиває всі три брокери ще до того, як зважиться throughput чи порядок. Тепер завантажте «Задача 2» і дивіться, як пункт про повну історію викреслює обидві черги, лишаючи лог. Транспорт іде за змістом повідомлення.',
        })}
      </p>
    </div>
  );
}
