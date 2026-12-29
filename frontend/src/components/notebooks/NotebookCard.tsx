import { Link } from 'react-router-dom';
import { Trash2, Pencil, ArrowUpRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Notebook } from '@/types';

interface NotebookCardProps {
  notebook: Notebook;
  onDelete?: (id: string) => void;
  onRename?: (notebook: Notebook) => void;
}

const COLOR_CONFIG: Record<string, { dot: string; ring: string }> = {
  cobalt: { dot: 'bg-cobalt', ring: 'hover:border-cobalt/20' },
  lime: { dot: 'bg-lime', ring: 'hover:border-lime/20' },
  apricot: { dot: 'bg-apricot', ring: 'hover:border-apricot/20' },
};

export function NotebookCard({ notebook, onDelete, onRename }: NotebookCardProps) {
  const color = COLOR_CONFIG[notebook.color || 'cobalt'] ?? COLOR_CONFIG.cobalt;

  return (
    <article className={cn('group rounded-xl border border-border bg-paper p-6 transition-all duration-200 hover:shadow-sm', color.ring)}>
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${color.dot}`} />
          <h3 className="font-serif font-semibold text-ink">
            <Link to={`/notebooks/${notebook.id}`} className="text-inherit no-underline hover:text-cobalt">
              {notebook.title}
            </Link>
          </h3>
        </div>
        <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
          <button
            type="button"
            aria-label="Rename notebook"
            onClick={() => onRename?.(notebook)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-paper-soft hover:text-ink"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            aria-label="Delete notebook"
            onClick={() => onDelete?.(notebook.id)}
            className="rounded-md p-1.5 text-slate-400 hover:bg-red-600/10 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
      {notebook.description && (
        <p className="text-sm text-ink-soft mb-4 line-clamp-2">{notebook.description}</p>
      )}
      <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
        <span>
          {notebook.sourceCount} {notebook.sourceCount === 1 ? 'source' : 'sources'} •{' '}
          {notebook.noteCount} {notebook.noteCount === 1 ? 'note' : 'notes'}
        </span>
        <div className="flex items-center gap-2">
          <span>{notebook.updatedAt ? new Date(notebook.updatedAt).toLocaleDateString() : ''}</span>
          <Link
            to={`/notebooks/${notebook.id}`}
            aria-label={`Open ${notebook.title}`}
            className="rounded p-1 text-slate-400 no-underline hover:bg-paper-soft hover:text-cobalt"
          >
            <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </article>
  );
}

export default NotebookCard;
