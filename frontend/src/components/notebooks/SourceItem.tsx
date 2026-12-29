import { useState } from 'react';
import { Ellipsis, FileText, Info, Pencil, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ActionMenu } from '@/components/ui/menu';
import { toast } from '@/components/ui/toaster';
import { deleteSource } from '@/lib/library';
import { cn, formatDate } from '@/lib/utils';
import { useSourceStore } from '@/stores/notebookStore';
import { useUIStore } from '@/stores/uiStore';
import type { Source } from '@/types';

interface SourceItemProps {
  source: Source;
  isActive?: boolean;
}

const STATUS: Record<Source['status'], string> = { uploading: 'Uploading', processing: 'Processing', ready: '', error: 'Failed' };

export function SourceItem({ source, isActive }: SourceItemProps) {
  const updateSource = useSourceStore((state) => state.updateSource);
  const confirm = useUIStore((state) => state.confirm);
  const [renaming, setRenaming] = useState(false);
  const pages = source.pageCount ? `${source.pageCount} ${source.pageCount === 1 ? 'page' : 'pages'}` : 'PDF';
  const share = source.lastPage && source.pageCount ? source.lastPage / source.pageCount : 0;

  if (renaming) {
    const finish = (value: string) => {
      if (value.trim()) updateSource(source.id, { title: value.trim() });
      setRenaming(false);
    };
    return (
      <input
        autoFocus
        aria-label="Source name"
        defaultValue={source.title}
        onFocus={(event) => event.target.select()}
        onBlur={(event) => finish(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') finish(event.currentTarget.value);
          if (event.key === 'Escape') setRenaming(false);
        }}
        className="my-1 h-11 w-full rounded-lg bg-white px-3 outline-none ring-2 ring-cobalt"
      />
    );
  }

  return (
    <div className={cn('group relative flex items-start rounded-lg transition-colors', isActive ? 'bg-cobalt-soft' : 'hover:bg-paper-soft')}>
      <Link to={`/notebooks/${source.notebookId}/sources/${source.id}`} aria-current={isActive ? 'page' : undefined} className="flex min-w-0 flex-1 gap-2.5 py-2.5 pl-3">
        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-cobalt" />
        <span className="min-w-0 flex-1">
          <span className="block break-words text-[15px] font-medium leading-snug">{source.title.replace(/\.pdf$/i, '')}</span>
          <span className={cn('text-xs text-slate-500', source.status === 'error' && 'text-red-700')}>{[STATUS[source.status], pages, source.isSample && 'sample'].filter(Boolean).join(', ')}</span>
          {share > 0 && <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-slate-200"><span className="block h-full rounded-full bg-cobalt transition-[width] duration-500" style={{ width: `${share * 100}%` }} /></span>}
        </span>
      </Link>
      <ActionMenu
        align="start"
        trigger={<button type="button" aria-label={`More for ${source.title}`} className="m-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-slate-500 transition hover:bg-white focus-visible:opacity-100 data-[state=open]:opacity-100 md:opacity-0 group-hover:opacity-100"><Ellipsis className="h-4 w-4" /></button>}
        actions={[
          { label: 'Rename', icon: Pencil, onSelect: () => setRenaming(true) },
          { label: 'Details', icon: Info, onSelect: () => toast({ title: source.title, description: [pages, source.size && `${(source.size / 1048576).toFixed(1)} MB`, `added ${formatDate(source.createdAt)}`].filter(Boolean).join(', ') }) },
          { label: 'Remove', icon: Trash2, danger: true, onSelect: () => confirm({ title: `Remove “${source.title}”?`, description: 'The document and its highlights will be removed. Notes you saved from it stay.', action: 'Remove source', onConfirm: () => deleteSource(source.id) }) },
        ]}
      />
    </div>
  );
}

export default SourceItem;
