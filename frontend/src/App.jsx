import { useState } from 'react';
import { FileText, MessageSquare } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { ChatWindow } from './components/ChatWindow';
import { ConfirmModal } from './components/ConfirmModal';
import { useChatSessions } from './hooks/useChatSessions';
import { PdfReaderPage } from './pages/PdfReaderPage';

export default function App() {
  const [page, setPage] = useState('pdf');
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
    <div className="flex h-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
      <nav className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950 px-4 py-2">
        <span className="text-xs font-semibold tracking-wide text-slate-300">ShikshaSetu AI</span>
        <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1">
          <button
            type="button"
            onClick={() => setPage('chat')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              page === 'chat'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Chat
          </button>
          <button
            type="button"
            onClick={() => setPage('pdf')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              page === 'pdf'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            PDF Reader
          </button>
        </div>
      </nav>

      {page === 'pdf' ? (
        <PdfReaderPage />
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <Sidebar
            sessions={sessions}
            activeSessionId={activeSessionId}
            loading={loadingSessions}
            open={sidebarOpen}
            onClose={() => setSidebarOpen(false)}
            onNewChat={createNewSession}
            onSelectSession={selectSession}
            onRenameSession={renameSession}
            onRequestDelete={setPendingDelete}
          />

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
        </div>
      )}
    </div>
  );
}
