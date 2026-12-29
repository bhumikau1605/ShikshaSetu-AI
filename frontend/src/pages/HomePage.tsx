import { Link } from 'react-router-dom';
import { BookOpen, Clock, Target, Activity, Sparkles, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

export function HomePage() {
  const recentNotebooks = [
    { id: 'nb-1', title: 'Biology 101 — Cell Biology', progress: 65, color: 'bg-cobalt/10 text-cobalt border-cobalt/20' },
    { id: 'nb-2', title: 'World History — Modern Era', progress: 40, color: 'bg-lime/10 text-lime border-lime/20' },
    { id: 'nb-3', title: 'Computer Science — Algorithms', progress: 80, color: 'bg-apricot/10 text-apricot border-apricot/20' },
  ];

  const continueLearning = [
    { id: 'cl-1', title: 'Cell Structure and Function', page: 12, source: 'Biology 101', notebookId: 'nb-1' },
    { id: 'cl-2', title: 'The Industrial Revolution', page: 24, source: 'World History', notebookId: 'nb-2' },
  ];

  return (
    <div className="p-8 space-y-10 max-w-5xl mx-auto">
      <div className="space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-4xl font-serif text-ink tracking-tight">Welcome back.</h1>
            <p className="text-ink-soft mt-1">Here's what's happening in your learning workspace today.</p>
          </div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-cobalt-soft text-cobalt">
            <span className="text-sm font-medium">S</span>
          </div>
        </div>
      </div>

      {/* Daily Goals */}
      <div className="rounded-xl border border-border bg-paper p-6">
        <div className="flex items-center gap-3 mb-6">
          <Target className="h-5 w-5 text-cobalt" />
          <h2 className="font-serif font-semibold text-ink">Daily Goals</h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { label: 'Reading', value: '2/3', delta: '+1 today' },
            { label: 'Notes', value: '5/5', delta: 'Complete' },
            { label: 'Questions', value: '3/5', delta: '+2 needed' },
          ].map((goal) => (
            <div key={goal.label} className="rounded-lg border border-border bg-paper/50 p-4">
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">{goal.label}</p>
              <p className="text-2xl font-serif font-semibold text-ink mt-1">{goal.value}</p>
              <p className="text-xs text-slate-400 mt-1">{goal.delta}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Continue Learning */}
      <div className="rounded-xl border border-border bg-paper p-6">
        <div className="flex items-center gap-3 mb-6">
          <Clock className="h-5 w-5 text-cobalt" />
          <h2 className="font-serif font-semibold text-ink">Continue Learning</h2>
        </div>
        <div className="space-y-3">
          {continueLearning.map((item) => (
            <Link to={`/notebooks/${item.notebookId}`} key={item.id} className="flex items-center justify-between gap-4 rounded-lg border border-border bg-paper p-3 no-underline transition-colors hover:bg-paper-soft">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cobalt-soft text-cobalt">
                  <BookOpen className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-medium text-ink">{item.title}</p>
                  <p className="text-xs text-slate-500">Page {item.page} • {item.source}</p>
                </div>
              </div>
              <span className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-paper-soft hover:text-cobalt">
                <ChevronRight className="h-4 w-4" />
              </span>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent Notebooks */}
      <div className="rounded-xl border border-border bg-paper p-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="font-serif font-semibold text-ink">Recent Notebooks</h2>
          <Link to="/notebooks" className="text-xs text-cobalt hover:underline">View all</Link>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {recentNotebooks.map((nb) => (
            <Link key={nb.id} to={`/notebooks/${nb.id}`} className={cn(
              'rounded-lg border p-4 text-inherit no-underline transition-shadow hover:shadow-sm',
              nb.color
            )}>
              <div className="flex items-center justify-between mb-3">
                <h3 className="font-serif font-semibold text-ink">{nb.title}</h3>
                <span className={`text-[10px] font-medium rounded px-2 py-0.5 ${nb.color}`}>
                  {nb.progress}%
                </span>
              </div>
              <div className="h-1.5 w-full bg-slate-200/30 rounded-full overflow-hidden">
                <div className={`h-full bg-cobalt rounded-full`} style={{ width: `${nb.progress}%` }} />
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="rounded-xl border border-border bg-paper p-6">
        <div className="flex items-center gap-3 mb-6">
          <Activity className="h-5 w-5 text-cobalt" />
          <h2 className="font-serif font-semibold text-ink">Recent Activity</h2>
        </div>
        <div className="space-y-4">
          {[
            { action: 'Completed reading', target: 'Cell Structure', time: '2 hours ago', icon: Sparkles },
            { action: 'Added note', target: 'Mitosis stages', time: '5 hours ago', icon: Sparkles },
            { action: 'Uploaded PDF', target: 'Meiosis guide', time: '1 day ago', icon: Sparkles },
          ].map((item, idx) => (
            <div key={idx} className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-cobalt-soft text-cobalt">
                <item.icon className="h-4 w-4" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-ink">{item.action}</p>
                <p className="text-xs text-slate-500">{item.target}</p>
              </div>
              <span className="text-xs text-slate-400">{item.time}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
