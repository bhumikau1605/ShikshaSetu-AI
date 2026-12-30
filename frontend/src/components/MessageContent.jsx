import ReactMarkdown from 'react-markdown';
import { MermaidBlock } from './MermaidBlock';

const MERMAID_FENCE_RE = /```mermaid\s*([\s\S]*?)```/gi;

const markdownComponents = {
  p: ({ children }) => <p className="mb-1.5 last:mb-0 leading-relaxed">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-slate-100">{children}</strong>,
  em: ({ children }) => <em className="italic text-slate-200">{children}</em>,
  ul: ({ children }) => <ul className="mb-1.5 ml-4 list-disc space-y-0.5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-1.5 ml-4 list-decimal space-y-0.5 last:mb-0">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  h1: ({ children }) => <h1 className="mb-1 text-base font-semibold text-slate-100">{children}</h1>,
  h2: ({ children }) => <h2 className="mb-1 text-sm font-semibold text-slate-100">{children}</h2>,
  h3: ({ children }) => <h3 className="mb-1 text-sm font-medium text-indigo-200">{children}</h3>,
  code: ({ className, children }) => {
    const isBlock = Boolean(className) || String(children).includes('\n');
    if (isBlock) {
      return (
        <code className="block overflow-x-auto rounded-lg bg-slate-950/80 p-2 font-mono text-[11px] text-slate-200">
          {children}
        </code>
      );
    }
    return (
      <code className="rounded bg-slate-950/70 px-1 py-0.5 font-mono text-[0.9em] text-indigo-200">
        {children}
      </code>
    );
  },
  pre: ({ children }) => <pre className="my-1.5">{children}</pre>,
};

function MarkdownText({ value }) {
  return <ReactMarkdown components={markdownComponents}>{value}</ReactMarkdown>;
}

export function MessageContent({ content, compact = false }) {
  const text = content || '';
  const parts = [];
  let lastIndex = 0;

  MERMAID_FENCE_RE.lastIndex = 0;
  let match;
  while ((match = MERMAID_FENCE_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', value: text.slice(lastIndex, match.index).trim() });
    }
    parts.push({ type: 'mermaid', value: match[1].trim() });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', value: text.slice(lastIndex).trim() });
  }

  if (parts.length === 0) {
    return <MarkdownText value={text} />;
  }

  return (
    <div className="space-y-1.5">
      {parts.map((part, idx) =>
        part.type === 'mermaid' ? (
          <MermaidBlock key={idx} code={part.value} compact={compact} />
        ) : part.value ? (
          <div key={idx}>
            <MarkdownText value={part.value} />
          </div>
        ) : null
      )}
    </div>
  );
}
