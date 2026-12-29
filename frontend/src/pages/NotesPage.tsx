import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Languages, MessageCircle, NotebookPen, Plus, Quote, Search } from 'lucide-react';
import { useLocation, useParams } from 'react-router-dom';
import { NoteEditor } from '@/components/notes/NoteEditor';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { toast } from '@/components/ui/toaster';
import { spring } from '@/lib/motion';
import { saveNote } from '@/lib/studyActions';
import { cn, formatRelative } from '@/lib/utils';
import { useNoteStore, useNotebookStore } from '@/stores/notebookStore';
import type { NoteOrigin } from '@/types';

const ORIGIN_ICONS = { selection: Quote, translation: Languages, companion: MessageCircle, manual: NotebookPen } satisfies Record<NoteOrigin, unknown>;

/** All notes, or the notes of one notebook when it opens inside a workspace. */
export function NotesPage() {
  const { id: notebookId } = useParams();
  const location = useLocation();
  const notes = useNoteStore((state) => state.notes);
  const addNote = useNoteStore((state) => state.addNote);
  const deleteNote = useNoteStore((state) => state.deleteNote);
  const notebooks = useNotebookStore((state) => state.notebooks);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return notes
      .filter((note) => !notebookId || note.notebookId === notebookId)
      .filter((note) => words.every((word) => `${note.title} ${note.content}`.toLowerCase().includes(word)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [notebookId, notes, query]);
  const selected = notes.find((note) => note.id === selectedId);

  // Search can open a particular note.
  useEffect(() => {
    const wanted = (location.state as { noteId?: string } | null)?.noteId;
    if (wanted) setSelectedId(wanted);
  }, [location.state]);

  const create = () => {
    const target = notebookId ?? selected?.notebookId ?? notebooks[0]?.id;
    if (!target) return toast({ title: 'Create a notebook first', description: 'Every note belongs to a notebook.' });
    setQuery('');
    setSelectedId(saveNote(target, '', { title: 'Untitled note', silent: true }).id);
  };
  const remove = () => {
    if (!selected) return;
    deleteNote(selected.id);
    setSelectedId(null);
    toast({
      title: 'Note deleted',
      action: <button type="button" className="font-semibold text-lime underline" onClick={() => { addNote(selected); setSelectedId(selected.id); }}>Undo</button>,
    });
  };

  return (
    <div className={cn('flex', notebookId ? 'h-full' : 'h-[calc(100dvh-var(--shell-top,0px))]')}>
      <section aria-label="Notes" className={cn('flex w-full shrink-0 flex-col border-r border-border md:w-[290px]', selected && 'hidden md:flex')}>
        <div className="flex items-center justify-between px-5 pb-3 pt-5">
          <h1 className="text-[32px]">Notes</h1>
          <Button size="icon" aria-label="New note" title="New note" onClick={create}><Plus className="h-5 w-5" /></Button>
        </div>
        <label className="mx-4 mb-3 flex h-11 items-center gap-2 rounded-xl bg-white px-3 shadow-[0_0_0_1px_var(--color-border)] focus-within:shadow-[0_0_0_2px_var(--color-cobalt)]">
          <Search className="h-4 w-4 text-slate-400" />
          <input aria-label="Search notes" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search notes" className="w-full bg-transparent outline-none" />
        </label>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-6">
          <AnimatePresence initial={false}>
            {shown.map((note) => {
              const Icon = ORIGIN_ICONS[note.origin ?? 'manual'];
              return (
                <motion.button
                  layout
                  key={note.id}
                  type="button"
                  exit={{ opacity: 0, x: -40 }}
                  transition={spring}
                  onClick={() => setSelectedId(note.id)}
                  className={cn('relative mb-0.5 block w-full rounded-xl px-3 py-3 text-left transition-colors', note.id === selectedId ? 'bg-white shadow-[0_0_0_1px_var(--color-border)]' : 'hover:bg-paper-soft')}
                >
                  <span className="flex items-center gap-2 font-semibold"><Icon className="h-3.5 w-3.5 shrink-0 text-cobalt" /><span className="truncate">{note.title}</span></span>
                  <span className="mt-0.5 line-clamp-2 text-sm text-ink-soft">{note.content || 'Empty note'}</span>
                  <span className="mt-1 block truncate text-xs text-slate-500">
                    {formatRelative(note.updatedAt)}{!notebookId && `, ${notebooks.find((item) => item.id === note.notebookId)?.title ?? 'Notebook'}`}{note.isSample && ', sample'}
                  </span>
                </motion.button>
              );
            })}
          </AnimatePresence>
          {shown.length === 0 && <p className="px-3 py-4 text-sm text-slate-500">{query ? 'No note matches that search.' : 'No notes yet. Write one, or save a passage while you read.'}</p>}
        </div>
      </section>
      <div className={cn('min-w-0 flex-1 overflow-y-auto bg-white', !selected && 'hidden md:block')}>
        {selected ? (
          <>
            <button type="button" onClick={() => setSelectedId(null)} className="flex h-12 items-center gap-2 px-5 font-semibold text-slate-500 md:hidden"><ArrowLeft className="h-4 w-4" /> All notes</button>
            <NoteEditor key={selected.id} note={selected} onDelete={remove} />
          </>
        ) : (
          <EmptyState icon={NotebookPen} title="Pick a note, or start one" action={<Button onClick={create}><Plus className="h-4 w-4" /> New note</Button>}>Notes save by themselves and stay linked to the page they came from.</EmptyState>
        )}
      </div>
    </div>
  );
}
