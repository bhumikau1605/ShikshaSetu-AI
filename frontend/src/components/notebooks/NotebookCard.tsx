import { useRef, useState, type DragEvent } from 'react';
import { motion } from 'framer-motion';
import { Archive, ArchiveRestore, Copy, Ellipsis, FilePlus2, LoaderCircle, Pencil, Pin, PinOff, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { CoverArt } from '@/components/notebooks/CoverArt';
import { ActionMenu } from '@/components/ui/menu';
import { Tilt } from '@/components/ui/tilt';
import { useUploadPdf } from '@/hooks/useUploadPdf';
import { duplicateNotebook } from '@/lib/library';
import { spring } from '@/lib/motion';
import { coverTheme } from '@/lib/subject';
import { formatRelative } from '@/lib/utils';
import { useNotebookStore } from '@/stores/notebookStore';
import type { Notebook } from '@/types';

interface NotebookCardProps {
  notebook: Notebook;
  onDelete: () => void;
  onEdit: () => void;
}

/** A notebook as a book with living cover art. Drop a PDF on it to add the file. */
export function NotebookCard({ notebook, onDelete, onEdit }: NotebookCardProps) {
  const theme = coverTheme(notebook);
  const updateNotebook = useNotebookStore((state) => state.updateNotebook);
  const inputRef = useRef<HTMLInputElement>(null);
  const { upload, uploading, error } = useUploadPdf(notebook.id);
  const [dropping, setDropping] = useState(false);
  const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDropping(false);
    const file = event.dataTransfer.files[0];
    if (file) void upload(file);
  };

  const iconButton = 'flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-paper-soft hover:text-ink active:scale-90';

  return (
    <article
      onDragOver={(event) => {
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={onDrop}
    >
      <Tilt>
        <motion.div
          layoutId={`cover-${notebook.id}`}
          transition={spring}
          className="relative h-[300px] overflow-hidden shadow-[0_22px_34px_-20px_rgba(23,25,31,0.55)]"
          style={{ borderRadius: '6px 16px 16px 6px', color: theme.dark ? '#fff' : '#17191f' }}
        >
          <Link to={`/notebooks/${notebook.id}`} className="absolute inset-0 flex flex-col outline-offset-[-6px]" style={{ background: theme.colors.base }}>
            <span className="relative block min-h-0 flex-1 overflow-hidden"><CoverArt theme={theme} /></span>
            <span className="pb-5 pl-8 pr-5 pt-5">
              <span className="block font-serif text-[27px] leading-[1.08]">{notebook.title}</span>
              <span className="mt-2 block text-sm opacity-85">
                {plural(notebook.sourceCount, 'source')}, {plural(notebook.noteCount, 'note')}
              </span>
            </span>
          </Link>
          <span className="pointer-events-none absolute inset-y-0 left-0 w-3.5 border-r border-black/20 bg-black/15" />
          {notebook.pinned && <span aria-label="Pinned" className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full bg-white text-ink"><Pin className="h-4 w-4 fill-current" /></span>}
          {(dropping || uploading) && (
            <span className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-ink/85 text-center font-semibold text-white">
              {uploading ? <LoaderCircle className="h-8 w-8 animate-spin" /> : <FilePlus2 className="h-8 w-8" />}
              {uploading ? 'Adding your PDF' : 'Drop to add this PDF'}
            </span>
          )}
        </motion.div>
      </Tilt>
      <div className="mt-3 flex items-center">
        <p className="min-w-0 flex-1 truncate text-sm text-slate-500">
          {[notebook.subject, notebook.isSample ? 'sample' : `updated ${formatRelative(notebook.updatedAt).toLowerCase()}`].filter(Boolean).join(', ')}
        </p>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void upload(file);
          }}
        />
        <button type="button" aria-label={`Add a PDF to ${notebook.title}`} title="Add a PDF" onClick={() => inputRef.current?.click()} className={iconButton}>
          <FilePlus2 className="h-[18px] w-[18px]" />
        </button>
        <ActionMenu
          trigger={<button type="button" aria-label={`More for ${notebook.title}`} className={iconButton}><Ellipsis className="h-[18px] w-[18px]" /></button>}
          actions={[
            { label: 'Edit details', icon: Pencil, onSelect: onEdit },
            { label: notebook.pinned ? 'Unpin' : 'Pin to the top', icon: notebook.pinned ? PinOff : Pin, onSelect: () => updateNotebook(notebook.id, { pinned: !notebook.pinned }) },
            { label: 'Duplicate', icon: Copy, onSelect: () => void duplicateNotebook(notebook.id) },
            { label: notebook.archived ? 'Move out of the archive' : 'Archive', icon: notebook.archived ? ArchiveRestore : Archive, onSelect: () => updateNotebook(notebook.id, { archived: !notebook.archived, pinned: false }) },
            { label: 'Delete', icon: Trash2, onSelect: onDelete, danger: true },
          ]}
        />
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </article>
  );
}

export default NotebookCard;
