// CHANGED (s1): System Design guide shell — route-level lazy loading (LandingPage, ModulePage,
// GlossaryPage, MentalModelsPage). TopBar/Sidebar/Footer stay eager so nav and search are instant.
// Study-tool routes (flashcards/quiz/interview/review) and the Transport Picker render ComingSoon
// until their sessions land (see CLAUDE.md §13 roadmap).
import { Suspense, lazy, useEffect, useRef } from 'react';
import { Footer } from './components/layout/Footer';
import { ProgressBar } from './components/layout/ProgressBar';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { ComingSoon } from './components/pages/ComingSoon';
import { useLang } from './i18n/lang';
import { ui } from './i18n/ui';
import { useRoute } from './lib/hashRouter';

const LandingPage      = lazy(() => import('./components/pages/LandingPage').then(m => ({ default: m.LandingPage })));
const ModulePage       = lazy(() => import('./components/module/ModulePage').then(m => ({ default: m.ModulePage })));
const GlossaryPage     = lazy(() => import('./components/pages/GlossaryPage').then(m => ({ default: m.GlossaryPage })));
const MentalModelsPage = lazy(() => import('./components/pages/MentalModelsPage').then(m => ({ default: m.MentalModelsPage })));

export function App() {
  const route = useRoute();
  const { t } = useLang();
  const firstRender = useRef(true);

  // A11y: move focus to the main landmark on route change (not initial load) so keyboard
  // and screen-reader users land on the new page's content instead of staying on the previous link.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    document.getElementById('main')?.focus();
  }, [route]);

  // Print: expand collapsed interview <details> for printing, then restore.
  useEffect(() => {
    const expand = () =>
      document.querySelectorAll('details:not([open])').forEach((d) => {
        d.setAttribute('open', '');
        d.setAttribute('data-print-open', '');
      });
    const restore = () =>
      document.querySelectorAll('details[data-print-open]').forEach((d) => {
        d.removeAttribute('open');
        d.removeAttribute('data-print-open');
      });
    window.addEventListener('beforeprint', expand);
    window.addEventListener('afterprint', restore);
    return () => {
      window.removeEventListener('beforeprint', expand);
      window.removeEventListener('afterprint', restore);
    };
  }, []);

  return (
    <div className="app">
      <a
        className="skip-link"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          const el = document.getElementById('main');
          el?.focus();
          el?.scrollIntoView();
        }}
      >
        {t(ui.skipToContent)}
      </a>
      <ProgressBar />
      <TopBar />
      <div className="app-body">
        <Sidebar />
        <main className="main-col" id="main" tabIndex={-1}>
          {/* Single Suspense covers all lazy route pages */}
          <Suspense fallback={<div className="content" style={{ padding: '2rem', color: 'var(--tx3)' }}>Loading…</div>}>
            {route.name === 'map' && <LandingPage />}
            {route.name === 'module' && (
              <ModulePage moduleId={route.moduleId} topicId={route.topicId} />
            )}
            {route.name === 'mentalModels' && <MentalModelsPage />}
            {route.name === 'glossary' && <GlossaryPage term={route.term} />}
            {route.name === 'decide' && (
              <div className="content">
                <h1>{t(ui.decide)}</h1>
                <p className="muted">
                  {t({
                    en: 'Requirements first, transport second. The picker will rank BullMQ / RabbitMQ / Kafka / plain PG+Redis for your workload — it ships with Section VI.',
                    uk: 'Спершу вимоги, потім транспорт. Picker ранжуватиме BullMQ / RabbitMQ / Kafka / чистий PG+Redis під ваш workload — зʼявиться разом із секцією VI.',
                  })}
                </p>
                <ComingSoon />
              </div>
            )}
            {(route.name === 'flashcards' ||
              route.name === 'quiz' ||
              route.name === 'interview' ||
              route.name === 'review') && (
              <div className="content">
                <ComingSoon />
              </div>
            )}
          </Suspense>
          <Footer />
        </main>
      </div>
    </div>
  );
}
