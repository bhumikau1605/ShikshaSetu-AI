import { create } from 'zustand';

interface UIState {
  sidebarOpen: boolean;
  mobileDrawerOpen: boolean;
  activePanel: 'reading' | 'notes' | 'visual' | null;
  companionOpen: boolean;
  voiceListening: boolean;
  setSidebarOpen: (open: boolean) => void;
  setMobileDrawerOpen: (open: boolean) => void;
  setActivePanel: (panel: UIState['activePanel']) => void;
  setCompanionOpen: (open: boolean) => void;
  setVoiceListening: (listening: boolean) => void;
  toggleVoice: () => void;
}

export const useUIStore = create<UIState>((set) => ({
  sidebarOpen: true,
  mobileDrawerOpen: false,
  activePanel: null,
  companionOpen: false,
  voiceListening: false,
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setMobileDrawerOpen: (open) => set({ mobileDrawerOpen: open }),
  setActivePanel: (panel) => set({ activePanel: panel }),
  setCompanionOpen: (open) => set({ companionOpen: open }),
  setVoiceListening: (listening) => set({ voiceListening: listening }),
  toggleVoice: () => set((state) => ({ voiceListening: !state.voiceListening })),
}));

export const useProgressStore = create<{
  streak: number;
  totalStudyTime: number;
  topicsCompleted: number;
  setStreak: (streak: number) => void;
  setTotalStudyTime: (time: number) => void;
  setTopicsCompleted: (count: number) => void;
}>()((set) => ({
  streak: 0,
  totalStudyTime: 0,
  topicsCompleted: 0,
  setStreak: (streak) => set({ streak }),
  setTotalStudyTime: (time) => set({ totalStudyTime: time }),
  setTopicsCompleted: (count) => set({ topicsCompleted: count }),
}));
