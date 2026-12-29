import { useEffect, useRef, type PointerEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, BookX, MessageCircle, PanelRightClose, X } from 'lucide-react';
import { Link, Outlet, useParams } from 'react-router-dom';
import { SourceItem } from '@/components/notebooks/SourceItem';
import { UploadZone } from '@/components/notebooks/UploadZone';
import { CompanionPanel } from '@/components/study/CompanionPanel';
import { TranslatePanel } from '@/components/study/TranslatePanel';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { WorkspaceTabs } from '@/components/study/WorkspaceTabs';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { spring } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { useNotebookStore, useSourceStore } from '@/stores/notebookStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useStudyStore, type PanelTab } from '@/stores/studyStore';

const MIN_PANEL = 320;
const MAX_PANEL = 560;
const TABS: { value: PanelTab; label: string }[] = [
  { value: 'companion', label: 'Companion' },
  { value: 'translate', label: 'Translate' },
];

function StudyPanel({ notebookId, onClose, isSheet }: { notebookId: string; onClose: () => void; isSheet: boolean }) {
  const tab = useStudyStore((state) => state.panelTab);
  const openPanel = useStudyStore((state) => state.openPanel);
  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex shrink-0 items-center gap-5 border-b border-border pl-5 pr-2">
        {TABS.map((item) => (
          <button key={item.value} type="button" aria-pressed={tab === item.value} onClick={() => openPanel(item.value)} className={cn('relative h-[49px] font-semibold transition-colors', tab === item.value ? 'text-ink' : 'text-slate-500 hover:text-ink')}>
            {item.label}
            {tab === item.value && <motion.span layoutId="panel-tab" transition={spring} className="absolute inset-x-0 bottom-0 h-[3px] rounded-full bg-cobalt" />}
          </button>
        ))}
        <button type="button" aria-label="Close study panel" title="Close panel" onClick={onClose} className="ml-auto flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-paper-soft hover:text-ink">
          {isSheet ? <X className="h-5 w-5" /> : <PanelRightClose className="h-[18px] w-[18px]" />}
        </button>
      </div>
      <div className="min-h-0 flex-1">{tab === 'companion' ? <CompanionPanel notebookId={notebookId} /> : <TranslatePanel notebookId={notebookId} />}</div>
    </div>
  );
}

/** Sources, learning area and study panel. The middle changes with the tab; the rest stays put. */
export function NotebookWorkspacePage() {
  const { id = '', sourceId } = useParams();
  const notebook = useNotebookStore((state) => state.notebooks.find((item) => item.id === id));
  const allSources = useSourceStore((state) => state.sources);
  const panelOpen = useStudyStore((state) => state.panelOpen);
  const openPanel = useStudyStore((state) => state.openPanel);
  const panelTab = useStudyStore((state) => state.panelTab);
  const closePanel = useStudyStore((state) => state.closePanel);
  const panelWidth = useSettingsStore((state) => state.panelWidth);
  const update = useSettingsStore((state) => state.update);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const panelRef = useRef<HTMLDivElement>(null);
  const width = useRef(panelWidth);

  useEffect(() => {
    if (!isDesktop) closePanel();
  }, [closePanel, id, isDesktop]);

  if (!notebook) {
    return (
      <EmptyState icon={BookX} title="Notebook not found" action={<Button asChild><Link to="/notebooks">Back to my notebooks</Link></Button>}>
        It may have been removed from your library.
      </EmptyState>
    );
  }
  const sources = allSources.filter((source) => source.notebookId === id);

  const onResize = (event: PointerEvent<HTMLButtonElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !panelRef.current) return;
    width.current = Math.min(MAX_PANEL, Math.max(MIN_PANEL, window.innerWidth - event.clientX));
    panelRef.current.style.width = `${width.current}px`;
  };

  return (
    <div className="flex h-[calc(100dvh-var(--shell-top,0px))] overflow-hidden">
      <aside className="hidden w-[224px] shrink-0 flex-col overflow-y-auto border-r border-border px-3 py-4 xl:flex">
        <Link to="/notebooks" className="mb-4 flex h-9 items-center gap-2 px-2 text-sm font-medium text-slate-500 transition hover:text-ink"><ArrowLeft className="h-4 w-4" /> All notebooks</Link>
        <h2 className="mb-4 px-2 text-[21px]">{notebook.title}</h2>
        <div className="space-y-0.5">
          {sources.map((source) => <SourceItem key={source.id} source={source} isActive={source.id === sourceId} />)}
        </div>
        <div className="mt-4"><UploadZone notebookId={notebook.id} /></div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <WorkspaceTabs notebook={notebook} sources={sources} />
        <div className="min-h-0 flex-1 overflow-y-auto"><Outlet /></div>
      </div>

      {isDesktop ? (
        panelOpen && (
          <div ref={panelRef} className="relative shrink-0 border-l border-border" style={{ width: panelWidth }}>
            <button
              type="button"
              aria-label="Resize study panel. Use the left and right arrow keys."
              onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
              onPointerMove={onResize}
              onPointerUp={() => update({ panelWidth: width.current })}
              onKeyDown={(event) => {
                const step = event.key === 'ArrowLeft' ? 24 : event.key === 'ArrowRight' ? -24 : 0;
                if (step) update({ panelWidth: Math.min(MAX_PANEL, Math.max(MIN_PANEL, panelWidth + step)) });
              }}
              className="absolute inset-y-0 -left-1.5 z-10 w-3 cursor-col-resize touch-none transition-colors hover:bg-cobalt/25 active:bg-cobalt/40"
            />
            <StudyPanel notebookId={notebook.id} onClose={closePanel} isSheet={false} />
          </div>
        )
      ) : (
        <AnimatePresence>
          {panelOpen && (
            <motion.div key="sheet" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '105%' }} transition={spring} className="fixed inset-x-0 bottom-0 z-40 h-[78dvh] overflow-hidden rounded-t-3xl shadow-panel">
              <StudyPanel notebookId={notebook.id} onClose={closePanel} isSheet />
            </motion.div>
          )}
        </AnimatePresence>
      )}
      {!panelOpen && (
        <motion.button
          type="button"
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          whileHover={{ scale: 1.06 }}
          transition={spring}
          aria-label="Open study panel"
          onClick={() => openPanel(panelTab)}
          className="fixed bottom-5 right-5 z-30 flex h-14 items-center gap-2 rounded-full bg-cobalt px-5 font-semibold text-white shadow-panel"
        >
          <MessageCircle className="h-5 w-5" /> Companion
        </motion.button>
      )}
    </div>
  );
}
