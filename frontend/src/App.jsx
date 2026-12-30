import { useState } from 'react';
import { FileText, MessageSquare } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ChatPage } from './pages/ChatPage';
import { PdfReaderPage } from './pages/PdfReaderPage';
import { AppProvider } from './context/AppContext';

const NAV_ITEMS = [
  { id: 'chat', label: 'Chat', icon: <MessageSquare className="h-3.5 w-3.5" /> },
  { id: 'pdf', label: 'PDF Reader', icon: <FileText className="h-3.5 w-3.5" /> },
];

export default function App() {
  const [page, setPage] = useState('pdf');
  const [pdfViewNonce, setPdfViewNonce] = useState(0);

  const handleNav = (id) => {
    setPage(id);
    // Re-clicking the PDF Reader nav item must return to the reader
    // even when the PDF page is already active (the view may be on an
    // AI tab). The nonce guarantees the effect re-runs.
    if (id === 'pdf') setPdfViewNonce((n) => n + 1);
  };

  return (
    <AppProvider>
      <div className="flex h-screen flex-col overflow-hidden bg-slate-950 text-slate-100">
        <nav className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-950 px-4 py-2">
          <span className="text-xs font-semibold tracking-wide text-slate-300">ShikshaSetu AI</span>
          <div className="flex items-center gap-1 rounded-lg bg-slate-900 p-1 overflow-x-auto">
            {NAV_ITEMS.map((item) => {
              const isActive = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNav(item.id)}
                  className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition whitespace-nowrap ${
                    isActive
                      ? 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {item.icon}
                  <span className="ml-1">{item.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <ErrorBoundary key={page}>
          {page === 'chat' ? <ChatPage /> : <PdfReaderPage initialView="reader" viewNonce={pdfViewNonce} />}
        </ErrorBoundary>
      </div>
    </AppProvider>
  );
}
