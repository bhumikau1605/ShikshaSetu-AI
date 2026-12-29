import { useEffect, useMemo, useState } from 'react';
import { cardPassages, documentPassages, findIdeas, notePassages, type Passage } from '@/lib/ideas';
import { useCardStore, useDeckStore } from '@/stores/collections';
import { useNoteStore, useNotebookStore, useSourceStore } from '@/stores/notebookStore';

/** The ideas in every notebook that is not archived. Documents are read when this is first used. */
export function useIdeas() {
  const notebooks = useNotebookStore((state) => state.notebooks);
  const sources = useSourceStore((state) => state.sources);
  const notes = useNoteStore((state) => state.notes);
  const decks = useDeckStore((state) => state.items);
  const cards = useCardStore((state) => state.items);
  const [read, setRead] = useState<Passage[] | null>(null);
  const [unreadable, setUnreadable] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    Promise.allSettled(sources.map(documentPassages)).then((results) => {
      if (!active) return;
      setRead(results.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])));
      setUnreadable(sources.filter((source, i) => {
        const result = results[i];
        return source.type === 'pdf' && (result.status === 'rejected' || result.value.length === 0);
      }).map((source) => source.title));
    });
    return () => {
      active = false;
    };
  }, [sources]);

  const ideas = useMemo(() => {
    if (!read) return [];
    const open = new Set(notebooks.filter((notebook) => !notebook.archived).map((notebook) => notebook.id));
    return findIdeas([...read, ...notePassages(notes), ...cardPassages(cards, decks)].filter((passage) => open.has(passage.notebookId)));
  }, [cards, decks, notebooks, notes, read]);

  return { ideas, loading: !read, unreadable };
}
