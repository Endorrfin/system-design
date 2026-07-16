import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import {
  DEFAULT_CONFIG,
  addQcMember,
  createState,
  groupCommittedTotal,
  groupLag,
  idleMembers,
  removeQcMember,
  startReplay,
  step,
} from '../../lib/consumerGroups';
import type { Config, Group, State } from '../../lib/consumerGroups';

/*
 * ★ Consumer-groups simulator (M7). UI over the pure engine in lib/consumerGroups.ts:
 * one keyed topic (dialog.events, 3 partitions) read by several groups. Key → partition → order;
 * fan-out ACROSS groups (qc-live + archive both see 100%); competition WITHIN a group (add members,
 * watch the rebalance split partitions and a 4th sit idle); lag & replay (start a qc-replay group
 * that drains a huge backlog to zero while live stays untouched).
 * Play/pause/step + prefers-reduced-motion fallback (Step only) + ARIA live region.
 */

const MEMBER_LETTER = ['A', 'B', 'C', 'D', 'E'];
const GROUP_COLOR: Record<string, string> = {
  'qc-live': 'var(--accent)',
  archive: 'var(--c-commit)',
  'qc-replay': 'var(--c-storage)',
};

function PartitionRow({ p, state }: { p: number; state: State }) {
  const end = state.end[p];
  const max = Math.max(1, ...state.end);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
      <span className="mono" style={{ fontSize: '0.74rem', color: 'var(--c-dist)', width: 24 }}>
        P{p}
      </span>
      <div
        role="img"
        aria-label={`partition ${p}: ${end} events`}
        style={{ flex: 1, height: 12, borderRadius: 6, background: 'var(--surface)', border: '1px solid var(--line)', overflow: 'hidden' }}
      >
        <div style={{ width: `${(end / max) * 100}%`, height: '100%', background: 'var(--c-dist)', transition: 'width 200ms' }} />
      </div>
      <span className="mono dim" style={{ fontSize: '0.72rem', width: 64, textAlign: 'right' }}>
        end={end}
      </span>
    </div>
  );
}

function GroupCard({ g, state, cfg }: { g: Group; state: State; cfg: Config }) {
  const { t } = useLang();
  const color = GROUP_COLOR[g.id] ?? 'var(--tx2)';
  const lag = groupLag(g, state);
  const idle = idleMembers(g, cfg);
  const ownership = g.owner.map((m, p) => `P${p}→${MEMBER_LETTER[m]}`).join(' · ');
  return (
    <div style={{ border: '1px solid var(--line)', borderRadius: 'var(--r-md)', padding: '8px 10px', marginBottom: 8, background: 'var(--surface)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
        <span className="mono" style={{ fontSize: '0.8rem', color, fontWeight: 700 }}>
          {g.id}
          {g.kind === 'replay' && <span className="dim" style={{ fontWeight: 400 }}> · {t({ en: 'from earliest', uk: 'з earliest' })}</span>}
        </span>
        <span style={{ fontSize: '0.72rem' }}>
          <span className="dim">{t({ en: 'lag', uk: 'lag' })} </span>
          <strong className="mono" style={{ color: lag > 0 ? 'var(--tone-warn)' : 'var(--c-commit)' }}>{lag}</strong>
          <span className="dim"> · {t({ en: 'read', uk: 'прочитано' })} </span>
          <strong className="mono">{groupCommittedTotal(g)}</strong>
        </span>
      </div>
      <div className="dim" style={{ fontSize: '0.7rem', marginTop: 4 }}>
        {g.members === 1
          ? t({ en: '1 member · owns all partitions', uk: '1 member · володіє всіма партиціями' })
          : `${g.members} ${t({ en: 'members', uk: 'members' })} · ${ownership}`}
        {idle > 0 && (
          <strong style={{ color: 'var(--c-danger)' }}> · {MEMBER_LETTER[g.members - 1]} {t({ en: 'idle', uk: 'простоює' })}</strong>
        )}
      </div>
      {/* per-partition committed vs lag */}
      <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
        {g.committed.map((c, p) => {
          const end = state.end[p];
          const pct = end === 0 ? 0 : (c / end) * 100;
          return (
            <div key={p} style={{ flex: 1, height: 8, borderRadius: 4, background: 'var(--s2)', overflow: 'hidden' }} title={`P${p}: ${c}/${end}`}>
              <div style={{ width: `${pct}%`, height: '100%', background: color, transition: 'width 200ms' }} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ConsumerGroupsSim() {
  const { t } = useLang();
  const [producePerTick, setProducePerTick] = useState(DEFAULT_CONFIG.producePerTick);
  const [playing, setPlaying] = useState(false);
  const [reduced, setReduced] = useState(false);
  const liveRef = useRef<HTMLParagraphElement>(null);

  const cfg: Config = useMemo(() => ({ ...DEFAULT_CONFIG, producePerTick }), [producePerTick]);
  const [state, setState] = useState<State>(() => createState(cfg));

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  // Autoplay (2 ticks/s). Reduced motion → Step-only.
  useEffect(() => {
    if (!playing || reduced) return;
    const id = window.setInterval(() => setState((s) => step(s, cfg)), 500);
    return () => window.clearInterval(id);
  }, [playing, reduced, cfg]);

  // Changing the produce rate restarts the scenario (determinism over surprise).
  useEffect(() => {
    setPlaying(false);
    setState(createState(cfg));
  }, [cfg]);

  const doStep = useCallback(() => setState((s) => step(s, cfg)), [cfg]);
  const doReset = useCallback(() => {
    setPlaying(false);
    setState(createState(cfg));
  }, [cfg]);

  const qc = state.groups.find((g) => g.id === 'qc-live')!;
  const hasReplay = state.groups.some((g) => g.id === 'qc-replay');
  const capacity = qc.members * cfg.memberRate;
  const keeping = capacity >= cfg.producePerTick;

  return (
    <div className="sim" aria-label="Consumer groups simulator">
      {/* controls */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        {!reduced && (
          <button className="btn" onClick={() => setPlaying((p) => !p)}>
            {playing ? `⏸ ${t(ui.pause)}` : `▶ ${t(ui.play)}`}
          </button>
        )}
        <button className="btn" onClick={doStep}>
          {t(ui.showStep)} +1s
        </button>
        <button className="btn" onClick={doReset}>
          {t(ui.reset)}
        </button>
        <span style={{ width: 12 }} />
        <button className="btn" onClick={() => setState((s) => addQcMember(s, cfg))} disabled={qc.members >= cfg.maxQcMembers}>
          ＋ {t({ en: 'Add QC member', uk: 'Додати члена QC' })}
        </button>
        <button className="btn" onClick={() => setState((s) => removeQcMember(s, cfg))} disabled={qc.members <= 1}>
          − {t({ en: 'Remove QC member', uk: 'Прибрати члена QC' })}
        </button>
        <button className="btn" onClick={() => setState((s) => startReplay(s, cfg))} disabled={hasReplay}>
          ⏪ {t({ en: 'Start replay group', uk: 'Запустити replay-групу' })}
        </button>
      </div>

      {/* produce-rate knob */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', marginBottom: 14 }}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.78rem' }} className="dim">
          {t({ en: 'Produce rate', uk: 'Темп продюсера' })}: {producePerTick}/s
          <input
            type="range"
            min={2}
            max={12}
            value={producePerTick}
            onChange={(e) => setProducePerTick(Number(e.target.value))}
            aria-label="events produced per second"
          />
        </label>
        <span className="mono" style={{ fontSize: '0.74rem' }}>
          t={state.tick}s · {t({ en: 'produced', uk: 'вироблено' })} {state.produced}
        </span>
        <span className="chip" style={{ color: keeping ? 'var(--c-commit)' : 'var(--tone-warn)' }}>
          qc-live {capacity}/s {keeping ? '≥' : '<'} {cfg.producePerTick}/s{' '}
          {keeping ? t({ en: 'keeping up', uk: 'встигає' }) : t({ en: 'falling behind', uk: 'відстає' })}
        </span>
      </div>

      {/* the log: 3 partitions */}
      <div style={{ marginBottom: 12 }}>
        <div className="dim" style={{ fontSize: '0.74rem', marginBottom: 6 }}>
          <span className="mono" style={{ color: 'var(--c-dist)' }}>dialog.events</span> ·{' '}
          {t({ en: 'key = dialogId → partition = key % 3 (order held per partition)', uk: 'key = dialogId → partition = key % 3 (порядок тримається на партицію)' })}
        </div>
        {[0, 1, 2].map((p) => (
          <PartitionRow key={p} p={p} state={state} />
        ))}
      </div>

      {/* the groups */}
      <div style={{ marginBottom: 8 }}>
        <div className="dim" style={{ fontSize: '0.74rem', marginBottom: 6 }}>
          {t({ en: 'Consumer groups — each keeps its own offsets (fan-out across; competition within):', uk: 'Consumer groups — кожна тримає власні offsets (fan-out між; конкуренція всередині):' })}
        </div>
        {state.groups.map((g) => (
          <GroupCard key={g.id} g={g} state={state} cfg={cfg} />
        ))}
      </div>

      {/* narration / live region */}
      <p ref={liveRef} aria-live="polite" className="muted" style={{ fontSize: '0.8rem', minHeight: '1.2em' }}>
        {state.lastEvent}
      </p>
      <p className="dim" style={{ fontSize: '0.74rem' }}>
        {t({
          en: 'Try: with qc-live behind, add members one at a time — throughput rises until the 4th sits idle (only 3 partitions). Then Start replay: qc-replay reads from earliest and drains a huge lag to zero while qc-live keeps scoring live — two bookmarks in one log.',
          uk: 'Спробуйте: поки qc-live відстає, додавайте членів по одному — throughput росте, доки 4-й не почне простоювати (лише 3 партиції). Тоді Запустіть replay: qc-replay читає з earliest і стікає величезний lag до нуля, поки qc-live оцінює live — дві закладки в одному лозі.',
        })}
      </p>
    </div>
  );
}
