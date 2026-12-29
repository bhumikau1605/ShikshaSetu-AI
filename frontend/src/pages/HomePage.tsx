import { motion } from 'framer-motion';
import { ArrowRight, Flame, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import { GoalRing } from '@/components/home/GoalRing';
import { StudyMap } from '@/components/home/StudyMap';
import { CoverArt } from '@/components/notebooks/CoverArt';
import { Tilt } from '@/components/ui/tilt';
import { useStudyStats } from '@/hooks/useStudyStats';
import { coverTheme } from '@/lib/subject';
import { cn } from '@/lib/utils';
import { isDue } from '@/lib/revision';
import { useCardStore, useDeckStore } from '@/stores/collections';
import { useSettingsStore } from '@/stores/settingsStore';
import { useNotebookStore, useSourceStore } from '@/stores/notebookStore';
import { useUIStore } from '@/stores/uiStore';

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 5) return 'Still up?';
  if (hour < 12) return 'Good morning.';
  return hour < 17 ? 'Good afternoon.' : 'Good evening.';
};

export function HomePage() {
  const notebooks = useNotebookStore((state) => state.notebooks).filter((notebook) => !notebook.archived).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const { goals, name, showStreaks } = useSettingsStore();
  const decks = useDeckStore((state) => state.items);
  const due = useCardStore((state) => state.items).filter((card) => isDue(card) && decks.some((deck) => deck.id === card.deckId)).length;
  const sources = useSourceStore((state) => state.sources);
  const setCreateNotebookOpen = useUIStore((state) => state.setCreateNotebookOpen);
  const stats = useStudyStats();

  // Pick up at the last page read. Before any reading, suggest the newest notebook.
  const lastSource = sources.find((source) => source.id === stats.lastPage?.sourceId);
  const next = notebooks.find((notebook) => notebook.id === lastSource?.notebookId) ?? notebooks[0];
  const nextLink = lastSource ? `/notebooks/${lastSource.notebookId}/sources/${lastSource.id}` : `/notebooks/${next?.id}`;
  const theme = next && coverTheme(next);
  const busiest = Math.max(1, ...stats.range.map((day) => day.events));
  const studied = stats.range.some((day) => day.events > 0);

  return (
    <div>
      <section className="relative overflow-hidden bg-navy text-white lg:h-[min(600px,72dvh)] lg:min-h-[500px]">
        <div className="relative z-10 px-5 pt-10 sm:px-10 lg:pointer-events-none lg:absolute lg:inset-y-0 lg:left-0 lg:flex lg:w-[43%] lg:flex-col lg:justify-center lg:pt-0">
          <h1 className="text-[clamp(44px,5.6vw,76px)] leading-[0.98] tracking-[-0.025em]">
            {(name.trim() ? greeting().replace(/[.?]$/, (end) => ` ${name.trim()}${end}`) : greeting()).split(' ').map((word, i) => (
              <motion.span
                key={word}
                initial={{ y: 34, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 160, damping: 18, delay: 0.08 + i * 0.09 }}
                className="mr-[0.22em] inline-block"
              >
                {word}
              </motion.span>
            ))}
          </h1>
          <p className="mt-5 max-w-sm text-lg leading-relaxed text-white/90">
            {notebooks.length
              ? 'This is everything you are studying. Throw it around, or select anything to open it.'
              : 'Start your first notebook and it will appear here.'}
          </p>
          <div className="mt-7 flex flex-wrap gap-3 lg:pointer-events-auto">
            {next && (
              <Link to={nextLink} className="group flex h-12 items-center gap-2 rounded-xl bg-white px-5 font-semibold text-ink transition hover:bg-lime active:scale-95">
                {lastSource ? 'Continue reading' : 'Start studying'}
                <ArrowRight className="h-[18px] w-[18px] transition-transform group-hover:translate-x-1" />
              </Link>
            )}
            <button type="button" onClick={() => setCreateNotebookOpen(true)} className="flex h-12 items-center gap-2 rounded-xl bg-white/12 px-5 font-semibold transition hover:bg-white/22 active:scale-95">
              <Plus className="h-[18px] w-[18px]" /> New notebook
            </button>
          </div>
        </div>
        <div className="h-[440px] lg:absolute lg:inset-y-0 lg:left-[40%] lg:right-0 lg:h-auto">
          <StudyMap />
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] px-5 sm:px-10">
        <section className="grid gap-x-14 gap-y-12 py-14 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          {next && theme && (
            <Tilt>
              <Link
                to={nextLink}
                className="group relative flex h-full min-h-[340px] flex-col overflow-hidden rounded-3xl"
                style={{ background: theme.colors.base, color: theme.dark ? '#fff' : '#17191f' }}
              >
                <span className="relative block min-h-0 flex-1 overflow-hidden"><CoverArt theme={theme} /></span>
                <span className="relative flex items-end justify-between gap-5 p-7">
                  <span>
                    <span className="text-sm font-semibold opacity-85">{lastSource ? `Page ${stats.lastPage?.page}, ${next.title}` : 'Up next'}</span>
                    <span className="mt-1 block font-serif text-[34px] leading-[1.05]">{lastSource?.title ?? next.title}</span>
                  </span>
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-ink transition-transform duration-300 group-hover:scale-110">
                    <ArrowRight className="h-6 w-6" />
                  </span>
                </span>
              </Link>
            </Tilt>
          )}
          <div className="flex flex-col justify-between gap-10">
            <div>
              <h2 className="mb-5 text-[30px]">Today</h2>
              <div className="flex gap-2">
                <GoalRing label="Pages" value={stats.today.pages} target={goals.pages} color="#315ef5" action="Read a page" to={nextLink} />
                <GoalRing label="Cards" value={stats.today.cards} target={goals.cards} color="#e98a52" action={due ? `${due} due` : 'Review some'} to="/flashcards" />
                <GoalRing label="Minutes" value={stats.today.minutes} target={goals.minutes} color="#a5bd3c" action="Keep going" to={nextLink} />
              </div>
            </div>
            <div>
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="flex items-center gap-2 text-[30px]">
                  {showStreaks && stats.streak > 0 && (
                    <motion.span animate={{ rotate: [0, -8, 6, 0], scale: [1, 1.12, 1] }} transition={{ duration: 0.9, delay: 0.6 }}>
                      <Flame className="h-7 w-7 fill-[#e98a52] text-[#e98a52]" />
                    </motion.span>
                  )}
                  {showStreaks && stats.streak > 0 ? `${stats.streak}-day streak` : 'This week'}
                </h2>
                {!studied && <p className="text-sm text-slate-500">Fills in as you study</p>}
              </div>
              <div className="mt-5 flex h-[104px] items-end gap-2">
                {stats.range.map((day, i) => (
                  <div key={i} title={`${day.minutes} minutes, ${day.pages} pages, ${day.cards} cards`} className="flex h-full flex-1 flex-col justify-end gap-2 text-center text-sm text-slate-500">
                    <motion.span
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ type: 'spring', stiffness: 150, damping: 15, delay: 0.3 + i * 0.05 }}
                      style={{ height: `${Math.max(8, (day.events / busiest) * 100)}%`, originY: 1 }}
                      className={cn('block rounded-lg', day.events ? 'bg-cobalt' : 'bg-slate-200', day.isToday && day.events > 0 && 'bg-[#e98a52]')}
                    />
                    <span className={cn(day.isToday && 'font-semibold text-ink')}>{day.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
