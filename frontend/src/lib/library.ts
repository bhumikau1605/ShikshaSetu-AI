import { copySourceFile } from '@/lib/persistence';
import {
  useAnnotationStore, useAttemptStore, useCardStore, useDeckStore, useMessageStore, useQuizStore,
} from '@/stores/collections';
import { newId, type Collection } from '@/stores/createCollection';
import { useNoteStore, useNotebookStore, useSourceStore } from '@/stores/notebookStore';
import { useDiagramStore } from '@/stores/visualLabStore';
import type { StoreApi } from 'zustand';

const removeWhere = <T extends { id: string }>(store: StoreApi<Collection<T>>, test: (item: T) => boolean) => {
  const { items, remove } = store.getState();
  remove(...items.filter(test).map((item) => item.id));
};

export function deleteDeck(id: string) {
  removeWhere(useCardStore, (card) => card.deckId === id);
  useDeckStore.getState().remove(id);
}

export function deleteQuiz(id: string) {
  removeWhere(useAttemptStore, (attempt) => attempt.quizId === id);
  useQuizStore.getState().remove(id);
}

export function deleteSource(id: string) {
  const { sources, deleteSource: remove } = useSourceStore.getState();
  const url = sources.find((source) => source.id === id)?.fileUrl;
  if (url?.startsWith('blob:')) URL.revokeObjectURL(url);
  removeWhere(useAnnotationStore, (item) => item.sourceId === id);
  remove(id);
}

/** Deletes a notebook with everything inside it. */
export function deleteNotebook(id: string) {
  const inside = (item: { notebookId: string }) => item.notebookId === id;
  useSourceStore.getState().sources.filter(inside).forEach((source) => deleteSource(source.id));
  useDeckStore.getState().items.filter(inside).forEach((deck) => deleteDeck(deck.id));
  useQuizStore.getState().items.filter(inside).forEach((quiz) => deleteQuiz(quiz.id));
  removeWhere(useMessageStore, inside);
  removeWhere(useDiagramStore, inside);
  useNoteStore.setState((state) => ({ notes: state.notes.filter((note) => !inside(note)) }));
  useNotebookStore.getState().deleteNotebook(id);
}

/** Copies a notebook with its sources and notes. */
export async function duplicateNotebook(id: string) {
  const original = useNotebookStore.getState().notebooks.find((item) => item.id === id);
  if (!original) return;
  const now = new Date().toISOString();
  const copyId = newId('nb');
  const sourceIds = new Map<string, string>();
  for (const source of useSourceStore.getState().sources.filter((item) => item.notebookId === id)) {
    const sourceId = newId('src');
    sourceIds.set(source.id, sourceId);
    await copySourceFile(source.id, sourceId);
    useSourceStore.getState().addSource({ ...source, id: sourceId, notebookId: copyId, isSample: false });
  }
  for (const note of useNoteStore.getState().notes.filter((item) => item.notebookId === id)) {
    useNoteStore.getState().addNote({ ...note, id: newId('note'), notebookId: copyId, sourceId: sourceIds.get(note.sourceId ?? ''), isSample: false });
  }
  useNotebookStore.getState().addNotebook({
    ...original, id: copyId, title: `${original.title} (copy)`, isSample: false, pinned: false, createdAt: now, updatedAt: now,
  });
}
