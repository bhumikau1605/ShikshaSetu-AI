import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { motion } from 'framer-motion';
import { Menu, Mic, Search } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { AppSidebar } from '@/components/layout/AppSidebar';
import { CommandMenu } from '@/components/layout/CommandMenu';
import { Logo } from '@/components/layout/Logo';
import { CreateNotebookDialog } from '@/components/notebooks/CreateNotebookDialog';
import { SpeechPlayer } from '@/components/study/SpeechPlayer';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DialogOverlay, DialogPortal } from '@/components/ui/dialog';
import { VoiceControl } from '@/components/voice/VoiceControl';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useStudyTimer } from '@/hooks/useStudyTimer';
import { settle } from '@/lib/motion';
import { useSettingsStore } from '@/stores/settingsStore';
import { useUIStore } from '@/stores/uiStore';

const SIDEBAR_WIDTH = 248;
const RAIL_WIDTH = 68;
const TOP_BAR_HEIGHT = 57;

export function AppShell({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const drawerOpen = useUIStore((state) => state.mobileDrawerOpen);
  const setDrawerOpen = useUIStore((state) => state.setMobileDrawerOpen);
  const setVoiceOpen = useUIStore((state) => state.setVoiceOpen);
  const setSearchOpen = useUIStore((state) => state.setSearchOpen);
  const isMobile = !useMediaQuery('(min-width: 768px)');
  const isWide = useMediaQuery('(min-width: 1100px)');
  const mainRef = useRef<HTMLElement>(null);

  // A notebook starts with icons only, because the learning area needs the room. Each choice is remembered.
  const workspaceId = pathname.match(/^\/notebooks\/([^/]+)/)?.[1];
  const place = workspaceId ? 'notebook' : 'browse';
  const { sidebarOpen, update: updateSettings } = useSettingsStore();
  const collapsed = !isWide || !sidebarOpen[place];
  useStudyTimer(workspaceId);

  useEffect(() => {
    mainRef.current?.scrollTo(0, 0);
  }, [pathname]);

  useEffect(() => {
    if (!isMobile) setDrawerOpen(false);
  }, [isMobile, setDrawerOpen]);

  return (
    <div
      className="flex h-dvh flex-col overflow-hidden bg-paper text-ink md:flex-row"
      style={{ '--shell-top': isMobile ? `${TOP_BAR_HEIGHT}px` : '0px' } as CSSProperties}
    >
      {isMobile ? (
        <header className="flex shrink-0 items-center gap-1 border-b border-border px-2" style={{ height: TOP_BAR_HEIGHT }}>
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setDrawerOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-lg transition hover:bg-paper-soft"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link to="/" className="flex h-11 flex-1 items-center gap-2.5 font-serif text-xl">
            <span className="text-cobalt"><Logo /></span> ShikshaSetu
          </Link>
          <button
            type="button"
            aria-label="Search"
            onClick={() => setSearchOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-lg transition hover:bg-paper-soft"
          >
            <Search className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Voice commands"
            onClick={() => setVoiceOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-lg transition hover:bg-paper-soft"
          >
            <Mic className="h-5 w-5" />
          </button>
        </header>
      ) : (
        <aside
          className="shrink-0 overflow-hidden bg-navy-deep transition-[width] duration-200 ease-out motion-reduce:transition-none"
          style={{ width: collapsed ? RAIL_WIDTH : SIDEBAR_WIDTH }}
        >
          <AppSidebar collapsed={collapsed} onToggle={isWide ? () => updateSettings({ sidebarOpen: { ...sidebarOpen, [place]: collapsed } }) : undefined} />
        </aside>
      )}

      <main ref={mainRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto">
        <motion.div
          key={workspaceId ? `/notebooks/${workspaceId}` : pathname}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={settle}
          className="min-h-full"
        >
          {children}
        </motion.div>
      </main>

      <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogPortal>
          <DialogOverlay />
          <DialogPrimitive.Content
            aria-describedby={undefined}
            className="fixed inset-y-0 left-0 z-50 w-72 bg-navy-deep shadow-panel outline-none data-[state=open]:animate-drawer-in data-[state=closed]:animate-drawer-out"
          >
            <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
            <AppSidebar onNavigate={() => setDrawerOpen(false)} />
          </DialogPrimitive.Content>
        </DialogPortal>
      </DialogPrimitive.Root>

      <CommandMenu />
      <VoiceControl />
      <SpeechPlayer />
      <ConfirmDialog />
      <CreateNotebookDialog />
    </div>
  );
}
