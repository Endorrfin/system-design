import { useEffect, useState } from 'react';

/*
 * Tiny hash router (no router lib — CLAUDE.md §2).
 * Routes: #/map · #/m/<moduleId>[/<topicId>] · #/decide · #/mental-models ·
 *         #/glossary[/<term>] · #/flashcards · #/quiz   (last three added S21) ·
 *         #/interview[/<moduleId>] · #/review           (added S24)
 * Hash routing + vite base:'./' = works under any GitHub Pages sub-path.
 */

export type Route =
  | { name: 'map' }
  | { name: 'module'; moduleId: string; topicId?: string }
  | { name: 'decide' }
  | { name: 'mentalModels' }
  | { name: 'glossary'; term?: string } // CHANGED (S21): optional deep-link to a term
  | { name: 'flashcards' } // CHANGED (S21)
  | { name: 'quiz' } // CHANGED (S21)
  | { name: 'interview'; moduleId?: string } // CHANGED (S24): optional one-module pre-filter
  | { name: 'review' }; // CHANGED (S24)

export function parseHash(raw: string): Route {
  const hash = raw.replace(/^#/, '').replace(/^\/+/, '');
  const parts = hash.split('/').filter(Boolean);
  if (parts.length === 0) return { name: 'map' };
  switch (parts[0]) {
    case 'map':
      return { name: 'map' };
    case 'decide':
      return { name: 'decide' };
    case 'mental-models':
      return { name: 'mentalModels' };
    case 'glossary':
      return { name: 'glossary', term: parts[1] ? safeDecode(parts[1]) : undefined };
    case 'flashcards':
      return { name: 'flashcards' };
    case 'quiz':
      return { name: 'quiz' };
    // CHANGED (S24): Interview bank + SRS Review.
    case 'interview':
      return { name: 'interview', moduleId: parts[1] ? safeDecode(parts[1]) : undefined };
    case 'review':
      return { name: 'review' };
    case 'm':
      if (parts[1]) return { name: 'module', moduleId: parts[1], topicId: parts[2] };
      return { name: 'map' };
    default:
      return { name: 'map' };
  }
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

export const hrefMap = () => '#/map';
export const hrefModule = (moduleId: string, topicId?: string) =>
  topicId ? `#/m/${moduleId}/${topicId}` : `#/m/${moduleId}`;
export const hrefDecide = () => '#/decide';
export const hrefMentalModels = () => '#/mental-models';
export const hrefGlossary = (term?: string) =>
  term ? `#/glossary/${encodeURIComponent(term)}` : '#/glossary';
export const hrefFlashcards = () => '#/flashcards';
export const hrefQuiz = () => '#/quiz';
// CHANGED (S24): Interview bank + SRS Review.
export const hrefInterview = (moduleId?: string) =>
  moduleId ? `#/interview/${encodeURIComponent(moduleId)}` : '#/interview';
export const hrefReview = () => '#/review';

export function navigate(href: string): void {
  window.location.hash = href.replace(/^#/, '');
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}
