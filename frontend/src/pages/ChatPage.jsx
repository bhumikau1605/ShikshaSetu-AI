import { useState } from 'react';
import { Sidebar } from '../components/Sidebar';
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
  );
}
