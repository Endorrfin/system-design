import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import { hrefModule } from '../../lib/hashRouter';
import {
  ARCHETYPES,
  QUESTIONS,
  QUESTION_ORDER,
  answeredCount,
  createState,
  decodeAnswers,
  encodeAnswers,
  isComplete,
  runToEnd,
  step,
  verdictOf,
} from '../../lib/transportCompass';
import type {
  Answers,
  CompassState,
  QuestionId,
  RankedTransport,
  Verdict,
} from '../../lib/transportCompass';

/*
 * ★ Transport Compass (#/decide). // CHANGED (s7): the general, task-agnostic decision tool — a thin
 * renderer over the pure engine in lib/transportCompass.ts (TRANSPORT-COMPASS-SPEC §7–§8).
 * Eight plain-language questions (or an archetype preset) → the step-reveal walk over eight curated
 * candidates, hard disqualifiers crossing some off — and a VERDICT the Style Picker can't match: top +
 * runner-up ("lost because…") + the winner's when-NOT + "what would flip this" + confidence + deep
 * links into the guide's modules, all shareable by URL (#/decide?msg=work&…). Deterministic; play /
 * step / reveal-all / reset; prefers-reduced-motion → step-only; ARIA live region.
 */

const RANK_GLYPH = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'];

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
  const isTop = rank === 0 && !out && done;
  return (
    <div
      role="listitem"
      style={{
        border: `1.5px solid ${isTop ? 'var(--c-commit)' : 'var(--line)'}`,
        borderLeft: `4px solid ${color}`,
        background: isTop ? 'var(--c-commit-soft)' : 'var(--surface)',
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
          <span className="mono" style={{ fontSize: '0.82rem', fontWeight: 700, color: isTop ? 'var(--c-commit)' : 'var(--tx)' }}>
            {c.score}
          </span>
        )}
        {isTop && <span className="chip" style={{ color: 'var(--c-commit)', borderColor: 'var(--c-commit)' }}>★ {t({ en: 'pick', uk: 'вибір' })}</span>}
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

function VerdictCard({ verdict }: { verdict: Verdict }) {
  const { t, lang } = useLang();
  const [copied, setCopied] = useState(false);
  const top = verdict.top;
  const confidence =
    verdict.confidence === 'clear'
      ? { text: { en: 'clear-cut', uk: 'упевнено' }, color: 'var(--c-commit)' }
      : verdict.confidence === 'close'
        ? { text: { en: 'close call', uk: 'майже нарівні' }, color: 'var(--c-analytics)' }
        : { text: { en: 'tentative — answer more', uk: 'попередньо — дайте більше відповідей' }, color: 'var(--tx3)' };

  const wins = top.reasons.filter((r) => r.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 3);
  const pays = top.reasons.filter((r) => r.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 2);

  const share = () => {
    try {
      const url = window.location.href;
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(url).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        });
      }
    } catch {
      /* clipboard unavailable — the URL bar already holds the deep link */
    }
  };

  const flipQuestion = verdict.flip ? QUESTIONS.find((q) => q.id === verdict.flip!.question) : null;
  const flipOption = flipQuestion?.options.find((o) => o.id === verdict.flip!.toOption);
  const flipWinner = verdict.flip ? verdict.ranked.find((c) => c.key === verdict.flip!.newWinner) : null;

  return (
    <div
      aria-label={t({ en: 'Verdict', uk: 'Вердикт' })}
      style={{
        border: '1.5px solid var(--c-commit)',
        borderRadius: 'var(--r-md)',
        background: 'var(--c-commit-soft)',
        padding: '12px 14px',
        marginBottom: 12,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
        <span className="dim" style={{ fontSize: '0.72rem' }}>{t({ en: 'Verdict', uk: 'Вердикт' })}</span>
        <strong style={{ fontSize: '1.15rem', color: top.profile.token }}>★ {top.profile.name}</strong>
        <span className="dim" style={{ fontSize: '0.76rem' }}>{t(top.profile.identity)}</span>
        <span className="mono" style={{ fontWeight: 700 }}>{top.score}</span>
        <span className="chip" style={{ fontSize: '0.68rem', color: confidence.color, borderColor: confidence.color }}>
          {t(confidence.text)}
        </span>
        <span style={{ flex: 1 }} />
        <button className="btn" onClick={share} style={{ fontSize: '0.7rem' }}>
          {copied ? `✓ ${t({ en: 'copied', uk: 'скопійовано' })}` : `⧉ ${t({ en: 'Share this verdict', uk: 'Поділитися вердиктом' })}`}
        </button>
      </div>
      <p className="dim" style={{ fontSize: '0.78rem', margin: '6px 0 8px' }}>{top.profile.blurb[lang] || top.profile.blurb.en}</p>

      {wins.length > 0 && (
        <div style={{ fontSize: '0.76rem', marginBottom: 6 }}>
          <span style={{ color: 'var(--c-commit)', fontWeight: 600 }}>{t({ en: 'Why it wins: ', uk: 'Чому виграє: ' })}</span>
          {wins.map((r, i) => (
            <span key={i} style={{ color: 'var(--tx2)' }}>
              {t(r.text)}
              {i < wins.length - 1 ? ' · ' : ''}
            </span>
          ))}
        </div>
      )}
      <div style={{ fontSize: '0.76rem', marginBottom: 6 }}>
        <span style={{ color: 'var(--c-analytics)', fontWeight: 600 }}>{t({ en: 'What it charges: ', uk: 'Що воно коштує: ' })}</span>
        <span style={{ color: 'var(--tx2)' }}>
          {t(top.profile.cells.opsCost)}
          {pays.map((r, i) => (
            <span key={i}> · {t(r.text)}</span>
          ))}
        </span>
      </div>

      <div style={{ borderTop: '1px solid var(--line)', margin: '8px 0', paddingTop: 8, fontSize: '0.78rem' }}>
        <span className="dim">{t({ en: 'Runner-up', uk: 'Другий вибір' })}: </span>
        <strong style={{ color: verdict.runnerUp.profile.token }}>{verdict.runnerUp.profile.name}</strong>{' '}
        {/* the raw gap, not the clamped score — two clamped “100”s next to “lost because” read as a contradiction */}
        <span className="mono dim">−{Math.round((verdict.top.raw - verdict.runnerUp.raw) * 10) / 10}</span>
        <span style={{ color: 'var(--tx2)' }}> — {t({ en: 'lost because', uk: 'програв, бо' })}: {t(verdict.whyRunnerUpLost)}</span>
      </div>

      <p style={{ fontSize: '0.78rem', margin: '0 0 6px' }}>
        <strong style={{ color: 'var(--c-danger)' }}>{t({ en: 'When NOT', uk: 'Коли НІ' })} {top.profile.name}:</strong>{' '}
        <span style={{ color: 'var(--tx2)' }}>{t(verdict.whenNot)}</span>
      </p>

      <p style={{ fontSize: '0.78rem', margin: '0 0 6px' }}>
        <strong style={{ color: 'var(--c-query)' }}>{t({ en: 'What would flip this:', uk: 'Що змінило б рішення:' })}</strong>{' '}
        {verdict.flip && flipQuestion && flipOption && flipWinner ? (
          <span style={{ color: 'var(--tx2)' }}>
            «{t(flipQuestion.prompt)}» → {t(flipOption.label)} ⇒ <strong style={{ color: flipWinner.profile.token }}>{flipWinner.profile.name}</strong>
          </span>
        ) : (
          <span style={{ color: 'var(--tx2)' }}>
            {t({ en: 'nothing within one answer — a robust verdict', uk: 'ніщо в межах однієї відповіді — стійкий вердикт' })}
          </span>
        )}
      </p>

      {verdict.modifiers.length > 0 && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 6px' }}>
          {verdict.modifiers.map((m, i) => (
            <li key={i} style={{ fontSize: '0.74rem', color: 'var(--tx2)', display: 'flex', gap: 6, marginBottom: 2 }}>
              <span style={{ color: 'var(--c-analytics)' }}>⚑</span>
              <span>{t(m)}</span>
            </li>
          ))}
        </ul>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
        <span className="dim" style={{ fontSize: '0.7rem' }}>{t({ en: 'Proven in this guide:', uk: 'Доведено в цьому гайді:' })}</span>
        {top.profile.links.map((l, i) => (
          <a key={i} className="chip" style={{ fontSize: '0.7rem' }} href={hrefModule(l.moduleId, l.topicId)}>
            {t(l.label)}
          </a>
        ))}
      </div>
    </div>
  );
}

export function TransportCompassSim({ initialQuery }: { initialQuery?: string }) {
  const { t } = useLang();
  const [answers, setAnswers] = useState<Answers>(() => decodeAnswers(initialQuery));
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [sim, setSim] = useState<CompassState>(() => {
    // A shared deep link should open already resolved — the recipient came for the verdict.
    const s = createState(decodeAnswers(initialQuery));
    return answeredCount(s.answers) > 0 ? runToEnd(s) : s;
  });
  const didInit = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Changing answers restarts the walk (determinism over surprise). Skipped on mount so a deep link
  // stays revealed.
  useEffect(() => {
    if (!didInit.current) {
      didInit.current = true;
      return;
    }
    setPlaying(false);
    setSim(createState(answers));
  }, [answers]);

  // Keep the URL a live deep link (#/decide?msg=work&…). replaceState fires no hashchange → no loop.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.history?.replaceState) return;
    if (!String(window.location.hash).startsWith('#/decide')) return;
    const q = encodeAnswers(answers);
    const next = q ? `#/decide?${q}` : '#/decide';
    if (window.location.hash !== next) window.history.replaceState(null, '', next);
  }, [answers]);

  // A real navigation (paste a link, press a nav link) re-syncs the answers from the URL.
  useEffect(() => {
    if (!didInit.current) return;
    const fromUrl = decodeAnswers(initialQuery);
    setAnswers((cur) => (encodeAnswers(fromUrl) === encodeAnswers(cur) ? cur : fromUrl));
  }, [initialQuery]);

  const done = isComplete(sim);
  const answered = answeredCount(answers);

  // Autoplay (~1.25 questions/s). Reduced motion → step only. Stops when the walk is complete.
  useEffect(() => {
    if (!playing || reduced || done) return;
    const idv = window.setInterval(() => setSim((s) => step(s)), 800);
    return () => window.clearInterval(idv);
  }, [playing, reduced, done]);

  const activePreset = useMemo(() => {
    const enc = encodeAnswers(answers);
    return ARCHETYPES.find((a) => encodeAnswers(a.answers) === enc)?.id ?? (answered > 0 ? 'custom' : null);
  }, [answers, answered]);

  const loadArchetype = useCallback((id: string) => {
    const a = ARCHETYPES.find((x) => x.id === id);
    if (a) setAnswers({ ...a.answers });
  }, []);

  const onAnswer = useCallback((qid: QuestionId, oid: string) => {
    setAnswers((cur) => {
      const next = { ...cur };
      if (next[qid] === oid) delete next[qid]; // toggle off → back to unanswered
      else next[qid] = oid;
      return next;
    });
  }, []);

  const doStep = useCallback(() => setSim((s) => step(s)), []);
  const doReveal = useCallback(() => setSim((s) => runToEnd(s)), []);
  const doReset = useCallback(() => {
    setPlaying(false);
    setSim(createState(answers));
  }, [answers]);

  const verdict = useMemo(() => (done && answered > 0 ? verdictOf(answers) : null), [done, answered, answers]);
  const archetype = ARCHETYPES.find((a) => a.id === activePreset);

  return (
    <div className="sim" aria-label="Transport Compass">
      {/* archetype presets */}
      <div className="dim" style={{ fontSize: '0.72rem', marginBottom: 4 }}>
        {t({ en: 'Load an archetype', uk: 'Завантажити архетип' })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
        {ARCHETYPES.map((a) => {
          const active = a.id === activePreset;
          return (
            <button
              key={a.id}
              className="btn"
              onClick={() => loadArchetype(a.id)}
              aria-pressed={active}
              style={{ fontSize: '0.7rem', borderColor: active ? 'var(--accent)' : 'var(--line)', color: active ? 'var(--accent)' : 'var(--tx2)', fontWeight: active ? 700 : 400 }}
            >
              {t(a.name)}
            </button>
          );
        })}
      </div>
      {archetype && (
        <p className="dim" style={{ fontSize: '0.76rem', margin: '0 0 12px' }}>
          {t(archetype.blurb)}
          {archetype.taskNote && <span style={{ fontSize: '0.68rem', color: 'var(--tx3)' }}> · {t(archetype.taskNote)}</span>}
        </p>
      )}

      {/* the eight questions */}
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
        {sim.lastQuestion && <span className="chip" style={{ fontSize: '0.7rem' }}>{t(promptOf(sim.lastQuestion))}</span>}
        <span className="mono dim" style={{ fontSize: '0.74rem' }}>
          {answered}/{QUESTION_ORDER.length} {t({ en: 'answered', uk: 'відповідей' })}
        </span>
      </div>

      {/* verdict — the argued recommendation (top + runner-up + when-NOT + flip + links) */}
      {verdict && <VerdictCard verdict={verdict} />}

      {/* ranking — the step-reveal teaching surface; collapsible once the verdict is out */}
      {verdict ? (
        <details style={{ marginBottom: 8 }}>
          <summary className="dim" style={{ cursor: 'pointer', fontSize: '0.78rem', marginBottom: 6 }}>
            {t({ en: 'Full ranking — every candidate judged, with reasons', uk: 'Повний рейтинг — оцінено кожного кандидата, з причинами' })}
          </summary>
          <div role="list" aria-label="Transport ranking">
            {sim.ranked.map((c, i) => (
              <CandidateCard key={c.key} c={c} rank={i} done={done} />
            ))}
          </div>
        </details>
      ) : (
        <div role="list" aria-label="Transport ranking" style={{ marginBottom: 8 }}>
          {sim.ranked.map((c, i) => (
            <CandidateCard key={c.key} c={c} rank={i} done={done} />
          ))}
        </div>
      )}

      {/* narration / live region */}
      <p aria-live="polite" className="muted" style={{ fontSize: '0.8rem', minHeight: '1.2em' }}>
        {verdict
          ? `${t({ en: 'Verdict', uk: 'Вердикт' })}: ${verdict.top.profile.name} · ${verdict.top.score}. ${t({ en: 'Runner-up', uk: 'Другий вибір' })}: ${verdict.runnerUp.profile.name}.`
          : t(sim.live)}
      </p>
      <p className="dim" style={{ fontSize: '0.74rem' }}>
        {t({
          en: 'Try: load “Exactly-one reservation” and step once — the very first question rules out everything that is not a database, Temporal included. Then load “Audit / analytics stream” and watch the full-history clause cross off both queues while the log family stays. Unanswered questions are honest: they simply move nothing.',
          uk: 'Спробуйте: завантажте «Exactly-one бронювання» і зробіть один крок — найперше питання вибиває все, що не база даних, включно з Temporal. Потім «Аудит / аналітичний потік» — пункт про повну історію викреслює обидві черги, а родина логів лишається. Питання без відповіді чесні: вони просто нічого не рухають.',
        })}
      </p>
    </div>
  );
}
