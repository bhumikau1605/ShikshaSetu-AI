import { create } from 'zustand';
import type { ActivityEvent } from '@/types';

interface ActivityState {
  /** Things the student actually did, oldest first. Sample data never goes in here. */
  events: ActivityEvent[];
  record: (event: Omit<ActivityEvent, 'id' | 'at'>) => void;
}

export const useActivityStore = create<ActivityState>((set) => ({
  events: [],
  record: (event) =>
    set((state) => ({
      events: [...state.events, { ...event, id: crypto.randomUUID(), at: new Date().toISOString() }],
    })),
}));
