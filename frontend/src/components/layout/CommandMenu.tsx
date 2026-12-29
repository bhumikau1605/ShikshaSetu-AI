import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { motion } from 'framer-motion';
import { BookOpen, CornerDownLeft, FileText, Headphones, Layers, ListChecks, NotebookPen, Plus, Search, Workflow, type LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DialogOverlay, DialogPortal } from '@/components/ui/dialog';
import { spring } from '@/lib/motion';
import { NAV_ITEMS, SETTINGS_ITEM } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { useNoteStore, useNotebookStore, useSourceStore } from '@/stores/notebookStore';
import { useDeckStore, useQuizStore } from '@/stores/collections';
import { useSettingsStore } from '@/stores/settingsStore';
import { useUIStore } from '@/stores/uiStore';
import { useDiagramStore } from '@/stores/visualLabStore';

interface Command {
  id: string;
  label: string;
  hint: string;
  icon: LucideIcon;
  run: () => void;
}

const MAX_RESULTS = 8;

function CommandList() {
  const navigate = useNavigate();
  const setSearchOpen = useUIStore((state) => state.setSearchOpen);
  const setCreateNotebookOpen = useUIStore((state) => state.setCreateNotebookOpen);
  const notebooks = useNotebookStore((state) => state.notebooks);
  const sources = useSourceStore((state) => state.sources);
  const notes = useNoteStore((state) => state.notes);
  const decks = useDeckStore((state) => state.items);
  const quizzes = useQuizStore((state) => state.items);
  const diagrams = useDiagramStore((state) => state.items);
  const recent = useSettingsStore((state) => state.recentSearches);
  const updateSettings = useSettingsStore((state) => state.update);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);

  const commands = useMemo<Command[]>(() => {
    const notebookTitle = (id: string) => notebooks.find((item) => item.id === id)?.title ?? 'Notebook';
    return [
      ...notebooks.map((item) => ({
        id: item.id, label: item.title, hint: 'Notebook', icon: BookOpen,
        run: () => navigate(`/notebooks/${item.id}`),
      })),
      { id: 'new', label: 'New notebook', hint: 'Create', icon: Plus, run: () => setCreateNotebookOpen(true) },
      ...sources.map((item) => ({
        id: item.id, label: item.title, hint: `Source in ${notebookTitle(item.notebookId)}`, icon: FileText,
        run: () => navigate(`/notebooks/${item.notebookId}/sources/${item.id}`),
      })),
      ...notes.map((item) => ({
        id: item.id, label: item.title, hint: `Note in ${notebookTitle(item.notebookId)}`, icon: NotebookPen,
        run: () => navigate(`/notebooks/${item.notebookId}/notes`, { state: { noteId: item.id } }),
      })),
      ...decks.map((item) => ({
        id: item.id, label: item.title, hint: `Flashcards in ${notebookTitle(item.notebookId)}`, icon: Layers,
        run: () => navigate(`/notebooks/${item.notebookId}/flashcards?deck=${item.id}`),
      })),
      ...quizzes.map((item) => ({
        id: item.id, label: item.title, hint: `Quiz in ${notebookTitle(item.notebookId)}`, icon: ListChecks,
        run: () => navigate(`/notebooks/${item.notebookId}/practice?quiz=${item.id}`),
      })),
      ...diagrams.map((item) => ({
        id: item.id, label: item.title, hint: `Diagram in ${notebookTitle(item.notebookId)}`, icon: Workflow,
        run: () => navigate(`/notebooks/${item.notebookId}/visualizer?diagram=${item.id}`),
      })),
      ...[...NAV_ITEMS, SETTINGS_ITEM].map((item) => ({
        id: item.to, label: item.label, hint: 'Screen', icon: item.icon, run: () => navigate(item.to),
      })),
      { id: 'live', label: 'Live Reading', hint: 'Screen', icon: Headphones, run: () => navigate('/live-reading') },
    ];
  }, [decks, diagrams, navigate, notebooks, notes, quizzes, setCreateNotebookOpen, sources]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const results = commands
    .filter((item) => words.every((word) => `${item.label} ${item.hint}`.toLowerCase().includes(word)))
    .slice(0, MAX_RESULTS);

  useEffect(() => setActive(0), [query]);

  const run = (command: Command | undefined) => {
    if (!command) return;
    const term = query.trim();
    if (term) updateSettings({ recentSearches: [term, ...recent.filter((item) => item !== term)].slice(0, 5) });
    setSearchOpen(false);
    command.run();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length === 0) return;
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (current + step + results.length) % results.length);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      run(results[active]);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-border px-5">
        <Search className="h-5 w-5 shrink-0 text-slate-400" />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="command-results"
          aria-activedescendant={results[active] ? `command-${results[active].id}` : undefined}
          aria-label="Search everything"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search notebooks, notes, cards and more"
          className="h-16 w-full bg-transparent text-lg outline-none placeholder:text-slate-400"
        />
      </div>
      {!query && recent.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-5 pt-3 text-sm text-slate-500">
          Recent
          {recent.map((item) => (
            <button key={item} type="button" onClick={() => setQuery(item)} className="h-8 rounded-lg bg-paper px-2.5 font-medium text-ink transition hover:bg-cobalt-soft">{item}</button>
          ))}
        </div>
      )}
      <ul id="command-results" role="listbox" aria-label="Results" className="max-h-[min(420px,55dvh)] overflow-y-auto p-2">
        {results.map((command, index) => (
          <li
            key={command.id}
            id={`command-${command.id}`}
            role="option"
            aria-selected={index === active}
            onMouseMove={() => setActive(index)}
            onClick={() => run(command)}
            className="relative flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-2"
          >
            {index === active && (
              <motion.span layoutId="command-active" transition={spring} className="absolute inset-0 rounded-lg bg-cobalt-soft" />
            )}
            <command.icon className={cn('relative h-[18px] w-[18px] shrink-0', index === active ? 'text-cobalt' : 'text-slate-400')} />
            <span className="relative min-w-0 flex-1 truncate font-medium">{command.label}</span>
            <span className="relative max-w-[45%] truncate text-sm text-slate-500">{command.hint}</span>
            {index === active && <CornerDownLeft className="relative h-4 w-4 shrink-0 text-cobalt" />}
          </li>
        ))}
        {results.length === 0 && (
          <li className="px-4 py-8 text-center text-slate-500">Nothing matches “{query}”. Try a shorter word.</li>
        )}
      </ul>
    </>
  );
}

export function CommandMenu() {
  const open = useUIStore((state) => state.searchOpen);
  const setOpen = useUIStore((state) => state.setSearchOpen);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setOpen(!useUIStore.getState().searchOpen);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setOpen]);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPortal>
        <DialogOverlay />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[12dvh] z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl bg-white shadow-panel outline-none data-[state=open]:animate-panel-in data-[state=closed]:animate-panel-out"
        >
          <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
          <CommandList />
        </DialogPrimitive.Content>
      </DialogPortal>
    </DialogPrimitive.Root>
  );
}
