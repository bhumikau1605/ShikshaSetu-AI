import { BookOpen, Plus, X } from 'lucide-react';
import { SessionItem } from './SessionItem';

export function Sidebar({
  sessions,
  activeSessionId,
  loading,
  open,
  onClose,
  onNewChat,
  onSelectSession,
  onRenameSession,
  onRequestDelete,
}) {
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-800 bg-slate-900 transition-transform duration-200 md:static md:translate-x-0 ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-slate-100">ShikshaSetu AI</h1>
              <p className="text-[11px] text-slate-400">Accessible Learning</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 md:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-3">
          <button
            type="button"
            onClick={() => {
              onNewChat();
              onClose();
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-3">
          <p className="mb-2 px-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Saved Chats
          </p>

          {loading ? (
            <div className="space-y-2 px-1">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-9 animate-pulse rounded-lg bg-slate-800/70" />
              ))}
            </div>
          ) : sessions.length === 0 ? (
            <p className="px-2 py-4 text-center text-xs text-slate-500">
              No chats yet. Start a new chat!
            </p>
          ) : (
            <div className="space-y-1">
              {sessions.map((session) => (
                <SessionItem
                  key={session.id}
                  session={session}
                  isActive={session.id === activeSessionId}
                  onSelect={(id) => {
                    onSelectSession(id);
                    onClose();
                  }}
                  onRename={onRenameSession}
                  onDelete={onRequestDelete}
                />
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-slate-800 px-4 py-3 text-[11px] text-slate-500">
          Chats are saved in Supabase PostgreSQL. Memory &amp; RAG enabled.
        </div>
      </aside>
    </>
  );
}
