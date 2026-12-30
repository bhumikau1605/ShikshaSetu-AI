import { useState } from 'react';
import { Send } from 'lucide-react';

export function MessageInput({ disabled, onSend }) {
  const [text, setText] = useState('');

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (!text.trim() || disabled) return;
    const toSend = text;
    setText('');
    const ok = await onSend(toSend);
    if (!ok) {
      setText(toSend);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="border-t border-slate-800 bg-slate-950/80 px-4 py-3 backdrop-blur"
    >
      <div className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-slate-700 bg-slate-900 p-2 focus-within:border-indigo-500">
        <textarea
          rows={1}
          value={text}
          disabled={disabled}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="Ask anything, request a diagram, or practice a topic..."
          className="max-h-36 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm text-slate-100 placeholder-slate-500 outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          aria-label="Send message"
          disabled={disabled || !text.trim()}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </div>
      <p className="mx-auto mt-1.5 max-w-3xl text-center text-[11px] text-slate-500">
        Enter to send • Shift + Enter for new line
      </p>
    </form>
  );
}
