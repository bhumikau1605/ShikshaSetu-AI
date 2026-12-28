import { useState } from 'react';
import { FileText, MessageSquare } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ChatPage } from './pages/ChatPage';
import { PdfReaderPage } from './pages/PdfReaderPage';

export default function App() {
  const [page, setPage] = useState('pdf');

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

      <ErrorBoundary key={page}>
        {page === 'pdf' ? <PdfReaderPage /> : <ChatPage />}
      </ErrorBoundary>
    </div>
  );
}
