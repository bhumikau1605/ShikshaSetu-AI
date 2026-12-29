import {
  BarChart3, BookOpen, Compass, House, Layers, ListChecks, NotebookPen, Settings, Workflow, type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

/** The sidebar keeps these groups apart with a thin line. */
export const NAV_GROUPS: NavItem[][] = [
  [
    { to: '/', label: 'Home', icon: House },
    { to: '/notebooks', label: 'My Notebooks', icon: BookOpen },
    { to: '/explore', label: 'Explore', icon: Compass },
  ],
  [
    { to: '/notes', label: 'Notes', icon: NotebookPen },
    { to: '/flashcards', label: 'Flashcards', icon: Layers },
    { to: '/practice', label: 'Practice', icon: ListChecks },
    { to: '/visualizer', label: 'Concept Visualizer', icon: Workflow },
    { to: '/progress', label: 'Progress', icon: BarChart3 },
  ],
];

export const NAV_ITEMS = NAV_GROUPS.flat();

export const SETTINGS_ITEM: NavItem = { to: '/settings', label: 'Settings', icon: Settings };
