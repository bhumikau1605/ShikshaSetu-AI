import { useEffect, useRef, useState } from 'react';
import Highlight from '@tiptap/extension-highlight';
import { EditorContent, useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { BookOpen, Bold, Code2, Heading2, Highlighter, Italic, List, ListOrdered, Quote, Redo2, Trash2, Undo2, Volume2, type LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { readPassage } from '@/lib/studyActions';
import { cn } from '@/lib/utils';
import { useNoteStore, useSourceStore } from '@/stores/notebookStore';
import { useStudyStore } from '@/stores/studyStore';
import type { Note } from '@/types';

const SAVE_DELAY = 400;

const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const toHtml = (note: Note) => note.html ?? note.content.split(/\n{2,}/).map((part) => `<p>${escapeHtml(part).replace(/\n/g, '<br>')}</p>`).join('');

function Toolbar({ editor }: { editor: Editor }) {
  const tools: [string, LucideIcon, () => void, boolean][] = [
    ['Heading', Heading2, () => editor.chain().focus().toggleHeading({ level: 2 }).run(), editor.isActive('heading')],
    ['Bold', Bold, () => editor.chain().focus().toggleBold().run(), editor.isActive('bold')],
    ['Italic', Italic, () => editor.chain().focus().toggleItalic().run(), editor.isActive('italic')],
    ['Highlight', Highlighter, () => editor.chain().focus().toggleHighlight().run(), editor.isActive('highlight')],
    ['Bullet list', List, () => editor.chain().focus().toggleBulletList().run(), editor.isActive('bulletList')],
    ['Numbered list', ListOrdered, () => editor.chain().focus().toggleOrderedList().run(), editor.isActive('orderedList')],
    ['Quote', Quote, () => editor.chain().focus().toggleBlockquote().run(), editor.isActive('blockquote')],
    ['Code block', Code2, () => editor.chain().focus().toggleCodeBlock().run(), editor.isActive('codeBlock')],
    ['Undo', Undo2, () => editor.chain().focus().undo().run(), false],
    ['Redo', Redo2, () => editor.chain().focus().redo().run(), false],
  ];
  return (
    <div role="toolbar" aria-label="Formatting" className="flex flex-wrap gap-0.5">
      {tools.map(([label, Icon, run, active]) => (
        <button key={label} type="button" aria-label={label} title={label} aria-pressed={active} onMouseDown={(event) => event.preventDefault()} onClick={run} className={cn('flex h-10 w-10 items-center justify-center rounded-lg transition hover:bg-paper-soft active:scale-90', active && 'bg-ink text-white hover:bg-ink')}>
          <Icon className="h-[17px] w-[17px]" />
        </button>
      ))}
    </div>
  );
}

/** A quiet page to write on. Saves by itself. Give it a key of the note id. */
export function NoteEditor({ note, onDelete }: { note: Note; onDelete: () => void }) {
  const navigate = useNavigate();
  const updateNote = useNoteStore((state) => state.updateNote);
  const source = useSourceStore((state) => state.sources.find((item) => item.id === note.sourceId));
  const jumpTo = useStudyStore((state) => state.jumpTo);
  const [title, setTitle] = useState(note.title);
  const pending = useRef<Partial<Note>>({});
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const flush = () => {
    clearTimeout(timer.current);
    if (Object.keys(pending.current).length) updateNote(note.id, { ...pending.current, updatedAt: new Date().toISOString() });
    pending.current = {};
  };
  const save = (changes: Partial<Note>) => {
    pending.current = { ...pending.current, ...changes };
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY);
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);

  const editor = useEditor({
    extensions: [StarterKit, Highlight],
    content: toHtml(note),
    shouldRerenderOnTransaction: true,
    editorProps: { attributes: { class: 'note-body', 'aria-label': 'Note' } },
    onUpdate: ({ editor: current }) => save({ html: current.getHTML(), content: current.getText({ blockSeparator: '\n\n' }) }),
  });

  return (
    <article className="mx-auto w-full max-w-[720px] px-5 pb-24 pt-6 sm:px-8">
      <div className="mb-6 flex flex-wrap items-center gap-1 border-b border-border pb-3">
        {editor && <Toolbar editor={editor} />}
        <div className="ml-auto flex">
        <button type="button" aria-label="Read note aloud" title="Listen" onClick={() => readPassage(editor?.getText({ blockSeparator: '. ' }) ?? '', title)} className="flex h-10 w-10 items-center justify-center rounded-lg transition hover:bg-paper-soft"><Volume2 className="h-[18px] w-[18px]" /></button>
        <button type="button" aria-label="Delete note" title="Delete" onClick={onDelete} className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-700"><Trash2 className="h-[18px] w-[18px]" /></button>
        </div>
      </div>
      <input
        aria-label="Note title"
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
          save({ title: event.target.value.trim() || 'Untitled note' });
        }}
        placeholder="Untitled note"
        className="mb-3 w-full bg-transparent font-serif text-[clamp(28px,4vw,40px)] leading-tight outline-none placeholder:text-slate-300"
      />
      {source && (
        <button
          type="button"
          onClick={() => {
            if (note.page) jumpTo(source.id, note.page);
            navigate(`/notebooks/${note.notebookId}/sources/${source.id}`);
          }}
          className="mb-6 flex items-center gap-2 text-sm font-semibold text-cobalt hover:underline"
        >
          <BookOpen className="h-4 w-4" /> {source.title.replace(/\.pdf$/i, '')}{note.page ? `, page ${note.page}` : ''}
        </button>
      )}
      <EditorContent editor={editor} />
    </article>
  );
}
