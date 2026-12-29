import { useNavigate, Link, NavLink } from 'react-router-dom';
import { Activity, Headphones, Home, Library, Menu, Notebook, Plus } from 'lucide-react';
import { useState } from 'react';
import { VoiceAssistant } from '@/components/layout/VoiceAssistant';
import { cn } from '@/lib/utils';
import { useNotebookStore } from '@/stores/notebookStore';

export function AppShell({ children }: { children: React.ReactNode }) {
  const navigate = useNavigate();
  const [localSidebarOpen, setLocalSidebarOpen] = useState(false);
  const notebooks = useNotebookStore((state) => state.notebooks);

  const isOpen = localSidebarOpen;

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-paper text-ink">
      <header className="flex shrink-0 items-center justify-between border-b border-border bg-paper px-5 py-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="Toggle sidebar"
            aria-expanded={localSidebarOpen}
            onClick={() => setLocalSidebarOpen((prev) => !prev)}
            className="rounded-md p-1.5 text-slate-500 hover:bg-paper-soft hover:text-ink md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="ml-2 text-xs font-semibold tracking-wider text-slate-400 md:hidden">
            {isOpen ? 'Close' : 'Menu'}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative flex-1 max-w-md">
            <input
              type="text"
              placeholder="Search notebooks, sources, notes..."
              className="h-9 w-full rounded-md border border-border bg-paper px-3 py-1.5 text-sm placeholder-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
            />
          </div>

          <div className="flex items-center gap-2 text-sm text-ink-soft">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-cobalt-soft text-cobalt">
              <span className="text-[10px] font-medium">S</span>
            </div>
          </div>
        </div>
      </header>

      <div className="relative flex flex-1 overflow-hidden">
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-40 flex w-80 shrink-0 flex-col border-r border-border bg-paper transition-transform duration-300",
            isOpen ? "translate-x-0" : "-translate-x-full",
            "md:static md:translate-x-0"
          )}
        >
          <div className="border-b border-border p-4">
            <Link to="/" className="flex items-center gap-2 text-inherit no-underline">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-cobalt text-white">
                <Notebook className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-sm font-semibold text-ink">LearnMate</h1>
                <p className="text-[11px] text-slate-500">AI Learning Workspace</p>
              </div>
            </Link>
          </div>

          <div className="p-3">
            <button
              type="button"
              onClick={() => navigate('/notebooks')}
              className="flex w-full items-center justify-center gap-2 rounded-md bg-cobalt px-3 py-2.5 text-sm font-medium text-white hover:bg-cobalt/90"
            >
              <Plus className="h-4 w-4" />
              New Notebook
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3 pb-3">
            <nav aria-label="Main navigation" className="mb-5 space-y-1">
              {[
                { to: '/', label: 'Home', icon: Home, end: true },
                { to: '/notebooks', label: 'Notebook library', icon: Library, end: true },
                { to: '/live-reading', label: 'Live Reading', icon: Headphones, end: true },
                { to: '/progress', label: 'Progress', icon: Activity, end: true },
              ].map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setLocalSidebarOpen(false)}
                  className={({ isActive }) => cn(
                    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm no-underline transition',
                    isActive ? 'bg-cobalt-soft font-medium text-cobalt' : 'text-ink-soft hover:bg-paper-soft hover:text-ink'
                  )}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </NavLink>
              ))}
            </nav>
            <p className="mb-2 px-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Your Notebooks
            </p>
            <div className="space-y-1">
              {notebooks.map((notebook, index) => (
                <Link
                  key={notebook.id}
                  to={`/notebooks/${notebook.id}`}
                  onClick={() => setLocalSidebarOpen(false)}
                  className="flex items-center gap-2 rounded-lg border border-transparent px-2.5 py-2 text-sm no-underline transition hover:border-cobalt/20 hover:bg-paper-soft"
                >
                  <span className={cn(
                    'h-2 w-2 rounded-full',
                    ['bg-cobalt', 'bg-lime', 'bg-apricot'][index % 3]
                  )} />
                  <span className="truncate">{notebook.title}</span>
                </Link>
              ))}
            </div>
          </div>
        </aside>
        <main className="flex-1 min-w-0 overflow-y-auto bg-paper/50">{children}</main>
      </div>

      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 md:hidden"
          onClick={() => setLocalSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <VoiceAssistant listening={false} onToggle={() => {}} />
    </div>
  );
}
