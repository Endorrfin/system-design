import type { Localized } from '../data/types';

/**
 * UI chrome strings (bilingual). Technical terms stay English in both languages.
 * Resolve with the `t()` helper from useLang(): t(ui.search).
 */
export const ui = {
  // CHANGED (s1): System Design guide brand.
  brandTitle: { en: 'System Design', uk: 'System Design' },
  brandSubtitle: { en: 'The Comprehensive Guide', uk: 'Вичерпний посібник' },

  search: { en: 'Search', uk: 'Пошук' },
  searchPlaceholder: {
    en: 'Search modules & topics…',
    uk: 'Пошук модулів і тем…',
  },
  searchNoResults: { en: 'No matches', uk: 'Нічого не знайдено' },
  searchHint: { en: 'Type to search', uk: 'Почніть вводити' },

  levelFilter: { en: 'Level', uk: 'Рівень' },
  allLevels: { en: 'All levels', uk: 'Усі рівні' },
  beginner: { en: 'Beginner', uk: 'Beginner' },
  middle: { en: 'Middle', uk: 'Middle' },
  senior: { en: 'Senior', uk: 'Senior' },
  staff: { en: 'Staff', uk: 'Staff' },

  language: { en: 'Language', uk: 'Мова' },
  english: { en: 'English', uk: 'English' },
  ukrainian: { en: 'Українська', uk: 'Українська' },

  theme: { en: 'Theme', uk: 'Тема' },
  themeSystem: { en: 'System', uk: 'Системна' },
  themeDark: { en: 'Dark', uk: 'Темна' },
  themeLight: { en: 'Light', uk: 'Світла' },

  // CHANGED (s1): the landing is the tasks overview; the picker chooses a transport, not a database.
  landscapeMap: { en: 'Overview', uk: 'Огляд' },
  startHere: { en: 'Start here', uk: 'Почати тут' },
  suggestedPath: { en: 'Suggested path', uk: 'Рекомендований шлях' },
  suggestedPathLede: {
    en: 'A guided route through the four design tasks — skip ahead any time.',
    uk: 'Орієнтовний шлях через чотири задачі проєктування — пропускайте вперед будь-коли.',
  },
  mentalModels: { en: 'Mental Models', uk: 'Ментальні моделі' },
  glossary: { en: 'Glossary', uk: 'Глосарій' },
  decide: { en: 'Transport Compass', uk: 'Transport Compass' }, // CHANGED (s7): the general decision tool at #/decide; the task-coupled Picker lives in M13

  onThisPage: { en: 'On this page', uk: 'На цій сторінці' },
  keyPoints: { en: 'Key points', uk: 'Ключові тези' },
  pitfalls: { en: 'Pitfalls & misconceptions', uk: 'Пастки та хибні уявлення' },
  interview: { en: 'Interview questions', uk: 'Питання для співбесіди' },
  seeAlso: { en: 'See also', uk: 'Дивіться також' },
  sources: { en: 'Sources', uk: 'Джерела' },
  mentalModelLabel: { en: 'Mental model', uk: 'Ментальна модель' },
  readMins: { en: 'min read', uk: 'хв читання' },

  prevModule: { en: 'Previous', uk: 'Попередній' },
  nextModule: { en: 'Next', uk: 'Наступний' },
  markKnown: { en: 'Mark as known', uk: 'Позначити як вивчене' },
  known: { en: 'Known', uk: 'Вивчено' },

  comingSoon: { en: 'Content coming in a later session', uk: 'Контент зʼявиться в наступній сесії' },
  stubNote: {
    en: 'This module is part of the navigable skeleton. Its full content is authored in a later session per the roadmap.',
    uk: 'Цей модуль — частина навігаційного каркасу. Його повний зміст буде створено в наступній сесії згідно з планом.',
  },

  showStep: { en: 'Step', uk: 'Крок' },
  play: { en: 'Play', uk: 'Відтворити' },
  pause: { en: 'Pause', uk: 'Пауза' },
  reset: { en: 'Reset', uk: 'Скинути' },
  next: { en: 'Next', uk: 'Далі' },
  back: { en: 'Back', uk: 'Назад' },

  // CHANGED (S21): study tools — search result kinds, Flashcards & Quiz.
  searchKindModule: { en: 'Module', uk: 'Модуль' },
  searchKindTopic: { en: 'Topic', uk: 'Тема' },
  searchKindGlossary: { en: 'Term', uk: 'Термін' },

  flashcards: { en: 'Flashcards', uk: 'Flashcards' },
  flashcardsLede: {
    en: 'Recall it before you flip — then grade yourself. Cards you miss come back this round.',
    uk: 'Пригадайте перед тим, як перевернути — тоді оцініть себе. Картки, які пропустили, повернуться цього кола.',
  },
  deckLabel: { en: 'Deck', uk: 'Колода' },
  deckGlossaryTerms: { en: 'Glossary terms', uk: 'Терміни глосарію' },
  flip: { en: 'Flip', uk: 'Перевернути' },
  shuffle: { en: 'Shuffle', uk: 'Перемішати' },
  restart: { en: 'Restart', uk: 'Спочатку' },
  knewIt: { en: 'Knew it', uk: 'Знав' },
  reviewAgain: { en: 'Review again', uk: 'Повторити' },
  flipHint: { en: 'Space or click to flip · ← → to move', uk: 'Пробіл або клік — перевернути · ← → — рух' },
  cardLabel: { en: 'Card', uk: 'Картка' },
  knownCount: { en: 'known', uk: 'вивчено' },
  deckDone: { en: 'Deck complete', uk: 'Колоду пройдено' },
  deckDoneLede: {
    en: 'You graded every card. Shuffle for another pass, or switch decks.',
    uk: 'Ви оцінили кожну картку. Перемішайте для нового проходу або змініть колоду.',
  },

  quiz: { en: 'Quiz', uk: 'Quiz' },
  quizLede: {
    en: 'One question at a time across the whole guide. Pick an answer to see why it is right.',
    uk: 'По одному питанню з усього посібника. Оберіть відповідь, щоб побачити, чому вона правильна.',
  },
  quizScore: { en: 'Score', uk: 'Рахунок' },
  quizCorrect: { en: 'Correct', uk: 'Правильно' },
  quizIncorrect: { en: 'Not quite', uk: 'Не зовсім' },
  quizOpenModule: { en: 'Open the module', uk: 'Відкрити модуль' },
  quizNext: { en: 'Next question', uk: 'Наступне питання' },
  quizDone: { en: 'Quiz complete', uk: 'Тест завершено' },
  quizYourScore: { en: 'You scored', uk: 'Ваш результат' },
  quizNew: { en: 'New quiz', uk: 'Новий тест' },

  // CHANGED (S24): Interview bank (#/interview) + spaced-repetition Review (#/review).
  interviewBank: { en: 'Interview', uk: 'Співбесіда' },
  interviewLede: {
    en: 'Every interview question from all 14 modules in one place — filter by level, search, and tick off what you have already reviewed.',
    uk: 'Усі питання для співбесіди з 14 модулів в одному місці — фільтруйте за рівнем, шукайте та відмічайте вже опрацьоване.',
  },
  interviewSearch: { en: 'Search questions & answers…', uk: 'Пошук питань і відповідей…' },
  interviewReviewed: { en: 'Reviewed', uk: 'Опрацьовано' },
  interviewMarkReviewed: { en: 'Mark reviewed', uk: 'Позначити опрацьованим' },
  interviewQuestionsLabel: { en: 'questions', uk: 'питань' },
  ofLabel: { en: 'of', uk: 'з' },
  clearFilter: { en: 'Clear filter', uk: 'Скинути фільтр' },

  review: { en: 'Review', uk: 'Повторення' },
  reviewLede: {
    en: 'Spaced repetition across the guide’s decks — grade yourself honestly and the scheduler decides when each card comes back.',
    uk: 'Spaced repetition по колодах посібника — оцінюйте себе чесно, і планувальник вирішить, коли картка повернеться.',
  },
  decksLabel: { en: 'Decks', uk: 'Колоди' },
  deckInterview: { en: 'Interview Q&A', uk: 'Interview Q&A' },
  dueLabel: { en: 'due', uk: 'на повторення' },
  newLabel: { en: 'new', uk: 'нових' },
  laterLabel: { en: 'scheduled later', uk: 'заплановано пізніше' },
  newTodayLeft: { en: 'new left today', uk: 'нових на сьогодні' },
  showAnswer: { en: 'Show answer', uk: 'Показати відповідь' },
  gradeAgain: { en: 'Again', uk: 'Ще раз' },
  gradeHard: { en: 'Hard', uk: 'Важко' },
  gradeGood: { en: 'Good', uk: 'Добре' },
  gradeEasy: { en: 'Easy', uk: 'Легко' },
  nothingDue: { en: 'All caught up', uk: 'Все повторено' },
  nothingDueLede: {
    en: 'No cards are due right now. Come back when the next card is due — or enable another deck.',
    uk: 'Зараз немає карток на повторення. Поверніться, коли настане час наступної картки, — або ввімкніть іншу колоду.',
  },
  newDoneToday: {
    en: 'Daily new-card budget spent — new cards resume tomorrow.',
    uk: 'Денний ліміт нових карток вичерпано — нові продовжаться завтра.',
  },
  nextDueLabel: { en: 'Next card due', uk: 'Наступна картка' },
  reviewKeys: {
    en: 'Space — show answer · 1–4 — grade',
    uk: 'Пробіл — показати відповідь · 1–4 — оцінка',
  },
  reviewDueBadge: { en: 'cards due for review', uk: 'карток на повторення' },

  footerRole: { en: 'Senior Fullstack Engineer', uk: 'Senior Fullstack Engineer' },
  footerCountry: { en: 'Ukraine', uk: 'Україна' },
  // CHANGED (s1): System Design guide tagline.
  footerTagline: {
    en: 'Four real system-design tasks, engineered end to end — queues, logs, ACID and derived stores.',
    uk: 'Чотири реальні задачі system design, спроєктовані від і до — черги, логи, ACID і похідні сховища.',
  },
  builtWith: { en: 'Built with Vite · React · TypeScript', uk: 'Зроблено на Vite · React · TypeScript' },

  modulesLabel: { en: 'modules', uk: 'модулів' },
  sectionsLabel: { en: 'sections', uk: 'розділів' },
  simsLabel: { en: 'signature sims', uk: 'фірмових симуляцій' },
  toggleSidebar: { en: 'Toggle navigation', uk: 'Перемкнути навігацію' },
  skipToContent: { en: 'Skip to content', uk: 'Перейти до вмісту' },
} satisfies Record<string, Localized>;

export type UiKey = keyof typeof ui;
