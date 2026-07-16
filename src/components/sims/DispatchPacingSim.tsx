import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import { cx } from '../../lib/utils';
import {
  CHANNELS,
  DEFAULT_CONFIG,
  cancel as engineCancel,
  createState,
  killWorker,
  pause as enginePause,
  progressPct,
  resume as engineResume,
  step,
} from '../../lib/dispatchPacing';
import type { ChannelId, EngineConfig, EngineState, Semantics } from '../../lib/dispatchPacing';

/*
 * ★ Dispatch-pacing simulator (M4). UI over the pure engine in lib/dispatchPacing.ts:
 * three channel lanes spend per-tick token budgets (OTP first, marketing gets the change),
 * the pacer claims/checkpoints batches, and the user can pause/resume/cancel the campaign,
 * kill the worker under at-most-once vs at-least-once semantics, and overload OTP.
 * Play/pause/step + prefers-reduced-motion fallback (Step only) + ARIA live region,
 * mirroring the database guide's sim conventions.
 */

const CHANNEL_LABEL: Record<ChannelId, string> = { telegram: 'Telegram', viber: 'Viber', sms: 'SMS' };
const CHANNEL_COLOR: Record<ChannelId, string> = {
  telegram: 'var(--c-query)',
  viber: 'var(--c-dist)',
  sms: 'var(--c-commit)',
};

function Lane({ ch, state, cfg }: { ch: ChannelId; state: EngineState; cfg: EngineConfig }) {
  const { t } = useLang();
  const { otp, mkt, free } = state.perChannel[ch];
  const limit = cfg.limits[ch];
  const pct = (n: number) => `${(n / limit) * 100}%`;
  const wait = state.otpOldestWait[ch];
  const queued = state.otpQueue[ch];
  return (
    <div style={{ marginBottom: '0.9rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 4 }}>
        <span className="mono" style={{ fontSize: '0.8rem', color: CHANNEL_COLOR[ch] }}>
          {CHANNEL_LABEL[ch]} · {limit}/s
        </span>
        <span className="dim" style={{ fontSize: '0.72rem' }}>
          OTP {otp} · mkt {mkt} · {t({ en: 'free', uk: 'вільно' })} {free}
          {queued > 0 && (
            <strong style={{ color: 'var(--c-danger)' }}>
              {' '}· {t({ en: 'OTP queued', uk: 'OTP у черзі' })} {queued} ({wait}s)
            </strong>
          )}
        </span>
      </div>
      <div
        role="img"
        aria-label={`${CHANNEL_LABEL[ch]}: ${otp} OTP + ${mkt} marketing of ${limit} tokens`}
        style={{ display: 'flex', height: 14, borderRadius: 7, overflow: 'hidden', background: 'var(--surface)', border: '1px solid var(--line)' }}
      >
        <div style={{ width: pct(otp), background: 'var(--c-danger)', transition: 'width 200ms' }} />
        <div style={{ width: pct(mkt), background: CHANNEL_COLOR[ch], transition: 'width 200ms' }} />
      </div>
    </div>
  );
}

export function DispatchPacingSim() {
  const { t } = useLang();
  const [semantics, setSemantics] = useState<Semantics>('at-most-once');
  const [otpTg, setOtpTg] = useState(DEFAULT_CONFIG.otpPerTick.telegram);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const liveRef = useRef<HTMLParagraphElement>(null);

  const cfg: EngineConfig = useMemo(
    () => ({
      ...DEFAULT_CONFIG,
      semantics,
      otpPerTick: { ...DEFAULT_CONFIG.otpPerTick, telegram: otpTg },
    }),
    [semantics, otpTg],
  );

  const [state, setState] = useState<EngineState>(() => createState(cfg));

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Autoplay loop (2 ticks/s). Reduced motion → Step-only (no autoplay).
  const finished = state.status === 'done' || state.status === 'canceled';
  useEffect(() => {
    if (!playing || reduced) return;
    if (finished) {
      setPlaying(false);
      return;
    }
    const id = window.setInterval(() => setState((s) => step(s, cfg)), 500);
    return () => window.clearInterval(id);
  }, [playing, reduced, finished, cfg]);

  const doStep = useCallback(() => setState((s) => step(s, cfg)), [cfg]);
  const doReset = useCallback(() => {
    setPlaying(false);
    setState(createState(cfg));
  }, [cfg]);

  // Semantics/OTP-rate change restarts the scenario (determinism over surprise).
  useEffect(() => {
    setPlaying(false);
    setState(createState(cfg));
  }, [cfg]);

  const pct = progressPct(state, cfg);
  const statusLabel: Record<EngineState['status'], { en: string; uk: string }> = {
    running: { en: 'running', uk: 'виконується' },
    paused: { en: 'paused', uk: 'на паузі' },
    canceled: { en: 'canceled', uk: 'скасовано' },
    done: { en: 'done', uk: 'завершено' },
  };

  return (
    <div className="sim" aria-label="Dispatch pacing simulator">
      {/* controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        {!reduced && (
          <button className="btn" onClick={() => setPlaying((p) => !p)} disabled={finished}>
            {playing ? `⏸ ${t(ui.pause)}` : `▶ ${t(ui.play)}`}
          </button>
        )}
        <button className="btn" onClick={doStep} disabled={finished}>
          {t(ui.showStep)} +1s
        </button>
        <button className="btn" onClick={doReset}>
          {t(ui.reset)}
        </button>
        <span style={{ width: 12 }} />
        {state.status === 'running' && (
          <button className="btn" onClick={() => setState((s) => enginePause(s))}>
            ⏸ {t({ en: 'Pause campaign', uk: 'Пауза кампанії' })}
          </button>
        )}
        {state.status === 'paused' && (
          <button className="btn" onClick={() => setState((s) => engineResume(s))}>
            ▶ {t({ en: 'Resume campaign', uk: 'Продовжити кампанію' })}
          </button>
        )}
        <button
          className="btn"
          onClick={() => setState((s) => killWorker(s, cfg))}
          disabled={finished}
          title={t({ en: 'SIGKILL the batch worker mid-flight', uk: 'SIGKILL воркеру посеред батча' })}
        >
          💥 {t({ en: 'Kill worker', uk: 'Вбити worker' })}
        </button>
        <button className="btn" onClick={() => setState((s) => engineCancel(s))} disabled={finished}>
          ✕ {t({ en: 'Cancel', uk: 'Скасувати' })}
        </button>
      </div>

      {/* scenario knobs */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', marginBottom: 14 }}>
        <div role="radiogroup" aria-label="Delivery semantics" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <span className="dim" style={{ fontSize: '0.78rem' }}>
            {t({ en: 'Marketing semantics:', uk: 'Семантика маркетингу:' })}
          </span>
          {(['at-most-once', 'at-least-once'] as const).map((sem) => (
            <button
              key={sem}
              role="radio"
              aria-checked={semantics === sem}
              className={cx('chip', semantics === sem && 'known-on')}
              onClick={() => setSemantics(sem)}
            >
              {sem}
            </button>
          ))}
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.78rem' }} className="dim">
          {t({ en: 'OTP load on Telegram', uk: 'OTP-навантаження на Telegram' })}: {otpTg}/s
          <input
            type="range"
            min={0}
            max={40}
            value={otpTg}
            onChange={(e) => setOtpTg(Number(e.target.value))}
            aria-label="OTP arrivals per second on Telegram"
          />
        </label>
      </div>

      {/* campaign progress */}
      <div style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: 4 }}>
          <span>
            {t({ en: 'Campaign', uk: 'Кампанія' })} {cfg.campaignSize.toLocaleString()} ·{' '}
            <strong>{t(statusLabel[state.status])}</strong>
            {state.workerDownFor > 0 && (
              <strong style={{ color: 'var(--c-danger)' }}>
                {' '}· {t({ en: 'worker down', uk: 'worker лежить' })} ({state.workerDownFor}s)
              </strong>
            )}
          </span>
          <span className="mono">
            t={state.tick}s · {pct}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          style={{ height: 10, borderRadius: 5, background: 'var(--surface)', border: '1px solid var(--line)', overflow: 'hidden' }}
        >
          <div style={{ width: `${pct}%`, height: '100%', background: 'var(--accent)', transition: 'width 200ms' }} />
        </div>
      </div>

      {/* channel lanes */}
      {CHANNELS.map((ch) => (
        <Lane key={ch} ch={ch} state={state} cfg={cfg} />
      ))}

      {/* counters */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, margin: '10px 0' }}>
        <span className="chip">
          {t({ en: 'sent', uk: 'відправлено' })} <strong className="mono">{state.sent}</strong>
        </span>
        <span className="chip">
          OTP <strong className="mono">{state.otpSent}</strong>
        </span>
        <span className="chip" style={{ color: state.skipped > 0 ? 'var(--tone-warn)' : undefined }}>
          {t({ en: 'skipped (lost)', uk: 'skipped (втрачено)' })} <strong className="mono">{state.skipped}</strong>
        </span>
        <span className="chip" style={{ color: state.duplicates > 0 ? 'var(--c-danger)' : undefined }}>
          {t({ en: 'duplicates', uk: 'дублі' })} <strong className="mono">{state.duplicates}</strong>
        </span>
        {state.pausePressedAt !== null && (
          <span className="chip">
            {t({ en: 'sent after pause', uk: 'відправлено після паузи' })}{' '}
            <strong className="mono">{state.sentAfterPause}</strong> ≤ {cfg.batchSize}
          </span>
        )}
      </div>

      {/* narration / live region */}
      <p ref={liveRef} aria-live="polite" className="muted" style={{ fontSize: '0.8rem', minHeight: '1.2em' }}>
        {state.lastEvent}
      </p>
      <p className="dim" style={{ fontSize: '0.74rem' }}>
        {t({
          en: 'Try: raise OTP to 40/s (Telegram saturates — marketing fully preempted, OTP queue grows). Kill the worker mid-batch under each semantics and compare skipped vs duplicates. Press pause and watch "sent after pause" stay under one batch.',
          uk: 'Спробуйте: підніміть OTP до 40/с (Telegram насичується — маркетинг повністю витіснено, черга OTP росте). Вбийте worker посеред батча за кожної семантики і порівняйте skipped проти дублів. Натисніть паузу і подивіться, як «відправлено після паузи» лишається в межах одного батча.',
        })}
      </p>
    </div>
  );
}
