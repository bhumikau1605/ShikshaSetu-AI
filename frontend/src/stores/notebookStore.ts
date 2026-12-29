import { create } from 'zustand';
import type { Notebook, Source, Note } from '@/types';
import { mockData } from '@/lib/mockData';

interface NotebookState {
  notebooks: Notebook[];
  activeNotebookId: string | null;
  loading: boolean;
  error: string | null;
  setNotebooks: (notebooks: Notebook[]) => void;
  addNotebook: (notebook: Notebook) => void;
  updateNotebook: (id: string, updates: Partial<Notebook>) => void;
  deleteNotebook: (id: string) => void;
  setActiveNotebook: (id: string | null) => void;
  setLoading: (loading: boolean) => void;
  setError: (error: string | null) => void;
}

export const useNotebookStore = create<NotebookState>((set) => ({
  notebooks: [...mockData.notebooks],
  activeNotebookId: null,
  loading: false,
  error: null,
  setNotebooks: (notebooks) => set({ notebooks, loading: false }),
  addNotebook: (notebook) => set((state) => ({ notebooks: [notebook, ...state.notebooks] })),
  updateNotebook: (id, updates) =>
    set((state) => ({
      notebooks: state.notebooks.map((n) => (n.id === id ? { ...n, ...updates } : n)),
    })),
  deleteNotebook: (id) =>
    set((state) => {
      const remaining = state.notebooks.filter((n) => n.id !== id);
      return {
        notebooks: remaining,
        activeNotebookId: state.activeNotebookId === id ? (remaining.length > 0 ? remaining[0].id : null) : state.activeNotebookId,
      };
    }),
  setActiveNotebook: (id) => set({ activeNotebookId: id }),
  setLoading: (loading) => set({ loading }),
  setError: (error) => set({ error }),
}));

interface SourceState {
  sources: Source[];
  addSource: (source: Source) => void;
  updateSource: (id: string, updates: Partial<Source>) => void;
  deleteSource: (id: string) => void;
  setSourceStatus: (id: string, status: Source['status'], progress?: number) => void;
}

export const useSourceStore = create<SourceState>((set) => ({
  sources: [...mockData.sources],
  addSource: (source) => set((state) => ({ sources: [...state.sources, source] })),
  updateSource: (id, updates) =>
    set((state) => ({
      sources: state.sources.map((s) => (s.id === id ? { ...s, ...updates } : s)),
    })),
  deleteSource: (id) =>
    set((state) => ({ sources: state.sources.filter((s) => s.id !== id) })),
  setSourceStatus: (id, status, progress) =>
    set((state) => ({
      sources: state.sources.map((s) =>
        s.id === id ? { ...s, status, progress } : s
      ),
    })),
}));

interface NoteState {
  notes: Note[];
  addNote: (note: Note) => void;
  updateNote: (id: string, updates: Partial<Note>) => void;
  deleteNote: (id: string) => void;
  setNotes: (notes: Note[]) => void;
}

export const useNoteStore = create<NoteState>((set) => ({
  notes: [...mockData.notes],
  addNote: (note) => set((state) => ({ notes: [...state.notes, note] })),
  updateNote: (id, updates) =>
    set((state) => ({
      notes: state.notes.map((n) => (n.id === id ? { ...n, ...updates } : n)),
    })),
  deleteNote: (id) =>
    set((state) => ({ notes: state.notes.filter((n) => n.id !== id) })),
  setNotes: (notes) => set({ notes }),
}));
