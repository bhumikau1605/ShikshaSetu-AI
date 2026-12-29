import { create } from 'zustand';

export interface Confirmation {
  title: string;
  description: string;
  action: string;
  onConfirm: () => void;
}

interface UIState {
  sidebarOpen: boolean;
  mobileDrawerOpen: boolean;
  activePanel: 'reading' | 'notes' | 'visual' | null;
  companionOpen: boolean;
  voiceListening: boolean;
  searchOpen: boolean;
  createNotebookOpen: boolean;
  voiceOpen: boolean;
  confirmation: Confirmation | null;
  setSidebarOpen: (open: boolean) => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setActivePanel: (panel: UIState['activePanel']) => void;
  setCompanionOpen: (open: boolean) => void;
  setVoiceListening: (listening: boolean) => void;
  toggleVoice: () => void;
  setSearchOpen: (open: boolean) => void;
  setCreateNotebookOpen: (open: boolean) => void;
  setVoiceOpen: (open: boolean) => void;
  /** Asks before something that cannot be undone. */
  confirm: (confirmation: Confirmation | null) => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarOpen: true,
  mobileDrawerOpen: false,
  activePanel: null,
  companionOpen: false,
  voiceListening: false,
  searchOpen: false,
  createNotebookOpen: false,
  voiceOpen: false,
  confirmation: null,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),
  setActivePanel: (panel) => set({ activePanel: panel }),
  setCompanionOpen: (open) => set({ companionOpen: open }),
  setVoiceListening: (listening) => set({ voiceListening: listening }),
  toggleVoice: () => set((state) => ({ voiceListening: !state.voiceListening })),
  setSearchOpen: (open) => set({ searchOpen: open }),
  setCreateNotebookOpen: (open) => set({ createNotebookOpen: open }),
  setVoiceOpen: (open) => set({ voiceOpen: open }),
  confirm: (confirmation) => set({ confirmation }),
}));
