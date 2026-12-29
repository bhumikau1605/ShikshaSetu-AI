import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Award, BookOpen, Flame, Layers, ListChecks, NotebookPen, Sprout, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { BarChart } from '@/components/progress/BarChart';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { exampleActivity } from '@/data/exampleActivity';
import { studyStats, type DayStats } from '@/hooks/useStudyStats';
import { spring } from '@/lib/motion';
import { isDue, isMastered } from '@/lib/revision';
import { cn } from '@/lib/utils';
import { useActivityStore } from '@/stores/activityStore';
import { useAttemptStore, useCardStore, useDeckStore, useQuizStore } from '@/stores/collections';
import { useNotebookStore } from '@/stores/notebookStore';
import { useSettingsStore } from '@/stores/settingsStore';

type Measure = 'minutes' | 'pages' | 'cards';
const MEASURES: { value: Measure; label: string }[] = [
  { value: 'minutes', label: 'Time' },
  { value: 'pages', label: 'Pages' },
  { value: 'cards', label: 'Cards' },
];
const RANGES = [{ value: '7', label: 'Week' }, { value: '30', label: 'Month' }] as const;

const percent = (part: number, whole: number) => (whole ? Math.round((part / whole) * 100) : null);
const duration = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export function ProgressPage() {
  const recorded = useActivityStore((state) => state.events);
  const cards = useCardStore((state) => state.items);
  const decks = useDeckStore((state) => state.items);
  const quizzes = useQuizStore((state) => state.items);
  const attempts = useAttemptStore((state) => state.items);
  const notebooks = useNotebookStore((state) => state.notebooks);
  const goals = useSettingsStore((state) => state.goals);
  const showStreaks = useSettingsStore((state) => state.showStreaks);
  const [example, setExample] = useState(false);
  const [range, setRange] = useState<'7' | '30'>('7');
  const [measure, setMeasure] = useState<Measure>('minutes');

  const events = useMemo(() => (example ? exampleActivity() : recorded), [example, recorded]);
  const stats = useMemo(() => studyStats(events, Number(range)), [events, range]);
  const total = (key: 'minutes' | 'pages' | 'cards' | 'known' | 'notes') => stats.range.reduce((sum, day) => sum + day[key], 0);
  const recall = percent(total('known'), total('cards'));
  const quizEvents = events.filter((event) => event.type === 'quiz_completed');
  const quizScore = percent(quizEvents.reduce((sum, event) => sum + (event.correct ?? 0), 0), quizEvents.reduce((sum, event) => sum + (event.total ?? 0), 0));

  // Weak spots come from missed cards and wrong answers, whichever topic has most of them.
  const revise = decks
    .map((deck) => {
      const own = cards.filter((card) => card.deckId === deck.id);
      const missed = own.filter((card) => card.history.length > 0 && !card.history[card.history.length - 1].known).length;
      return { key: deck.id, title: deck.title, to: `/notebooks/${deck.notebookId}/flashcards?deck=${deck.id}`, reason: missed ? `${plural(missed, 'card')} missed last time` : `${plural(own.filter((card) => isDue(card) && card.history.length > 0).length, 'card')} due`, weight: missed * 2 + own.filter((card) => isDue(card) && card.history.length > 0).length };
    })
    .concat(
      quizzes.map((quiz) => {
        const last = attempts.filter((attempt) => attempt.quizId === quiz.id).slice(-1)[0];
        const wrong = last?.answers.filter((answer) => !answer.correct).length ?? 0;
        return { key: quiz.id, title: quiz.title, to: `/notebooks/${quiz.notebookId}/practice?quiz=${quiz.id}`, reason: `${plural(wrong, 'question')} wrong in your last quiz`, weight: wrong * 2 };
      })
    )
    .filter((item) => item.weight > 0)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 4);

  const mastery = notebooks
    .map((notebook) => {
      const own = cards.filter((card) => decks.some((deck) => deck.id === card.deckId && deck.notebookId === notebook.id));
      return { notebook, count: own.length, mastered: own.filter(isMastered).length, started: own.filter((card) => card.step > 0).length };
    })
    .filter((item) => item.count > 0);

  const all = (type: string) => events.filter((event) => event.type === type).length;
  const badges: { label: string; how: string; icon: LucideIcon; done: boolean }[] = [
    { label: 'First page', how: 'Read a page', icon: BookOpen, done: all('page_viewed') > 0 },
    { label: 'Three in a row', how: 'Study three days running', icon: Flame, done: stats.longest >= 3 },
    { label: 'Full week', how: 'Study seven days running', icon: Award, done: stats.longest >= 7 },
    { label: 'Fifty cards', how: 'Review 50 flashcards', icon: Layers, done: all('card_reviewed') >= 50 },
    { label: 'Perfect quiz', how: 'Get every answer right', icon: ListChecks, done: quizEvents.some((event) => event.correct === event.total) },
    { label: 'Ten notes', how: 'Write ten notes', icon: NotebookPen, done: all('note_created') >= 10 },
  ];

  const describe: Record<Measure, (value: number) => string> = {
    minutes: (value) => (value ? `${duration(value)} of study` : 'no study time'),
    pages: (value) => (value ? `${plural(value, 'page')} read` : 'no pages read'),
    cards: (value) => (value ? `${plural(value, 'card')} reviewed` : 'no cards reviewed'),
  };
  const value = (day: DayStats) => day[measure];

  return (
    <div className="mx-auto max-w-[1120px] px-5 py-10 sm:px-10">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
        <h1 className="max-w-2xl text-[clamp(38px,5vw,62px)] leading-[1.02] tracking-[-0.02em]">
          {events.length === 0 ? 'Your progress starts with one page' : `${duration(total('minutes'))} this ${range === '7' ? 'week' : 'month'}`}
        </h1>
        <Button variant={example ? 'default' : 'outline'} onClick={() => setExample(!example)}>{example ? 'Back to my own activity' : 'See an example'}</Button>
      </div>
      {example && <p role="status" className="-mt-4 mb-8 rounded-xl bg-apricot px-4 py-3 font-semibold">This is example data, not your activity.</p>}

      <div className="mb-6 flex flex-wrap justify-between gap-3">
        <Segmented label="Measure" value={measure} options={MEASURES} onChange={setMeasure} />
        <Segmented label="Period" value={range} options={RANGES} onChange={setRange} />
      </div>
      <BarChart key={`${range}-${example}`} days={stats.range} value={value} describe={describe[measure]} goal={goals[measure]} />

      <dl className="mt-12 grid grid-cols-2 gap-y-8 border-y border-border py-8 md:grid-cols-4">
        {[
          ['Pages read', String(total('pages')), range === '7' ? 'this week' : 'this month'],
          ['Card recall', recall === null ? 'None yet' : `${recall}%`, plural(total('cards'), 'review')],
          ['Quiz score', quizScore === null ? 'None yet' : `${quizScore}%`, plural(quizEvents.length, 'attempt')],
          showStreaks ? ['Streak', plural(stats.streak, 'day'), `longest ${plural(stats.longest, 'day')}`] : ['Notes written', String(total('notes')), range === '7' ? 'this week' : 'this month'],
        ].map(([label, number, detail]) => (
          <div key={label}>
            <dt className="text-sm text-slate-500">{label}</dt>
            <dd className="mt-1 font-serif text-[clamp(26px,3.4vw,42px)] leading-none">{number}</dd>
            <dd className="mt-1.5 text-sm text-slate-500">{detail}</dd>
          </div>
        ))}
      </dl>

      {!example && (
        <div className="mt-12 grid gap-12 lg:grid-cols-2">
          <section>
            <h2 className="mb-3 text-[30px]">Revise next</h2>
            {revise.length === 0 ? (
              <p className="flex items-start gap-3 text-ink-soft"><Sprout className="mt-0.5 h-5 w-5 shrink-0 text-lime-deep" /> No weak spots yet. Missed cards and quiz answers will show up here.</p>
            ) : (
              revise.map((item) => (
                <Link key={item.key} to={item.to} className="group flex items-center justify-between gap-4 border-t border-border py-4 transition-[padding] hover:pl-3">
                  <span className="font-serif text-xl">{item.title}</span>
                  <span className="text-right text-sm text-slate-500 group-hover:text-cobalt">{item.reason}</span>
                </Link>
              ))
            )}
          </section>
          <section>
            <h2 className="mb-3 text-[30px]">Mastery</h2>
            {mastery.map(({ notebook, count, mastered, started }) => (
              <div key={notebook.id} className="border-t border-border py-4">
                <p className="flex justify-between gap-3"><span className="font-semibold">{notebook.title}</span><span className="shrink-0 text-sm text-slate-500">{mastered} of {count} mastered</span></p>
                <div className="mt-2 flex h-3 overflow-hidden rounded-full bg-slate-200">
                  <motion.span initial={{ width: 0 }} animate={{ width: `${(mastered / count) * 100}%` }} transition={spring} className="bg-[#a5bd3c]" />
                  <motion.span initial={{ width: 0 }} animate={{ width: `${((started - mastered) / count) * 100}%` }} transition={spring} className="bg-lime" />
                </div>
              </div>
            ))}
            {mastery.length === 0 && <p className="text-ink-soft">Make some flashcards to see how well they stick.</p>}
          </section>
        </div>
      )}

      {showStreaks && (
        <section className="mt-14">
          <h2 className="mb-5 text-[30px]">Milestones</h2>
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-6">
            {badges.map((badge, i) => (
              <motion.div key={badge.label} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ ...spring, delay: i * 0.05 }} className="text-center">
                <span className={cn('mx-auto flex h-20 w-20 items-center justify-center rounded-full', badge.done ? 'bg-cobalt text-white' : 'border-2 border-dashed border-slate-300 text-slate-400')}><badge.icon className="h-7 w-7" strokeWidth={1.7} /></span>
                <p className="mt-3 font-semibold">{badge.label}</p>
                <p className="text-sm text-slate-500">{badge.done ? 'Reached' : badge.how}</p>
              </motion.div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
