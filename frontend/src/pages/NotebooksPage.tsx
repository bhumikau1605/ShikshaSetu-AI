import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Archive, Plus } from 'lucide-react';
import { EditNotebookDialog } from '@/components/notebooks/EditNotebookDialog';
import { NotebookCard } from '@/components/notebooks/NotebookCard';
import { Input } from '@/components/ui/input';
import { Segmented } from '@/components/ui/segmented';
import { deleteNotebook } from '@/lib/library';
import { spring } from '@/lib/motion';
import { useNoteStore, useNotebookStore, useSourceStore } from '@/stores/notebookStore';
import { useUIStore } from '@/stores/uiStore';
import type { Notebook } from '@/types';

type Sort = 'recent' | 'name' | 'fullest';
const SORTS: { value: Sort; label: string }[] = [
  { value: 'recent', label: 'Recent' },
  { value: 'name', label: 'A to Z' },
  { value: 'fullest', label: 'Fullest' },
];

const countFor = (items: { notebookId: string }[], id: string) => items.filter((item) => item.notebookId === id).length;

export function NotebooksPage() {
  const notebooks = useNotebookStore((state) => state.notebooks);
  const sources = useSourceStore((state) => state.sources);
  const notes = useNoteStore((state) => state.notes);
  const setCreateNotebookOpen = useUIStore((state) => state.setCreateNotebookOpen);
  const confirm = useUIStore((state) => state.confirm);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('recent');
  const [archive, setArchive] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);

  const fullness = (id: string) => countFor(sources, id) + countFor(notes, id);
  const shown = notebooks
    .filter((item) => Boolean(item.archived) === archive)
    .filter((item) => `${item.title} ${item.subject ?? ''} ${item.description ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      if (sort === 'name') return a.title.localeCompare(b.title);
      if (sort === 'fullest') return fullness(b.id) - fullness(a.id);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  const archivedCount = notebooks.filter((item) => item.archived).length;
  const editingNotebook = notebooks.find((item) => item.id === editing);

  const askDelete = (notebook: Notebook) =>
    confirm({
      title: `Delete “${notebook.title}”?`,
      description: 'Its sources, notes, flashcards, quizzes and diagrams will be removed too. This cannot be undone.',
      action: 'Delete notebook',
      onConfirm: () => deleteNotebook(notebook.id),
    });

  return (
    <div className="mx-auto max-w-[1360px] space-y-10 px-5 py-10 sm:px-10">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div>
          <h1 className="text-[clamp(40px,5vw,64px)] leading-none tracking-[-0.02em]">{archive ? 'Archive' : 'My Notebooks'}</h1>
          <p className="mt-3 text-ink-soft">{archive ? 'Out of the way, but nothing is lost.' : 'Drop a PDF on any cover to add it.'}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Input aria-label="Filter notebooks" placeholder="Filter by name or subject" value={query} onChange={(event) => setQuery(event.target.value)} className="h-11 w-56 bg-white" />
          <Segmented label="Sort notebooks" value={sort} options={SORTS} onChange={setSort} />
          {(archivedCount > 0 || archive) && (
            <button type="button" aria-pressed={archive} onClick={() => setArchive(!archive)} className="flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-500 transition hover:bg-paper-soft hover:text-ink">
              <Archive className="h-4 w-4" /> {archive ? 'Back to notebooks' : `Archive (${archivedCount})`}
            </button>
          )}
        </div>
      </div>

      <motion.div layout className="grid grid-cols-[repeat(auto-fill,minmax(230px,1fr))] gap-x-7 gap-y-9">
        <AnimatePresence mode="popLayout">
          {shown.map((notebook, index) => (
            <motion.div key={notebook.id} layout initial={{ opacity: 0, y: 40, rotate: -2 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0, scale: 0.85 }} transition={{ ...spring, delay: Math.min(index * 0.05, 0.3) }}>
              <NotebookCard
                notebook={{ ...notebook, sourceCount: countFor(sources, notebook.id), noteCount: countFor(notes, notebook.id) }}
                onDelete={() => askDelete(notebook)}
                onEdit={() => setEditing(notebook.id)}
              />
            </motion.div>
          ))}
        </AnimatePresence>
        {!archive && (
          <motion.button layout type="button" onClick={() => setCreateNotebookOpen(true)} whileHover={{ y: -6 }} whileTap={{ scale: 0.98 }} className="group flex h-[300px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-slate-300 font-semibold text-slate-500 transition-colors hover:border-cobalt hover:bg-cobalt-soft hover:text-cobalt">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white transition-transform duration-300 group-hover:rotate-90"><Plus className="h-6 w-6" /></span>
            {notebooks.length ? 'New notebook' : 'Start your first notebook'}
          </motion.button>
        )}
      </motion.div>
      {shown.length === 0 && (query || archive) && <p className="text-slate-500">{query ? `No notebook matches “${query}”.` : 'Nothing is archived.'}</p>}
      {editingNotebook && <EditNotebookDialog notebook={editingNotebook} onClose={() => setEditing(null)} />}
    </div>
  );
}
