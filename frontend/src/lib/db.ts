import { openDB, type IDBPDatabase } from 'idb';
import type { LabDiagram } from '@/stores/visualLabStore';
import type { ActivityEvent, Annotation, Attempt, Card, Deck, Message, Note, Notebook, Quiz, Source } from '@/types';

interface Records {
  notebooks: Notebook;
  sources: Source;
  notes: Note;
  diagrams: LabDiagram;
  annotations: Annotation;
  messages: Message & { notebookId: string };
  decks: Deck;
  cards: Card;
  quizzes: Quiz;
  attempts: Attempt;
  activity: ActivityEvent;
  /** Uploaded documents, keyed by source id. */
  files: { id: string; blob: Blob };
  meta: { id: string; value: string };
}

type Schema = { [K in keyof Records]: { key: string; value: Records[K] } };

export type StoreName = keyof Records;
export type Database = IDBPDatabase<Schema>;

/** Raise DB_VERSION and add names here when a feature needs a new store. */
const DB_VERSION = 2;
const STORES: StoreName[] = [
  'notebooks', 'sources', 'notes', 'diagrams', 'annotations', 'messages',
  'decks', 'cards', 'quizzes', 'attempts', 'activity', 'files', 'meta',
];

export const openDatabase = (): Promise<Database> =>
  openDB<Schema>('shikshasetu', DB_VERSION, {
    upgrade(db) {
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
      }
    },
  });
