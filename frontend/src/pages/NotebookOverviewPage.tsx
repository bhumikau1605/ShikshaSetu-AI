import { motion } from 'framer-motion';
import { BookOpen, Layers, ListChecks, NotebookPen, Workflow, type LucideIcon } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { CoverArt } from '@/components/notebooks/CoverArt';
import { SourceItem } from '@/components/notebooks/SourceItem';
import { UploadZone } from '@/components/notebooks/UploadZone';
import { isDue } from '@/lib/revision';
import { spring } from '@/lib/motion';
import { coverTheme } from '@/lib/subject';
import { useAttemptStore, useCardStore, useDeckStore, useQuizStore } from '@/stores/collections';
import { useNoteStore, useNotebookStore, useSourceStore } from '@/stores/notebookStore';
import { useDiagramStore } from '@/stores/visualLabStore';

export function NotebookOverviewPage() {
  const { id = '' } = useParams();
  const notebook = useNotebookStore((state) => state.notebooks.find((item) => item.id === id));
  const sources = useSourceStore((state) => state.sources).filter((item) => item.notebookId === id);
  const notes = useNoteStore((state) => state.notes).filter((item) => item.notebookId === id);
  const decks = useDeckStore((state) => state.items).filter((item) => item.notebookId === id);
  const allCards = useCardStore((state) => state.items);
  const quizzes = useQuizStore((state) => state.items).filter((item) => item.notebookId === id);
  const attempts = useAttemptStore((state) => state.items).filter((item) => item.notebookId === id);
  const diagrams = useDiagramStore((state) => state.items).filter((item) => item.notebookId === id);
  if (!notebook) return null;

  const theme = coverTheme(notebook);
  const cards = allCards.filter((card) => decks.some((deck) => deck.id === card.deckId));
  const due = cards.filter(isDue).length;
  const reading = [...sources].sort((a, b) => (b.lastPage ?? 0) - (a.lastPage ?? 0))[0];
  const base = `/notebooks/${id}`;
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

  const steps: { to: string; icon: LucideIcon; label: string; detail: string }[] = [
    ...(reading ? [{ to: `${base}/sources/${reading.id}`, icon: BookOpen, label: reading.lastPage ? 'Keep reading' : 'Start reading', detail: reading.lastPage ? `Page ${reading.lastPage}${reading.pageCount ? ` of ${reading.pageCount}` : ''}` : reading.title.replace(/\.pdf$/i, '') }] : []),
    { to: `${base}/flashcards`, icon: Layers, label: 'Flashcards', detail: cards.length ? (due ? `${due} due now` : 'Nothing due today') : 'Make your first deck' },
    { to: `${base}/practice`, icon: ListChecks, label: 'Practice', detail: quizzes.length ? `${plural(quizzes.length, 'quiz').replace('quizs', 'quizzes')}, ${plural(attempts.length, 'attempt')}` : 'Make your first quiz' },
    { to: `${base}/visualizer`, icon: Workflow, label: 'Visualizer', detail: diagrams.length ? plural(diagrams.length, 'diagram') : 'Draw the big picture' },
    { to: `${base}/notes`, icon: NotebookPen, label: 'Notes', detail: notes.length ? plural(notes.length, 'note') : 'Write your first note' },
  ];

  return (
    <div className="mx-auto max-w-5xl p-4 pb-28 sm:p-7 sm:pb-28">
      <motion.header layoutId={`cover-${notebook.id}`} transition={spring} className="flex flex-col overflow-hidden" style={{ borderRadius: 20, background: theme.colors.base, color: theme.dark ? '#fff' : '#17191f' }}>
        <div className="relative h-36 overflow-hidden sm:h-44"><CoverArt theme={theme} /></div>
        <div className="px-6 pb-6 pt-5">
          <h1 className="text-[clamp(32px,4.4vw,52px)] leading-none">{notebook.title}</h1>
          {notebook.description && <p className="mt-2.5 max-w-2xl opacity-90">{notebook.description}</p>}
        </div>
      </motion.header>

      <div className="mt-7 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] xl:grid-cols-1">
        <section aria-label="Study this notebook">
          {steps.map((step, i) => (
            <motion.div key={step.label} initial={{ opacity: 0, x: -18 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: 0.1 + i * 0.05 }}>
              <Link to={step.to} className="group flex items-center gap-4 border-b border-border py-4 transition-[padding] duration-200 hover:pl-3">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-cobalt-soft text-cobalt transition-colors duration-200 group-hover:bg-cobalt group-hover:text-white"><step.icon className="h-5 w-5" strokeWidth={1.8} /></span>
                <span className="flex-1 font-serif text-2xl">{step.label}</span>
                <span className="text-right text-sm text-slate-500">{step.detail}</span>
              </Link>
            </motion.div>
          ))}
        </section>
        <section className="xl:hidden">
          <h2 className="mb-3 text-2xl">Sources</h2>
          {sources.map((source) => <SourceItem key={source.id} source={source} />)}
          <div className="mt-3"><UploadZone notebookId={id} /></div>
        </section>
      </div>
    </div>
  );
}
