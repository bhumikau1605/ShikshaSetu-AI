import type { ReactNode } from 'react';
import { Mic, PanelLeftClose, PanelLeftOpen, Plus, Search, type LucideIcon } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Logo } from '@/components/layout/Logo';
import { Tooltip } from '@/components/ui/tooltip';
import { NAV_GROUPS, SETTINGS_ITEM, type NavItem } from '@/lib/navigation';
import { cn } from '@/lib/utils';
import { useUIStore } from '@/stores/uiStore';

interface AppSidebarProps {
  /** Icons only. */
  collapsed?: boolean;
  onNavigate?: () => void;
  /** Shows the button that opens or closes the sidebar. */
  onToggle?: () => void;
}

/** Every row puts its icon in the same 44px column, so nothing shifts when the names appear. */
const ROW = 'relative flex h-10 w-full shrink-0 items-center rounded-lg text-left text-[15px] font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#a9bbff]';
const QUIET = 'text-white/70 hover:bg-white/8 hover:text-white';

export function AppSidebar({ collapsed = false, onNavigate, onToggle }: AppSidebarProps) {
  const { pathname } = useLocation();
  const { setSearchOpen, setVoiceOpen, setCreateNotebookOpen } = useUIStore();

  const isActive = (to: string) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`));

  const content = (Icon: LucideIcon, label: string, extra?: ReactNode) => (
    <>
      <span className="flex w-11 shrink-0 justify-center"><Icon className="h-5 w-5" strokeWidth={1.8} /></span>
      <span className={cn('whitespace-nowrap', collapsed && 'sr-only')}>{label}</span>
      {!collapsed && extra}
    </>
  );

  const button = (Icon: LucideIcon, label: string, onClick: () => void, className = QUIET, extra?: ReactNode) => (
    <Tooltip label={label} enabled={collapsed}>
      <button type="button" onClick={() => { onNavigate?.(); onClick(); }} className={cn(ROW, className)}>{content(Icon, label, extra)}</button>
    </Tooltip>
  );

  const link = (item: NavItem) => {
    const active = isActive(item.to);
    return (
      <Tooltip key={item.to} label={item.label} enabled={collapsed}>
        <Link to={item.to} onClick={onNavigate} aria-current={active ? 'page' : undefined} className={cn(ROW, active ? 'bg-white/14 text-white [&_svg]:text-lime' : QUIET)}>
          {content(item.icon, item.label)}
        </Link>
      </Tooltip>
    );
  };

  return (
    <div className="flex h-full flex-col overflow-y-auto overflow-x-hidden bg-navy-deep p-3 text-white">
      <div className="mb-4 flex h-10 shrink-0 items-center">
        <Link to="/" onClick={onNavigate} aria-label="ShikshaSetu home" className="flex h-10 min-w-0 flex-1 items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#a9bbff]">
          <span className="flex w-11 shrink-0 justify-center text-[#a9bbff]"><Logo /></span>
          <span className={cn('whitespace-nowrap font-serif text-[22px]', collapsed && 'sr-only')}>ShikshaSetu</span>
        </Link>
        {onToggle && !collapsed && (
          <button type="button" aria-label="Close sidebar" title="Close sidebar" onClick={onToggle} className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors', QUIET)}><PanelLeftClose className="h-5 w-5" strokeWidth={1.8} /></button>
        )}
      </div>

      {button(Plus, 'New notebook', () => setCreateNotebookOpen(true), 'bg-white font-semibold text-ink hover:bg-lime')}
      <div className="mt-2 flex flex-col gap-0.5">
        {button(Search, 'Search', () => setSearchOpen(true), QUIET, <kbd className="ml-auto pr-3 font-sans text-xs text-white/55">Ctrl K</kbd>)}
        {button(Mic, 'Voice commands', () => setVoiceOpen(true))}
      </div>

      <nav aria-label="Main navigation" className="flex flex-1 flex-col">
        {NAV_GROUPS.map((group) => (
          <div key={group[0].to} className="mt-3 flex flex-col gap-0.5 border-t border-white/12 pt-3">{group.map(link)}</div>
        ))}
        <div className="mt-auto flex flex-col gap-0.5 pt-3">
          {link(SETTINGS_ITEM)}
          {onToggle && collapsed && button(PanelLeftOpen, 'Open sidebar', onToggle)}
        </div>
      </nav>
    </div>
  );
}
