import { motion } from 'framer-motion';
import { NavLink } from 'react-router-dom';
import { spring } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { useActivityStore } from '@/stores/activityStore';
import type { Notebook, Source } from '@/types';

export function WorkspaceTabs({ notebook, sources }: { notebook: Notebook; sources: Source[] }) {
  // "Read" returns to the document that was open last.
  const lastRead = useActivityStore((state) => {
    for (let i = state.events.length - 1; i >= 0; i -= 1) {
      const event = state.events[i];
      if (event.type === 'page_viewed' && event.notebookId === notebook.id) return event.sourceId;
    }
    return undefined;
  });
  const reading = sources.find((source) => source.id === lastRead) ?? sources[0];
  const base = `/notebooks/${notebook.id}`;
  const tabs = [
    { to: base, label: 'Overview', end: true },
    ...(reading ? [{ to: `${base}/sources/${reading.id}`, label: 'Read', match: `${base}/sources` }] : []),
    { to: `${base}/notes`, label: 'Notes' },
    { to: `${base}/flashcards`, label: 'Flashcards' },
    { to: `${base}/practice`, label: 'Practice' },
    { to: `${base}/visualizer`, label: 'Visualizer' },
  ];

  return (
    <nav aria-label={`${notebook.title} sections`} className="flex shrink-0 gap-1 overflow-x-auto border-b border-border px-2 sm:px-4">
      {tabs.map((tab) => (
        <NavLink
          key={tab.label}
          to={tab.to}
          end={'end' in tab}
          className={({ isActive }) => cn('relative flex h-[49px] shrink-0 items-center px-3 font-semibold transition-colors', isActive ? 'text-ink' : 'text-slate-500 hover:text-ink')}
        >
          {({ isActive }) => (
            <>
              {tab.label}
              {isActive && <motion.span layoutId="workspace-tab" transition={spring} className="absolute inset-x-3 bottom-0 h-[3px] rounded-full bg-cobalt" />}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}
