import { Activity, ArrowUpRight, BookOpen, Clock3, Flame, NotebookPen, Sparkles, Target } from 'lucide-react';
import { Link } from 'react-router-dom';

const WEEKLY_STUDY = [
  { day: 'Mon', minutes: 24 },
  { day: 'Tue', minutes: 38 },
  { day: 'Wed', minutes: 16 },
  { day: 'Thu', minutes: 52 },
  { day: 'Fri', minutes: 31 },
  { day: 'Sat', minutes: 12 },
  { day: 'Sun', minutes: 0 },
];

const RECENT_ACTIVITY = [
  { icon: BookOpen, label: 'Read a passage', detail: 'Cell structure and function', time: 'Today' },
  { icon: NotebookPen, label: 'Saved a note', detail: 'Cell membrane composition', time: 'Yesterday' },
  { icon: Activity, label: 'Reviewed a topic', detail: 'Mitosis and meiosis', time: '2 days ago' },
];

export function ProgressPage() {
  const weekMinutes = WEEKLY_STUDY.reduce((total, day) => total + day.minutes, 0);

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-cobalt">Learning journal · preview</p>
          <h1 className="mt-2 font-serif text-4xl text-ink sm:text-5xl">Small steps, steady understanding.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-soft">
            A light snapshot of the study habits this prototype is designed to help you build.
          </p>
        </div>
        <span className="rounded-full border border-border bg-white px-3 py-1.5 text-[11px] text-slate-500">Sample activity · local preview</span>
      </div>

      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_290px]">
        <main className="space-y-8">
          <section aria-label="Progress summary" className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-white/80 p-5">
              <div className="flex items-center justify-between text-slate-500"><span className="text-xs uppercase tracking-wider">Study time</span><Clock3 className="h-4 w-4 text-cobalt" /></div>
              <p className="mt-4 font-serif text-3xl text-ink">{Math.floor(weekMinutes / 60)}h {weekMinutes % 60}m</p>
              <p className="mt-1 text-xs text-slate-500">in the last seven days</p>
            </div>
            <div className="rounded-2xl border border-border bg-lime-soft/70 p-5">
              <div className="flex items-center justify-between text-slate-500"><span className="text-xs uppercase tracking-wider">Study rhythm</span><Flame className="h-4 w-4 text-lime" /></div>
              <p className="mt-4 font-serif text-3xl text-ink">4 days</p>
              <p className="mt-1 text-xs text-slate-500">sample weekly streak</p>
            </div>
            <div className="rounded-2xl border border-border bg-apricot-soft/70 p-5">
              <div className="flex items-center justify-between text-slate-500"><span className="text-xs uppercase tracking-wider">Topics revisited</span><Target className="h-4 w-4 text-apricot" /></div>
              <p className="mt-4 font-serif text-3xl text-ink">7</p>
              <p className="mt-1 text-xs text-slate-500">across your notebooks</p>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-white/80 p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-serif text-2xl text-ink">A week in focus</h2>
                <p className="mt-1 text-xs text-slate-500">Minutes spent reading, writing notes, and practising.</p>
              </div>
              <span className="font-serif text-xl text-cobalt">{weekMinutes} min</span>
            </div>
            <div className="mt-7 grid h-44 grid-cols-7 items-end gap-3 border-b border-border pb-2 sm:gap-5">
              {WEEKLY_STUDY.map(({ day, minutes }) => (
                <div key={day} className="flex h-full flex-col items-center justify-end gap-2">
                  <span className="text-[10px] text-slate-400">{minutes ? `${minutes}m` : ''}</span>
                  <div className="flex h-32 w-full items-end rounded-t bg-paper-soft">
                    <div className={`w-full rounded-t ${day === 'Thu' ? 'bg-cobalt' : 'bg-cobalt/50'}`} style={{ height: `${Math.max(minutes === 0 ? 2 : 8, (minutes / 60) * 100)}%` }} />
                  </div>
                  <span className="text-[10px] text-slate-500">{day}</span>
                </div>
              ))}
            </div>
          </section>

          <section>
            <div className="mb-4 flex items-end justify-between">
              <div>
                <h2 className="font-serif text-2xl text-ink">Recent activity</h2>
                <p className="mt-1 text-xs text-slate-500">A few moments from your study routine.</p>
              </div>
              <Sparkles className="h-4 w-4 text-apricot" />
            </div>
            <div className="divide-y divide-border border-y border-border">
              {RECENT_ACTIVITY.map(({ icon: Icon, label, detail, time }) => (
                <div key={label} className="flex items-center gap-4 py-4">
                  <div className="rounded-full bg-cobalt-soft p-2 text-cobalt"><Icon className="h-4 w-4" /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-ink">{label}</p>
                    <p className="truncate text-xs text-slate-500">{detail}</p>
                  </div>
                  <span className="text-xs text-slate-400">{time}</span>
                </div>
              ))}
            </div>
          </section>
        </main>

        <aside className="h-fit rounded-2xl bg-ink p-6 text-paper xl:sticky xl:top-6">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-cobalt text-white"><Target className="h-5 w-5" /></div>
          <p className="mt-6 text-xs font-medium uppercase tracking-[0.16em] text-blue-200">A gentle nudge</p>
          <h2 className="mt-2 font-serif text-2xl leading-tight">A little review can go a long way.</h2>
          <p className="mt-3 text-sm leading-relaxed text-slate-300">
            Revisit a concept you studied recently and explain it in your own words.
          </p>
          <Link to="/notebooks/nb-1" className="mt-6 inline-flex items-center gap-2 rounded-full bg-paper px-4 py-2 text-xs font-medium text-ink no-underline transition hover:bg-white">
            Continue studying <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </aside>
      </div>
    </div>
  );
}
