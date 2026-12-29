import { toast } from '@/components/ui/toaster';
import type { LanguageCode } from '@/lib/languages';
import { aiService, type StudyAction } from '@/services/ai';
import { useActivityStore } from '@/stores/activityStore';
import { useCardStore, useDeckStore, useMessageStore, useQuizStore } from '@/stores/collections';
import { newId } from '@/stores/createCollection';
import { useNoteStore, useNotebookStore, useSourceStore } from '@/stores/notebookStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSpeechStore } from '@/stores/speechStore';
import { useStudyStore, type StudySelection } from '@/stores/studyStore';
import { useDiagramStore } from '@/stores/visualLabStore';
import type { Note, NoteOrigin } from '@/types';

/**
 * What a student can do with a passage. The selection toolbar, the study panel and voice
 * commands all call these, so each action behaves the same wherever it starts.
 */

const record = useActivityStore.getState().record;
const shorten = (text: string, length = 60) => (text.length > length ? `${text.slice(0, length).trimEnd()}…` : text);

/** The selected passage, or the page that is open in the reader. */
export function currentPassage(): StudySelection | null {
  const { selection, openPage } = useStudyStore.getState();
  return selection ?? openPage;
}

const ACTION_LABELS: Record<Exclude<StudyAction, 'ask'>, string> = {
  explain: 'Explain', simplify: 'Simplify', summarise: 'Summarise', example: 'Give an example of',
};

export async function askCompanion(notebookId: string, action: StudyAction, question = '', passage = currentPassage()) {
  const relevant = passage?.notebookId === notebookId ? passage : null;
  const content = action === 'ask' ? question.trim() : `${ACTION_LABELS[action]}: “${shorten(relevant?.text ?? '', 160)}”`;
  if (action === 'ask' ? !content : !relevant) {
    toast({ title: 'Select some text first', description: 'Open a document and select the passage you want to work with.' });
    return;
  }
  useStudyStore.getState().openPanel('companion');
  const messages = useMessageStore.getState();
  messages.add({ id: newId('msg'), notebookId, role: 'user', content, createdAt: new Date().toISOString() });
  record({ type: 'question_asked', notebookId, sourceId: relevant?.sourceId, page: relevant?.page });
  const answer = await aiService.answer(action, question, {
    passage: relevant?.text,
    sourceId: relevant?.sourceId,
    page: relevant?.page,
    sourceIds: useSourceStore.getState().sources.filter((source) => source.notebookId === notebookId).map((source) => source.id),
  });
  messages.add({
    ...answer,
    id: newId('msg'),
    notebookId,
    role: 'assistant',
    level: answer.levels ? useSettingsStore.getState().explanationLevel : undefined,
    createdAt: new Date().toISOString(),
  });
}

export function saveNote(
  notebookId: string,
  content: string,
  details: { title?: string; origin?: NoteOrigin; sourceId?: string; page?: number; html?: string; silent?: boolean } = {}
): Note {
  const now = new Date().toISOString();
  const note: Note = {
    id: newId('note'),
    notebookId,
    title: details.title ?? shorten(content),
    content,
    html: details.html,
    origin: details.origin ?? 'manual',
    sourceId: details.sourceId,
    page: details.page,
    createdAt: now,
    updatedAt: now,
  };
  useNoteStore.getState().addNote(note);
  useNotebookStore.getState().updateNotebook(notebookId, { updatedAt: now });
  record({ type: 'note_created', notebookId, sourceId: details.sourceId });
  if (!details.silent) toast({ title: 'Saved to notes', description: note.title });
  return note;
}

const nothingToUse = () => {
  toast({ title: 'Nothing to work with yet', description: 'Select a longer passage, or open a page that has text.' });
  return null;
};

/** Creates a deck and returns the address to study it. */
export async function createFlashcards(notebookId: string, text: string): Promise<string | null> {
  const { title, items } = await aiService.flashcards(text);
  if (!items.length) return nothingToUse();
  const now = new Date().toISOString();
  const deckId = newId('deck');
  useDeckStore.getState().add({ id: deckId, notebookId, title, tags: [], createdAt: now });
  useCardStore.getState().add(
    ...items.map(([front, back]) => ({ id: newId('card'), deckId, front, back, step: 0, dueAt: now, history: [], createdAt: now }))
  );
  toast({ title: 'Flashcards ready', description: `${items.length} cards in “${title}”.` });
  return `/notebooks/${notebookId}/flashcards?deck=${deckId}`;
}

export async function createQuiz(notebookId: string, text: string): Promise<string | null> {
  const { title, items, basis } = await aiService.quiz(text);
  if (!items.length) return nothingToUse();
  const id = newId('quiz');
  useQuizStore.getState().add({ id, notebookId, title, basis, questions: items, createdAt: new Date().toISOString() });
  toast({ title: 'Quiz ready', description: `${items.length} questions on “${title}”.` });
  return `/notebooks/${notebookId}/practice?quiz=${id}`;
}

export async function createDiagram(notebookId: string, text: string): Promise<string | null> {
  const { basis, ...diagram } = await aiService.diagram(text);
  if (diagram.nodes.length < 2) return nothingToUse();
  const id = newId('diagram');
  useDiagramStore.getState().add({ ...diagram, id, notebookId, updatedAt: new Date().toISOString() });
  record({ type: 'diagram_saved', notebookId });
  toast({ title: 'Diagram ready', description: basis === 'sample' ? 'A prepared sample. Every part can be edited.' : 'Built from the key terms in your text. Every part can be edited.' });
  return `/notebooks/${notebookId}/visualizer?diagram=${id}`;
}

export function readPassage(text: string, title: string, language: LanguageCode = 'en') {
  const passages = text.split(/\n{2,}/).map((part, i) => ({ key: `text:${i}`, text: part }));
  useSpeechStore.getState().play(passages, { title, language });
  const notebookId = currentPassage()?.notebookId;
  if (notebookId && useSpeechStore.getState().status !== 'idle') record({ type: 'listened', notebookId });
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast({ title: 'Copied' });
  } catch {
    toast({ title: 'Copying is blocked', description: 'Select the text and press Ctrl+C instead.' });
  }
}
