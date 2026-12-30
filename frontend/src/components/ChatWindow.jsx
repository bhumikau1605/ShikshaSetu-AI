import { useEffect, useRef, useState } from 'react';
import { Bot, Brain, Menu, Sparkles, X, Zap } from 'lucide-react';
import { MessageBubble } from './MessageBubble';
import { MessageInput } from './MessageInput';
import { PaceBadge } from './PaceBadge';

export function ChatWindow({
  session,
  messages,
  sessionSummary,
  activePace,
  memoryMode,
  onToggleMemoryMode,
  modelTier = 'fast',
  onChangeModelTier,
  loadingMessages,
  sending,
  error,
  onClearError,
  onOpenSidebar,
  onSendMessage,
}) {
  const bottomRef = useRef(null);
  const [showSummary, setShowSummary] = useState(false);

  const hasSummary =
    sessionSummary &&
    ['topics_discussed', 'current_focus', 'working_examples', 'recent_confusions', 'next_step'].some((k) => {
      const val = sessionSummary[k];
      return Array.isArray(val) ? val.length > 0 : Boolean(val);
    });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-slate-950">
      <header className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            aria-label="Open sidebar"
            onClick={onOpenSidebar}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 md:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <h2 className="truncate text-sm font-semibold text-slate-100">
            {session ? session.title : 'ShikshaSetu AI'}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {memoryMode === 'memory' && <PaceBadge pace={activePace} />}
          {hasSummary && (
            <button
              type="button"
              onClick={() => setShowSummary((v) => !v)}
              className="rounded-full border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/20"
            >
              {showSummary ? 'Hide Summary' : 'View Summary'}
            </button>
          )}
          <div
            className="flex items-center rounded-full border border-slate-700/80 bg-slate-900 p-0.5 text-[11px] font-medium"
            title="Choose Gemini model for normal chat (diagrams always auto-use Smart)"
          >
            <button
              type="button"
              onClick={() => onChangeModelTier?.('fast')}
              title="Fast: gemini-3.5-flash-lite (~1s replies)"
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 transition ${
                modelTier === 'fast'
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Zap className="h-3 w-3" />
              Fast
            </button>
            <button
              type="button"
              onClick={() => onChangeModelTier?.('smart')}
              title="Smart: gemini-3.5-flash (deeper reasoning & cleaner diagrams)"
              className={`flex items-center gap-1 rounded-full px-2 py-0.5 transition ${
                modelTier === 'smart'
                  ? 'bg-indigo-500/25 text-indigo-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Smart
            </button>
          </div>
          <button
            type="button"
            onClick={onToggleMemoryMode}
            title={
              memoryMode === 'memory'
                ? 'Memory: this chat keeps a rolling summary plus recent turns, so older topics stay recallable. History is saved either way.'
                : 'Stateless: answers use only the current message, without conversation context. Your history is still saved.'
            }
            className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
              memoryMode === 'memory'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
            }`}
          >
            <Brain className="h-3 w-3" />
            {memoryMode === 'memory' ? 'Memory ON' : 'Stateless'}
          </button>
        </div>
      </header>

      {showSummary && hasSummary && (
        <div className="border-b border-slate-800 bg-slate-900/70 px-4 py-3">
          <div className="mx-auto max-w-3xl text-xs text-slate-300">
            <p className="mb-1.5 font-semibold text-indigo-300">Rolling Session Summary (PostgreSQL)</p>
            {sessionSummary.topics_discussed?.length > 0 && (
              <p><span className="text-slate-400">Topics discussed:</span> {sessionSummary.topics_discussed.join(' • ')}</p>
            )}
            {sessionSummary.current_focus && (
              <p><span className="text-slate-400">Focus:</span> {sessionSummary.current_focus}</p>
            )}
            {sessionSummary.working_examples?.length > 0 && (
              <p><span className="text-slate-400">Examples:</span> {sessionSummary.working_examples.join(', ')}</p>
            )}
            {sessionSummary.recent_confusions?.length > 0 && (
              <p><span className="text-slate-400">Notes/Confusions:</span> {sessionSummary.recent_confusions.join(', ')}</p>
            )}
            {sessionSummary.concepts_struggled?.length > 0 && (
              <p><span className="text-slate-400">Struggled with:</span> {sessionSummary.concepts_struggled.join(', ')}</p>
            )}
            {sessionSummary.concepts_mastered?.length > 0 && (
              <p><span className="text-slate-400">Getting right:</span> {sessionSummary.concepts_mastered.join(', ')}</p>
            )}
            {sessionSummary.what_helped?.length > 0 && (
              <p><span className="text-slate-400">What helped:</span> {sessionSummary.what_helped.join(', ')}</p>
            )}
            {sessionSummary.preferred_language && (
              <p><span className="text-slate-400">Preferred language:</span> {sessionSummary.preferred_language}{sessionSummary.preferred_level ? ` • level: ${sessionSummary.preferred_level}` : ''}</p>
            )}
            {sessionSummary.next_step && (
              <p><span className="text-slate-400">Next step:</span> {sessionSummary.next_step}</p>
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="mx-auto mt-3 flex w-full max-w-3xl items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
          <span>{error}</span>
          <button
            type="button"
            aria-label="Dismiss error"
            onClick={onClearError}
            className="rounded p-0.5 hover:bg-rose-500/20"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="mx-auto flex max-w-3xl flex-col gap-5">
          {loadingMessages ? (
            <div className="space-y-4">
              <div className="ml-auto h-10 w-52 animate-pulse rounded-2xl bg-slate-800" />
              <div className="h-16 w-80 animate-pulse rounded-2xl bg-slate-900" />
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-600/20 text-indigo-400">
                <Sparkles className="h-6 w-6" />
              </div>
              <h3 className="text-lg font-semibold text-slate-100">
                Start a study conversation
              </h3>
              <p className="mt-2 max-w-md text-sm text-slate-400">
                {memoryMode === 'memory'
                  ? 'Memory ON: each chat session keeps its own recent turns and rolling PostgreSQL summary — zero leaks across sessions!'
                  : 'Stateless mode: each message is sent independently with zero history so you can compare before vs after.'}
              </p>
            </div>
          ) : (
            messages.map((msg) => <MessageBubble key={msg.id} message={msg} />)
          )}

          {sending && (
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-800 text-indigo-400">
                <Bot className="h-4 w-4" />
              </div>
              <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-slate-800 bg-slate-900 px-4 py-3">
                <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.2s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400 [animation-delay:-0.1s]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-slate-400" />
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      <MessageInput disabled={sending} onSend={onSendMessage} />
    </div>
  );
}
