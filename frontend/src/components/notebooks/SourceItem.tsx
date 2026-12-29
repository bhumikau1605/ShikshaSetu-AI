import { Link } from 'react-router-dom';
import { FileText, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Source } from '@/types';

interface SourceItemProps {
  source: Source;
  isActive?: boolean;
}

export function SourceItem({ source, isActive }: SourceItemProps) {
  const statusColors: Record<string, string> = {
    uploading: 'bg-cobalt/10 text-cobalt border-cobalt/20',
    processing: 'bg-amber/10 text-amber border-amber/20',
    ready: 'bg-lime/10 text-lime border-lime/20',
    error: 'bg-red/10 text-red border-red/20',
  };

  return (
    <Link
      to={`/notebooks/${source.notebookId}/sources/${source.id}`}
      aria-current={isActive ? 'page' : undefined}
      className={cn(
        'flex items-center gap-3 rounded-lg border px-3 py-2.5 text-sm no-underline transition-all duration-200',
        isActive
          ? 'border-cobalt/20 bg-cobalt/5 text-cobalt'
          : 'border-transparent hover:border-border hover:bg-paper-soft',
        statusColors[source.status]
      )}
    >
      <FileText className="h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate font-medium text-ink">{source.title}</span>
          <span className={`rounded border px-2 py-0.5 text-[10px] font-medium ${statusColors[source.status]}`}>
            {source.status}
          </span>
        </div>
        {source.pageCount && <p className="text-[11px] text-slate-500">{source.pageCount} pages</p>}
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
    </Link>
  );
}

export default SourceItem;
