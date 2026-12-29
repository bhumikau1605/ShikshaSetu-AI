import ReactMarkdown, { type Components } from 'react-markdown';

const components: Components = {
  p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="mb-3 list-disc space-y-1.5 pl-5 last:mb-0">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 list-decimal space-y-1.5 pl-5 last:mb-0">{children}</ol>,
  strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
  h1: ({ children }) => <h3 className="mb-2 text-xl">{children}</h3>,
  h2: ({ children }) => <h3 className="mb-2 text-xl">{children}</h3>,
  h3: ({ children }) => <h4 className="mb-2 text-lg">{children}</h4>,
  pre: ({ children }) => <pre className="mb-3 overflow-x-auto rounded-lg bg-ink p-3 text-[13px] leading-relaxed text-paper last:mb-0 [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-inherit">{children}</pre>,
  code: ({ children }) => <code className="rounded bg-paper-soft px-1.5 py-0.5 font-mono text-[0.88em]">{children}</code>,
  a: ({ children }) => <span className="underline">{children}</span>,
};

export const Markdown = ({ children }: { children: string }) => <ReactMarkdown components={components}>{children}</ReactMarkdown>;
