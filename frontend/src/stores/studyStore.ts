import { create } from 'zustand';

export interface StudySelection {
  text: string;
  notebookId: string;
  sourceId?: string;
  page?: number;
}

export type PanelTab = 'companion' | 'translate';

interface StudyState {
  /** The passage the student is working with. Every feature can pick it up from here. */
  selection: StudySelection | null;
  /** The page open in the reader, used when nothing is selected. */
  openPage: StudySelection | null;
  panelTab: PanelTab;
  panelOpen: boolean;
  /** Set to move the reader to a page. `at` makes repeated jumps to the same page work. */
  jump: { sourceId: string; page: number; at: number } | null;
  setSelection: (selection: StudySelection | null) => void;
  setOpenPage: (page: StudySelection | null) => void;
  openPanel: (tab: PanelTab) => void;
  closePanel: () => void;
  jumpTo: (sourceId: string, page: number) => void;
}

export const useStudyStore = create<StudyState>((set) => ({
  selection: null,
  openPage: null,
  panelTab: 'companion',
  panelOpen: window.matchMedia('(min-width: 1024px)').matches,
  jump: null,
  setSelection: (selection) => set({ selection }),
  setOpenPage: (openPage) => set({ openPage }),
  openPanel: (panelTab) => set({ panelTab, panelOpen: true }),
  closePanel: () => set({ panelOpen: false }),
  jumpTo: (sourceId, page) => set({ jump: { sourceId, page, at: Date.now() } }),
}));
