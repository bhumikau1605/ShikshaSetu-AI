import { Bot, User } from 'lucide-react';
import { MessageContent } from './MessageContent';

export function MessageBubble({ message }) {
  const isUser = message.role === 'user';

  return (
    <div className={`flex items-start gap-3 ${isUser ? 'flex-row-reverse' : ''}`}>
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          isUser ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-indigo-400'
        }`}
      >
        {isUser ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
      </div>

      <div
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
          isUser
            ? 'whitespace-pre-wrap rounded-tr-sm bg-indigo-600 text-white'
            : 'rounded-tl-sm border border-slate-800 bg-slate-900 text-slate-100'
        }`}
      >
        {isUser ? message.content : <MessageContent content={message.content} />}
      </div>
    </div>
  );
}
