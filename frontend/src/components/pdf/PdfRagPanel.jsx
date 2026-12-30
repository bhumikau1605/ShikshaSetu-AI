import { useCallback, useEffect, useRef, useState } from 'react';
import { Bot, Loader2, Send, Sparkles } from 'lucide-react';
import { chatApi } from '../../services/api';
import { MessageContent } from '../MessageContent';
import { PaceBadge } from '../PaceBadge';

const QUICK_PROMPTS = [
  'Summarize key points',
  'Explain in simple Hinglish',
];

export function PdfRagPanel({ pdf, onJumpToPage, explainRequest, onClearExplain }) {
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pace, setPace] = useState(null);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const bottomRef = useRef(null);
  const lastExplainTsRef = useRef(null);
  const activePdfIdRef = useRef(pdf?.id || null);
  const refreshTimerRef = useRef(null);

  const clearPendingRefresh = useCallback(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    activePdfIdRef.current = pdf?.id || null;
    clearPendingRefresh();
  }, [pdf?.id, clearPendingRefresh]);

  useEffect(() => clearPendingRefresh, [clearPendingRefresh]);

  useEffect(() => {
    if (!pdf?.id) {
      setSessionId(null);
      setMessages([]);
      setPace(null);
      return undefined;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await chatApi.listSessions('default', pdf.id);
        const existing = (res.sessions || [])[0];
        if (cancelled) return;
        if (existing) {
          setSessionId(existing.id);
          const detail = await chatApi.getSession(existing.id);
          if (!cancelled) {
            setMessages(detail.messages || []);
            setPace(detail.pace || null);
          }
        } else {
          setSessionId(null);
          setMessages([]);
          setPace(null);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdf?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendQuestion = useCallback(
    async (rawText) => {
      const text = rawText.trim();
      if (!pdf?.id || !text || sending) return;
      setError(null);
      setInput('');

      let targetSessionId = sessionId;
      if (!targetSessionId) {
        try {
          const created = await chatApi.createSession(`PDF: ${pdf.title}`, 'default', pdf.id);
          targetSessionId = created.id;
          setSessionId(created.id);
        } catch (err) {
          setError(err.message);
          setInput(text);
          return;
        }
      }

      const tempId = `temp-${Date.now()}`;
      setMessages((prev) => [
        ...prev,
        { id: tempId, role: 'user', content: text, citations: [] },
      ]);
      setSending(true);

      try {
        const res = await chatApi.sendMessage(targetSessionId, text, 'memory');
        setMessages((prev) => [
          ...prev.filter((m) => m.id !== tempId),
          res.user_message,
          res.assistant_message,
        ]);
        if (res.pace) setPace(res.pace);
        const targetPdfId = pdf.id;
        clearPendingRefresh();
        refreshTimerRef.current = setTimeout(() => {
          refreshTimerRef.current = null;
          if (activePdfIdRef.current !== targetPdfId) return;
          chatApi
            .getSession(targetSessionId)
            .then((detail) => {
              if (activePdfIdRef.current !== targetPdfId) return;
              if (detail?.pace) setPace(detail.pace);
            })
            .catch(() => {});
        }, 2500);
      } catch (err) {
        setMessages((prev) => prev.filter((m) => m.id !== tempId));
        setError(err.message);
        setInput(text);
      } finally {
        setSending(false);
      }
    },
    [clearPendingRefresh, pdf?.id, pdf?.title, sending, sessionId]
  );

  // Send selected PDF text directly into the SAME chat thread for natural, pace-aware explanation & follow-ups.
  useEffect(() => {
    if (!explainRequest || !pdf?.id || loading || sending) return;
    if (lastExplainTsRef.current === explainRequest.ts) return;
    lastExplainTsRef.current = explainRequest.ts;

    const pageTag = explainRequest.pageNum ? ` (from page ${explainRequest.pageNum})` : '';
    const prompt = `Explain this${pageTag}:\n"${explainRequest.text}"`;
    sendQuestion(prompt);
    onClearExplain?.();
  }, [explainRequest, pdf?.id, loading, sending, sendQuestion, onClearExplain]);

  if (!pdf) {
    return (
      <div className="border-t border-slate-800 bg-slate-950/60 p-4">
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/70 p-3">
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-slate-300">
            <Bot className="h-4 w-4 text-indigo-400" />
            AI PDF Tutor
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            Upload or select a PDF to ask grounded questions with clickable page citations.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col border-t border-slate-800 bg-slate-950/60">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
          <Bot className="h-4 w-4 text-indigo-400" />
          AI PDF Tutor
        </div>
        <div className="flex items-center gap-1.5">
          <PaceBadge pace={pace} compact />
          <span className="rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
            RAG
          </span>
        </div>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto px-3 py-2.5">
        {loading ? (
          <div className="flex items-center gap-2 py-4 text-xs text-slate-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Loading chat...
          </div>
        ) : messages.length === 0 ? (
          <div className="py-2">
            <p className="mb-2 flex items-center gap-1 text-[11px] text-slate-400">
              <Sparkles className="h-3 w-3 text-indigo-400" />
              Select any text or ask from{' '}
              <span className="truncate font-medium text-slate-200">{pdf.title}</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendQuestion(q)}
                  className="rounded-full border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:border-indigo-500 hover:text-indigo-200"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[95%] rounded-xl px-3 py-2 text-xs leading-relaxed ${
                    isUser
                      ? 'whitespace-pre-wrap bg-indigo-600 text-white'
                      : 'border border-slate-800 bg-slate-900 text-slate-200'
                  }`}
                >
                  {isUser ? msg.content : <MessageContent content={msg.content} compact />}
                </div>
                {!isUser && msg.citations?.length > 0 && (
                  <div className="mt-1 flex flex-wrap gap-1">
                    {msg.citations.map((c) => (
                      <button
                        key={c.page}
                        type="button"
                        onClick={() => onJumpToPage(c.page)}
                        className="rounded-full border border-indigo-500/40 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-medium text-indigo-300 hover:bg-indigo-500/20"
                      >
                        p.{c.page}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}

        {sending && (
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <Loader2 className="h-3 w-3 animate-spin" />
            Searching PDF &amp; answering...
          </div>
        )}
        {error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-200">
            {error}
          </p>
        )}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuestion(input);
        }}
        className="flex items-center gap-1.5 border-t border-slate-800 p-2"
      >
        <input
          value={input}
          disabled={sending}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about this PDF..."
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500"
        />
        <button
          type="submit"
          aria-label="Ask PDF tutor"
          disabled={sending || !input.trim()}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
