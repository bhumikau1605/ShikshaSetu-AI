import { useState } from 'react';
import { Sidebar } from '../components/Sidebar';
import { SessionItem } from '../components/SessionItem';
import { ChatWindow } from '../components/ChatWindow';
import { ConfirmModal } from '../components/ConfirmModal';
import { useChatSessions } from '../hooks/useChatSessions';

export function ChatPage() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);

  const {
    sessions,
    activeSession,
    activeSessionId,
    messages,
    sessionSummary,
    activePace,
    memoryMode,
    setMemoryMode,
    modelTier,
    setModelTier,
    loadingSessions,
    loadingMessages,
    sending,
    error,
    clearError,
    selectSession,
    createNewSession,
    renameSession,
    deleteSession,
    sendMessage,
  } = useChatSessions();

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    await deleteSession(pendingDelete.id);
    setPendingDelete(null);
  };

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-slate-950">
      {/* Collapsible sidebar (desktop: hidden by default, show compact indicator) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-slate-800 bg-slate-900 transition-transform duration-200 md:static md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5 shrink-0">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 6.253v13m0-13C10.832 8.068 9.246 9.121 7.64 9.925c-1.616.803-2.858 2.122-3.668 3.86a15.3 15.3 0 001.073 4.337c1.212 2.535 3.525 4.43 6.24 5.08 2.71.655 5.695.655 8.406 0 2.715-.65 5.028-2.545 6.24-5.08a15.3 15.3 0 001.073-4.337c-.81-1.736-2.052-3.057-3.668-3.86a15.2 15.2 0 00-3.668-1.073c-2.602-.3-5.213-.602-7.813-.901zm0 13.127a15.3 15.3 0 01-1.073-4.337c-.81-1.736-2.052-3.057-3.668-3.86a15.2 15.2 0 01-3.668-1.073c-2.602-.3-5.213-.602-7.813-.901zm0-13.127a15.3 15.3 0 001.073 4.337c.81 1.736 2.052 3.057 3.668 3.86a15.2 15.2 0 003.668 1.073c2.602.3 5.213.602 7.813.901z"></path></svg>
            </div>
            <div>
              <h1 className="text-sm font-semibold text-slate-100">ShikshaSetu AI</h1>
              <p className="text-[11px] text-slate-400">Accessible Learning</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close sidebar"
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 md:hidden"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12"></path></svg>
          </button>
        </div>

        <div className="p-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              createNewSession();
              setSidebarOpen(false);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-500"
          >
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4"></path></svg>
            New Chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-3 shrink-0">
          <p className="mb-2 px-2 text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Saved Chats
          </p>

          {loadingSessions ? (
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
                    selectSession(id);
                    setSidebarOpen(false);
                  }}
                  onRename={renameSession}
                  onDelete={setPendingDelete}
                />
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-slate-800 px-4 py-3 text-[11px] text-slate-500 shrink-0">
          Messages saved in PostgreSQL + pgvector
        </div>
      </aside>

      {/* Mobile overlay backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Main content - full width */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex items-center gap-3 border-b border-slate-800 bg-slate-950 px-4 py-3 shrink-0 md:hidden">
          <button
            type="button"
            aria-label="Toggle sidebar"
            onClick={() => setSidebarOpen((o) => !o)}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6h16M4 12h16M4 18h16"></path></svg>
          </button>
          <h2 className="text-sm font-semibold text-slate-100 truncate">
            {activeSession ? activeSession.title : 'ShikshaSetu AI'}
          </h2>
        </div>

        <ChatWindow
          session={activeSession}
          messages={messages}
          sessionSummary={sessionSummary}
          activePace={activePace}
          memoryMode={memoryMode}
          onToggleMemoryMode={() => setMemoryMode((m) => (m === 'memory' ? 'stateless' : 'memory'))}
          modelTier={modelTier}
          onChangeModelTier={setModelTier}
          loadingMessages={loadingMessages}
          sending={sending}
          error={error}
          onClearError={clearError}
          onOpenSidebar={() => setSidebarOpen(true)}
          onSendMessage={sendMessage}
        />

        <ConfirmModal
          open={Boolean(pendingDelete)}
          title="Delete chat?"
          message={`"${pendingDelete?.title || 'This chat'}" and all its messages will be permanently deleted from the database.`}
          onCancel={() => setPendingDelete(null)}
          onConfirm={handleConfirmDelete}
        />
      </main>
    </div>
  );
}
