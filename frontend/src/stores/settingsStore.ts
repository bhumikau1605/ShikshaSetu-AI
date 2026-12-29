import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LanguageCode } from '@/lib/languages';
import type { Difficulty } from '@/types';

export interface Settings {
  name: string;
  translationLanguage: LanguageCode;
  explanationLevel: Difficulty;
  readingSpeed: number;
  /** Language that documents are read aloud in. */
  readingLanguage: LanguageCode;
  /** Chosen voice for each language, by voice name. */
  voices: Partial<Record<LanguageCode, string>>;
  goals: { pages: number; cards: number; minutes: number };
  showStreaks: boolean;
  largeText: boolean;
  reduceMotion: boolean;
  panelWidth: number;
  /** Whether the sidebar shows names, while browsing and inside a notebook. */
  sidebarOpen: { browse: boolean; notebook: boolean };
  recentSearches: string[];
}

interface SettingsState extends Settings {
  update: (changes: Partial<Settings>) => void;
}

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  translationLanguage: 'kn',
  explanationLevel: 'intermediate',
  readingSpeed: 1,
  readingLanguage: 'en',
  voices: {},
  goals: { pages: 10, cards: 15, minutes: 30 },
  showStreaks: true,
  largeText: false,
  reduceMotion: false,
  panelWidth: 380,
  sidebarOpen: { browse: true, notebook: false },
  recentSearches: [],
};

/** Small preferences live in localStorage. Study data and files live in IndexedDB (see lib/persistence). */
export const useSettingsStore = create<SettingsState>()(
  persist((set) => ({ ...DEFAULT_SETTINGS, update: (changes) => set(changes) }), {
    name: 'shikshasetu-settings',
    version: 1,
  })
);
