import { useMemo, useState } from 'react';
import { ArrowUpRight, FileText, Layers, ListChecks, LoaderCircle, NotebookPen, Search, Workflow, X } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { IdeaMap } from '@/components/explore/IdeaMap';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { findTopic } from '@/data/topics';
import { useIdeas } from '@/hooks/useIdeas';
import { MAX_PAGES, splitAround, type Idea, type Passage } from '@/lib/ideas';
import { createDiagram, createFlashcards, createQuiz } from '@/lib/studyActions';
import { coverTheme } from '@/lib/subject';
import { cn } from '@/lib/utils';
import { useNotebookStore } from '@/stores/notebookStore';
import { useStudyStore } from '@/stores/studyStore';
import { useUIStore } from '@/stores/uiStore';
import type { Notebook } from '@/types';

const KINDS = {
  document: { icon: FileText, one: 'passage', many: 'passages' },
  note: { icon: NotebookPen, one: 'note', many: 'notes' },
  card: { icon: Layers, one: 'card', many: 'cards' },
} as const;
const SHOWN = 6;

function linkTo(passage: Passage) {
  const notebook = `/notebooks/${passage.notebookId}`;
  if (passage.kind === 'document') return { to: `${notebook}/sources/${passage.itemId}` };
  if (passage.kind === 'note') return { to: `${notebook}/notes`, state: { noteId: passage.itemId } };
  return { to: `${notebook}/flashcards?deck=${passage.itemId}` };
}

/** The sentence around the idea, not the whole paragraph. */
function excerpt(text: string, idea: Idea) {
  const parts = splitAround(text, idea);
  if (parts.length < 2) return [text.slice(0, 180)];
  const before = parts[0].length > 90 ? `…${parts[0].slice(-90).replace(/^\S*\s/, '')}` : parts[0];
  const after = parts.slice(2).join('');
  return [before, parts[1], after.length > 120 ? `${after.slice(0, 120).replace(/\s\S*$/, '')}…` : after];
}

function Dot({ notebook, light = false }: { notebook: Notebook; light?: boolean }) {
  return <span title={notebook.title} className={cn('h-3 w-3 shrink-0 rounded-full ring-1', light ? 'ring-white/80' : 'ring-ink/15')} style={{ background: coverTheme(notebook).colors.base }} />;
}

export function ExplorePage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const notebooks = useNotebookStore((state) => state.notebooks);
  const setCreateNotebookOpen = useUIStore((state) => state.setCreateNotebookOpen);
  const { ideas, loading, unreadable } = useIdeas();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'all' | 'shared'>('all');
  const [notebookId, setNotebookId] = useState('');
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState('');

  const wanted = query.trim().toLowerCase();
  const visible = useMemo(
    () => ideas.filter((idea) => (!wanted || idea.label.toLowerCase().includes(wanted)) && (!notebookId || idea.notebookIds.includes(notebookId)) && (scope === 'all' || idea.notebookIds.length > 1)),
    [ideas, notebookId, scope, wanted]
  );
  const selected = ideas.find((idea) => idea.id === params.get('idea')) ?? visible[0];
  const byId = (id: string) => notebooks.find((notebook) => notebook.id === id);
  const inUse = notebooks.filter((notebook) => ideas.some((idea) => idea.notebookIds.includes(notebook.id)));

  const open = (id: string) => {
    setShowAll(false);
    setParams({ idea: id }, { replace: true });
  };

  // New material goes in the notebook that says most about the idea.
  const make = async (action: string, create: (notebookId: string, text: string) => Promise<string | null>) => {
    if (!selected || busy) return;
    const count = (id: string) => selected.passages.filter((passage) => passage.notebookId === id).length;
    const home = [...selected.notebookIds].sort((a, b) => count(b) - count(a))[0];
    const own = selected.passages.filter((passage) => passage.notebookId === home);
    const written = own.filter((passage) => passage.kind !== 'card');
    setBusy(action);
    try {
      // A prepared sample topic is used only when it is about this idea.
      const text = findTopic(selected.label) ? selected.label : (written.length ? written : own).map((passage) => passage.text).join('\n\n');
      const to = await create(home, text);
      if (to) navigate(to);
    } finally {
      setBusy('');
    }
  };

  if (loading) {
    return (
      <div role="status" className="flex min-h-[70vh] flex-col items-center justify-center gap-4 text-center">
        <LoaderCircle className="h-7 w-7 animate-spin text-cobalt" />
        <h1 className="text-3xl">Reading your notebooks</h1>
      </div>
    );
  }

  if (!ideas.length) {
    return (
      <div className="mx-auto max-w-xl px-6 py-[14vh]">
        <h1 className="text-5xl">Explore</h1>
        <p className="mt-5 font-serif text-xl leading-relaxed text-ink-soft">Ideas appear here once they turn up in more than one place. Add a document or write a few notes to begin.</p>
        <Button className="mt-8" onClick={() => setCreateNotebookOpen(true)}>New notebook</Button>
      </div>
    );
  }

  const counts = selected && (Object.keys(KINDS) as Passage['kind'][]).flatMap((kind) => {
    const total = selected.passages.filter((passage) => passage.kind === kind).length;
    return total ? [`${total} ${total === 1 ? KINDS[kind].one : KINDS[kind].many}`] : [];
  });

  return (
    <div className="mx-auto max-w-[1280px] px-5 py-10 sm:px-10">
      <h1 className="text-[clamp(40px,5vw,64px)] leading-none">Explore</h1>
      <p className="mt-4 max-w-2xl text-lg text-ink-soft">Ideas that keep coming up in your documents, notes and flashcards. Choose one to see everywhere it appears.</p>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <label className="flex h-11 min-w-60 flex-1 items-center gap-2.5 rounded-xl bg-white px-4 shadow-[0_0_0_1px_var(--color-border)] focus-within:shadow-[0_0_0_2px_var(--color-cobalt)] sm:max-w-sm">
          <Search className="h-[18px] w-[18px] shrink-0 text-slate-500" />
          <input aria-label="Find an idea" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Find an idea" className="w-full bg-transparent outline-none" />
          {query && <button type="button" aria-label="Clear" onClick={() => setQuery('')}><X className="h-4 w-4" /></button>}
        </label>
        <select aria-label="Notebook" value={notebookId} onChange={(event) => setNotebookId(event.target.value)} className="h-11 max-w-60 rounded-xl bg-white px-3 font-medium shadow-[0_0_0_1px_var(--color-border)] outline-none focus-visible:shadow-[0_0_0_2px_var(--color-cobalt)]">
          <option value="">All notebooks</option>
          {inUse.map((notebook) => <option key={notebook.id} value={notebook.id}>{notebook.title}</option>)}
        </select>
        <Segmented label="Which ideas" value={scope} options={[{ value: 'all', label: 'All ideas' }, { value: 'shared', label: 'In several notebooks' }]} onChange={setScope} />
      </div>

      <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="order-2 lg:order-1">
          {visible.length ? (
            <ul aria-label="Ideas" className="lg:max-h-[calc(100dvh-190px)] lg:overflow-y-auto lg:pr-2">
              {visible.map((idea) => {
                const active = idea.id === selected?.id;
                return (
                  <li key={idea.id}>
                    <button type="button" aria-pressed={active} onClick={() => open(idea.id)} className={cn('flex min-h-12 w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors', active ? 'bg-navy text-white' : 'hover:bg-paper-soft')}>
                      <span className="min-w-0 flex-1 truncate font-serif text-xl leading-tight">{idea.label}</span>
                      <span className="flex gap-1">{idea.notebookIds.flatMap((id) => byId(id) ?? []).map((notebook) => <Dot key={notebook.id} notebook={notebook} light={active} />)}</span>
                      <span className={cn('w-6 text-right text-sm tabular-nums', active ? 'text-white/75' : 'text-slate-500')}>{idea.passages.length}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-xl bg-paper-soft p-5 text-ink-soft">
              {scope === 'shared' && !wanted ? 'No idea appears in several notebooks yet.' : 'No idea matches that.'}{' '}
              <button type="button" onClick={() => { setQuery(''); setScope('all'); setNotebookId(''); }} className="font-semibold text-cobalt underline underline-offset-4">Show all ideas</button>
            </p>
          )}
        </div>

        {selected && counts && (
          <section aria-label={selected.label} className="order-1 min-w-0 lg:order-2">
            <div className="overflow-hidden rounded-2xl bg-navy text-white">
              <div className="px-2 pt-4 sm:px-6">
                {selected.related.length > 0
                  ? <IdeaMap idea={selected} ideas={ideas} onOpen={open} />
                  : <p className="px-4 py-14 text-center font-serif text-4xl">{selected.label}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2 px-5 pb-5 pt-2 sm:px-7">
                <h2 className="mr-auto min-w-48 font-sans text-base font-medium tracking-normal text-white/80"><span className="sr-only">{selected.label}: </span>{counts.join(', ')}</h2>
                {([['Practise', ListChecks, createQuiz], ['Flashcards', Layers, createFlashcards], ['Visualise', Workflow, createDiagram]] as const).map(([label, Icon, create]) => (
                  <button key={label} type="button" disabled={Boolean(busy)} onClick={() => void make(label, create)} className="flex h-10 items-center gap-2 rounded-lg bg-white/12 px-3.5 text-sm font-semibold transition-colors hover:bg-white hover:text-ink disabled:opacity-60">
                    {busy === label ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />} {label}
                  </button>
                ))}
              </div>
            </div>

            <ul aria-label={`Where ${selected.label} appears`} className="mt-4 divide-y divide-border">
              {selected.passages.slice(0, showAll ? undefined : SHOWN).map((passage) => {
                const notebook = byId(passage.notebookId);
                const Icon = KINDS[passage.kind].icon;
                const target = linkTo(passage);
                return (
                  <li key={passage.id}>
                    <Link to={target.to} state={target.state} onClick={() => passage.page && useStudyStore.getState().jumpTo(passage.itemId, passage.page)} className="group block rounded-lg px-3 py-4 transition-colors hover:bg-paper-soft">
                      <span className="flex items-center gap-2 text-sm text-slate-500">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="min-w-0 truncate"><span className="font-semibold text-ink">{passage.title.replace(/\.pdf$/i, '')}</span>{passage.page ? `, page ${passage.page}` : ''}</span>
                        {notebook && <span className="ml-auto flex min-w-0 items-center gap-1.5"><Dot notebook={notebook} /><span className="hidden truncate sm:inline">{notebook.title}</span></span>}
                        <ArrowUpRight className="h-4 w-4 shrink-0 text-ink opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" />
                      </span>
                      <span className="mt-1.5 block font-serif text-lg leading-relaxed text-ink-soft">
                        {excerpt(passage.text, selected).map((part, i) => (i === 1 ? <mark key={i} className="rounded bg-lime px-0.5 text-ink">{part}</mark> : part))}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
            {selected.passages.length > SHOWN && !showAll && <Button variant="outline" className="mt-3" onClick={() => setShowAll(true)}>Show all {selected.passages.length}</Button>}
          </section>
        )}
      </div>

      <p className="mt-12 text-sm text-slate-500">
        Ideas are found by counting words in your own material, up to page {MAX_PAGES} of each document. No AI is used.
        {unreadable.length > 0 && ` No text could be read from ${unreadable.join(', ')}.`}
      </p>
    </div>
  );
}
