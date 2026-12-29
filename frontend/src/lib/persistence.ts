import type { StoreApi } from 'zustand';
import { toast } from '@/components/ui/toaster';
import { sampleCards, sampleDecks, sampleDiagrams, sampleQuizzes } from '@/data/samples';
import { openDatabase, type Database, type StoreName } from '@/lib/db';
import { mockData } from '@/lib/mockData';
import { useActivityStore } from '@/stores/activityStore';
import {
  useAnnotationStore, useAttemptStore, useCardStore, useDeckStore, useMessageStore, useQuizStore,
} from '@/stores/collections';
import type { Collection } from '@/stores/createCollection';
import { useNoteStore, useNotebookStore, useSourceStore } from '@/stores/notebookStore';
import { useDiagramStore } from '@/stores/visualLabStore';
import type { Source } from '@/types';

const OPEN_TIMEOUT_MS = 3000;

let database: Database | null = null;
let warned = false;

function reportSaveFailure(error: unknown) {
  console.error('Could not save to local storage:', error);
  if (warned) return;
  warned = true;
  toast({
    title: 'Changes are not being saved',
    description: 'Your browser storage may be full or blocked. Your work stays until you close this tab.',
  });
}

type Item = { id: string };

interface Synced {
  name: StoreName;
  put: (items: never[]) => void;
  watch: (save: (next: readonly Item[], previous: readonly Item[]) => void) => void;
  samples: readonly Item[];
  /** Changes a record on its way to disk. */
  prepare?: (item: never) => Item;
}

const collection = <T extends Item>(name: StoreName, store: StoreApi<Collection<T>>, samples: readonly T[] = []): Synced => ({
  name,
  samples,
  put: (items) => store.setState({ items } as Partial<Collection<T>>),
  watch: (save) => store.subscribe((s, p) => save(s.items, p.items)),
});

const byTime = (key: 'at' | 'createdAt') => (a: Record<string, string>, b: Record<string, string>) => a[key].localeCompare(b[key]);

const SYNCED: Synced[] = [
  {
    name: 'notebooks', samples: mockData.notebooks,
    put: (notebooks) => useNotebookStore.setState({ notebooks }),
    watch: (save) => useNotebookStore.subscribe((s, p) => save(s.notebooks, p.notebooks)),
  },
  {
    name: 'sources', samples: mockData.sources,
    put: (sources) => useSourceStore.setState({ sources }),
    watch: (save) => useSourceStore.subscribe((s, p) => save(s.sources, p.sources)),
    // Links to uploaded files only live as long as the tab, so they are never written to disk.
    prepare: ({ fileUrl, ...source }: Source) => (fileUrl?.startsWith('blob:') ? source : { ...source, fileUrl }),
  },
  {
    name: 'notes', samples: mockData.notes,
    put: (notes) => useNoteStore.setState({ notes }),
    watch: (save) => useNoteStore.subscribe((s, p) => save(s.notes, p.notes)),
  },
  {
    name: 'activity', samples: [],
    put: (events) => useActivityStore.setState({ events }),
    watch: (save) => useActivityStore.subscribe((s, p) => save(s.events, p.events)),
  },
  collection('diagrams', useDiagramStore, sampleDiagrams),
  collection('annotations', useAnnotationStore),
  collection('messages', useMessageStore),
  collection('decks', useDeckStore, sampleDecks),
  collection('cards', useCardStore, sampleCards),
  collection('quizzes', useQuizStore, sampleQuizzes),
  collection('attempts', useAttemptStore),
];

/** Writes only the records that changed between two versions of a list. */
function saveChanges({ name, prepare }: Synced, next: readonly Item[], previous: readonly Item[]) {
  if (!database || next === previous) return;
  const before = new Map(previous.map((item) => [item.id, item]));
  const tx = database.transaction(name, 'readwrite');
  const writes: Promise<unknown>[] = [];
  for (const item of next) {
    if (before.get(item.id) !== item) writes.push(tx.store.put((prepare ? prepare(item as never) : item) as never));
    before.delete(item.id);
  }
  for (const id of before.keys()) {
    writes.push(tx.store.delete(id));
    if (name === 'sources') database.delete('files', id).catch(reportSaveFailure);
  }
  Promise.all([...writes, tx.done]).catch(reportSaveFailure);
}

async function load(db: Database) {
  if (!(await db.get('meta', 'samples'))) {
    const names: StoreName[] = [...SYNCED.map((item) => item.name), 'meta'];
    const tx = db.transaction(names, 'readwrite');
    for (const { name, samples } of SYNCED) for (const item of samples) void tx.objectStore(name).put(item as never);
    void tx.objectStore('meta').put({ id: 'samples', value: new Date().toISOString() });
    await tx.done;
  }
  const files = new Map((await db.getAll('files')).map((file) => [file.id, URL.createObjectURL(file.blob)]));
  const lists = await Promise.all(SYNCED.map((item) => db.getAll(item.name)));
  return lists.map((list, i) => {
    const { name } = SYNCED[i];
    if (name === 'sources') return (list as Source[]).sort(byTime('createdAt') as never).map((source) => ({ ...source, fileUrl: source.fileUrl ?? files.get(source.id) }));
    if (name === 'activity' || name === 'attempts') return list.sort(byTime('at') as never);
    if (name === 'notebooks' || name === 'diagrams') return list;
    return list.sort(byTime('createdAt') as never);
  });
}

/**
 * Loads saved work into the stores, then keeps it saved.
 * If storage is unavailable the app still runs, with changes kept in memory only.
 */
export async function initPersistence(): Promise<void> {
  try {
    const timeout = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('Local storage did not respond in time.')), OPEN_TIMEOUT_MS);
    });
    const { db, lists } = await Promise.race([
      openDatabase().then(async (opened) => ({ db: opened, lists: await load(opened) })),
      timeout,
    ]);
    SYNCED.forEach((item, i) => item.put(lists[i] as never[]));
    database = db;
    SYNCED.forEach((item) => item.watch((next, previous) => saveChanges(item, next, previous)));
  } catch (error) {
    SYNCED.forEach((item) => item.put([...item.samples] as never[]));
    // The message area mounts with the app, so wait for it before showing the message.
    setTimeout(() => reportSaveFailure(error), 500);
  }
}

/** Keeps an uploaded document so it is still readable after a refresh. */
export async function saveSourceFile(sourceId: string, blob: Blob): Promise<boolean> {
  if (!database) return false;
  try {
    await database.put('files', { id: sourceId, blob });
    void navigator.storage?.persist?.();
    return true;
  } catch (error) {
    console.error('Could not save the uploaded file:', error);
    return false;
  }
}

export const copySourceFile = async (fromId: string, toId: string) => {
  const file = await database?.get('files', fromId);
  return file ? saveSourceFile(toId, file.blob) : false;
};

/** Removes everything saved in this browser and starts again with the sample notebooks. */
export async function resetEverything() {
  database?.close();
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase('shikshasetu');
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });
  localStorage.removeItem('shikshasetu-settings');
  window.location.assign(import.meta.env.BASE_URL);
}
