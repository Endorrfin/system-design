import { modulesBySectionMeta, sectionsMeta, COUNTS } from '../../data/meta';
import { useLang } from '../../i18n/lang';
import { ui } from '../../i18n/ui';
import { useAppState } from '../../lib/appState';
import { hrefModule } from '../../lib/hashRouter';
import { isAuthored } from '../../data/concepts';
import { cx } from '../../lib/utils';

/*
 * Landing (#/map) — the tasks overview. One card per section (the four tasks + context +
 * tooling) with its modules as jump chips. Replaces the database guide's landscape map with a
 * task grid: this guide's landscape IS the four tasks.
 */
export function LandingPage() {
  const { t } = useLang();
  const { levelFilter } = useAppState();

  return (
    <div className="content">
      <header style={{ marginBottom: '1.6rem' }}>
        <h1 style={{ marginBottom: '0.4rem' }}>
          {t({ en: 'System Design — the comprehensive guide', uk: 'System Design — вичерпний гайд' })}
        </h1>
        <p className="muted" style={{ maxWidth: 720 }}>
          {t({
            en: 'Four real tasks from one multi-tenant messaging platform, engineered end to end: mass broadcasting over rate-limited channels (queues), 100% AI quality control (an event log), slot booking under contention (pure ACID), and two searchable years of dialog history (derived stores). Each task walks the same skeleton: requirements → entities → schema → data flow → deep dive → failures & scale → trade-offs.',
            uk: 'Чотири реальні задачі однієї multi-tenant месенджингової платформи, спроєктовані від і до: масові розсилки через канали з лімітами (черги), 100% AI-контроль якості (лог подій), бронювання слотів під конкуренцією (чистий ACID) і два роки історії діалогів із пошуком (похідні сховища). Кожна задача йде тим самим скелетом: вимоги → сутності → схема → потік даних → deep dive → відмови й масштаб → trade-offs.',
          })}
        </p>
        <p className="dim" style={{ fontSize: '0.8rem' }}>
          {COUNTS.sections} {t(ui.sectionsLabel)} · {COUNTS.modules} {t(ui.modulesLabel)} · {COUNTS.sims}{' '}
          {t(ui.simsLabel)}
        </p>
        <a className="btn" href={hrefModule('m3-broadcast-model')}>
          {t(ui.startHere)}: {t({ en: 'Task 1 · Smart Broadcasting', uk: 'Задача 1 · Smart Broadcasting' })} →
        </a>
      </header>

      <div className="mm-grid">
        {sectionsMeta.map((s) => {
          const mods = modulesBySectionMeta(s.id);
          return (
            <section
              key={s.id}
              className="card"
              style={{ borderTop: `3px solid ${s.accent ?? 'var(--accent)'}`, padding: '1rem' }}
            >
              <h2 style={{ fontSize: '1.02rem', margin: '0 0 0.2rem' }}>
                <span style={{ color: s.accent, marginRight: 8 }}>{s.roman}</span>
                {t(s.title)}
              </h2>
              <ul style={{ listStyle: 'none', padding: 0, margin: '0.6rem 0 0' }}>
                {mods.map((m) => {
                  const dim = levelFilter !== 'all' && m.level !== levelFilter;
                  const authored = isAuthored(m.id);
                  return (
                    <li key={m.id} style={{ marginBottom: 6 }}>
                      <a
                        className={cx('side-mod', dim && 'dim-mod')}
                        href={hrefModule(m.id)}
                        style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}
                      >
                        <span className="mono dim">{String(m.num).padStart(2, '0')}</span>
                        <span style={{ flex: 1 }}>
                          {t(m.title)}
                          {m.signature && (
                            <span className="side-star" title="interactive">
                              {' '}★
                            </span>
                          )}
                        </span>
                        {!authored && (
                          <span className="chip" style={{ fontSize: '0.62rem' }}>
                            {t({ en: 'soon', uk: 'скоро' })}
                          </span>
                        )}
                        <span className="side-mod-level" data-level={m.level} aria-hidden="true" />
                      </a>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
