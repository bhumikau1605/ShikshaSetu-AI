import { useState } from 'react';
import { Check, MessageSquare, Pencil, Trash2, X } from 'lucide-react';

export function SessionItem({ session, isActive, onSelect, onRename, onDelete }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(session.title);

  const commitRename = () => {
    const trimmed = draft.trim();
    if (trimmed && trimmed !== session.title) {
      onRename(session.id, trimmed);
    }
    setEditing(false);
  };

  if (editing) {
    return (
      <div className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1.5">
        <input
          value={draft}
          autoFocus
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commitRename();
            if (e.key === 'Escape') {
              setDraft(session.title);
              setEditing(false);
            }
          }}
          className="min-w-0 flex-1 bg-transparent text-sm text-slate-100 outline-none"
        />
        <button
          type="button"
          aria-label="Save title"
          onClick={commitRename}
          className="rounded p-1 text-emerald-400 hover:bg-slate-700"
        >
          <Check className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Cancel rename"
          onClick={() => {
            setDraft(session.title);
            setEditing(false);
          }}
          className="rounded p-1 text-slate-400 hover:bg-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  return (
    <div
      className={`group flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm transition ${
        isActive
          ? 'bg-indigo-600/20 text-indigo-100 ring-1 ring-indigo-500/40'
          : 'text-slate-300 hover:bg-slate-800/80'
      }`}
    >
      <button
        type="button"
        onClick={() => onSelect(session.id)}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <MessageSquare className="h-4 w-4 shrink-0 text-slate-400" />
        <span className="truncate">{session.title}</span>
      </button>

      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
        <button
          type="button"
          aria-label="Rename chat"
          onClick={() => {
            setDraft(session.title);
            setEditing(true);
          }}
          className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-slate-100"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label="Delete chat"
          onClick={() => onDelete(session)}
          className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-rose-400"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
