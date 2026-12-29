export type Notebook = {
  id: string;
  title: string;
  description?: string;
  subject?: string;
  createdAt: string;
  updatedAt: string;
  sourceCount: number;
  noteCount: number;
  color?: string;
  pinned?: boolean;
  archived?: boolean;
  /** Example content that ships with the app, not the student's own work. */
  isSample?: boolean;
};

export type Source = {
  id: string;
  notebookId: string;
  title: string;
  type: 'pdf' | 'text' | 'url';
  fileUrl?: string;
  pageCount?: number;
  /** Where the student last stopped reading. */
  lastPage?: number;
  size?: number;
  status: 'uploading' | 'processing' | 'ready' | 'error';
  progress?: number;
  createdAt: string;
  isSample?: boolean;
};

export type NoteOrigin = 'manual' | 'selection' | 'translation' | 'companion';

export type Note = {
  id: string;
  notebookId: string;
  sourceId?: string;
  page?: number;
  title: string;
  /** Plain text, used for search and previews. */
  content: string;
  /** Formatted version written by the editor. */
  html?: string;
  origin?: NoteOrigin;
  createdAt: string;
  updatedAt: string;
  isSample?: boolean;
};

/** A box on a page, as fractions of the page size, so it fits at any zoom. */
export type PageRect = { x: number; y: number; w: number; h: number };

export type AnnotationColor = 'lime' | 'apricot' | 'blue';

export type Annotation = {
  id: string;
  notebookId: string;
  sourceId: string;
  page: number;
  kind: 'highlight' | 'underline' | 'comment' | 'sticky' | 'bookmark';
  color: AnnotationColor;
  rects: PageRect[];
  text: string;
  comment?: string;
  createdAt: string;
};

export type Difficulty = 'beginner' | 'intermediate' | 'advanced';

export type Citation = { page: number; sourceId: string };

/** How a mock answer was made, so the interface can always say so. */
export type AnswerBasis = 'sample' | 'rules' | 'none';

export type Message = {
  id: string;
  notebookId?: string;
  role: 'user' | 'assistant';
  content: string;
  /** The same answer at each level, when one is available. */
  levels?: Record<Difficulty, string>;
  level?: Difficulty;
  basis?: AnswerBasis;
  topicId?: string;
  citations?: Citation[];
  followUps?: string[];
  createdAt: string;
};

export type AIResponse = Pick<Message, 'content' | 'levels' | 'basis' | 'topicId'> & {
  citations: Citation[];
  followUps: string[];
};

export type Deck = {
  id: string;
  notebookId: string;
  title: string;
  tags: string[];
  createdAt: string;
  isSample?: boolean;
};

export type Card = {
  id: string;
  deckId: string;
  front: string;
  back: string;
  /** Spaced repetition step. 0 is new or missed; higher steps wait longer. */
  step: number;
  dueAt: string;
  history: { at: string; known: boolean }[];
  createdAt: string;
};

export type Question = {
  id: string;
  kind: 'choice' | 'boolean' | 'short';
  prompt: string;
  options: string[];
  /** The correct option, or a model answer for short questions. */
  answer: string;
  /** Words a short answer must contain to be marked correct. */
  keywords?: string[];
  explanation: string;
};

export type Quiz = {
  id: string;
  notebookId: string;
  title: string;
  basis: AnswerBasis;
  questions: Question[];
  createdAt: string;
  isSample?: boolean;
};

export type Attempt = {
  id: string;
  quizId: string;
  notebookId: string;
  at: string;
  answers: { questionId: string; given: string; correct: boolean }[];
};

export type ActivityType =
  | 'source_added'
  | 'page_viewed'
  | 'note_created'
  | 'question_asked'
  | 'text_translated'
  | 'card_reviewed'
  | 'quiz_completed'
  | 'diagram_saved'
  | 'listened'
  | 'study_minute';

/** One thing the student did. Progress is worked out from these records. */
export type ActivityEvent = {
  id: string;
  type: ActivityType;
  at: string;
  notebookId: string;
  sourceId?: string;
  page?: number;
  correct?: number;
  total?: number;
};
