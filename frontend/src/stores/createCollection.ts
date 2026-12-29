import { create } from 'zustand';

export interface Collection<T extends { id: string }> {
  items: T[];
  add: (...items: T[]) => void;
  update: (id: string, changes: Partial<T>) => void;
  remove: (...ids: string[]) => void;
}

/** A list of saved records. lib/persistence keeps every collection in IndexedDB. */
export const createCollection = <T extends { id: string }>() =>
  create<Collection<T>>((set) => ({
    items: [],
    add: (...items) => set((state) => ({ items: [...state.items, ...items] })),
    update: (id, changes) =>
      set((state) => ({ items: state.items.map((item) => (item.id === id ? { ...item, ...changes } : item)) })),
    remove: (...ids) => set((state) => ({ items: state.items.filter((item) => !ids.includes(item.id)) })),
  }));

export const newId = (prefix: string) => `${prefix}-${crypto.randomUUID()}`;
