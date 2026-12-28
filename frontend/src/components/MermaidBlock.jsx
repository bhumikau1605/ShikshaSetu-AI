import { useEffect, useId, useState } from 'react';
import { Code2, Download, Maximize2, X } from 'lucide-react';

let mermaidLoader = null;
let mermaidReady = false;

async function getMermaid() {
  if (!mermaidLoader) {
    mermaidLoader = import('mermaid').then((mod) => mod.default || mod);
  }
  const mermaid = await mermaidLoader;
  if (!mermaidReady) {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'dark',
      securityLevel: 'strict',
      fontFamily: 'ui-sans-serif, system-ui, sans-serif',
      themeVariables: {
        background: '#0f172a',
        primaryColor: '#312e81',
        primaryTextColor: '#f1f5f9',
        primaryBorderColor: '#6366f1',
        lineColor: '#94a3b8',
        secondaryColor: '#1e293b',
        tertiaryColor: '#0f172a',
      },
    });
    mermaidReady = true;
  }
  return mermaid;
}

/**
 * Lightweight deterministic sanitizer for common LLM syntax slips in Mermaid diagrams.
 */
function sanitizeMermaid(raw) {
  let text = (raw || '').trim();
  if (/^sequenceDiagram\b/i.test(text)) {
    text = text
      .split('\n')
      .map((line) => {
        // Fix invalid 3+ hyphen arrows in sequence diagrams (e.g. A--->B -> A-->B)
        let fixed = line.replace(/-{3,}>>/g, '-->>').replace(/-{3,}>/g, '-->');
        // Strip literal quotes in `participant X as "Label"` / `actor X as "Label"`
        fixed = fixed.replace(
          /^(\s*(?:participant|actor)\s+\S+\s+as\s+)"([^"]+)"\s*$/i,
          '$1$2',
        );
        // Strip literal quotes wrapping message text after `:`
        fixed = fixed.replace(
          /^(\s*\S+\s*(?:--?>>?|--?x|--?\))\s*\S+\s*:\s*)"([^"]+)"\s*$/,
          '$1$2',
        );
        return fixed;
      })
      .join('\n');
  } else if (/^(?:flowchart|graph)\b/i.test(text)) {
    // Fix malformed repeated trailing arrows after |label|, e.g.:
    //   A <==|"text"==> B   -> A <==>|"text"| B
    //   A ===|"text"=== B   -> A ===|"text"| B
    //   A -->|"text"--> B   -> A -->|"text"| B
    //   A -.->|"text"-.-> B -> A -.->|"text"| B
    text = text.replace(
      /(<==|==>|===|<--|-->|---|<-\.->|-\.->|<-->|o--o|x--x)\s*\|([^|\n]+?)\|\s*(?:<==>|==>|===|<-->|-->|---|-\.->|<-\.->|o--o|x--x)/g,
      (_, leftArrow, label) => {
        const normalizedArrow =
          leftArrow === '<==' ? '<==>' : leftArrow === '<--' ? '<-->' : leftArrow;
        return `${normalizedArrow}|${label.trim()}|`;
      },
    );
    // Also handle the variant where the trailing arrow sits INSIDE the closing pipe:
    //   A <==|"text"==> B  (missing closing | before ==>)
    text = text.replace(
      /(<==|==>|===|<--|-->|---|-\.->|<-->)\s*\|("[^"\n]*"|[^|\n]+?)\s*(?:==>|===|-->|---|-\.->|<-->|==>)\s+/g,
      (_, leftArrow, label) => {
        const normalizedArrow =
          leftArrow === '<==' ? '<==>' : leftArrow === '<--' ? '<-->' : leftArrow;
        return `${normalizedArrow}|${label.trim()}| `;
      },
    );
  }
  return text;
}

export function MermaidBlock({ code, compact = false }) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [svg, setSvg] = useState('');
  const [error, setError] = useState(null);
  const [showRaw, setShowRaw] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const mermaid = await getMermaid();
        const trimmed = sanitizeMermaid(code);
        await mermaid.parse(trimmed);
        const { svg: rendered } = await mermaid.render(`m-${reactId}-${Date.now()}`, trimmed);
        if (!cancelled) {
          setSvg(rendered);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setSvg('');
          setError(err?.message || 'Could not render diagram');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, reactId]);

  useEffect(() => {
    if (!expanded) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const handleDownload = () => {
    if (!svg) return;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'shikshasetu-diagram.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (error) {
    return (
      <div className="my-2 rounded-lg border border-amber-500/30 bg-slate-950/70 p-2.5 text-[11px] text-amber-200">
        <div className="flex items-center justify-between gap-2">
          <span>Diagram couldn&apos;t render cleanly.</span>
          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            className="text-indigo-300 underline hover:text-indigo-200"
          >
            {showRaw ? 'Hide code' : 'Show code'}
          </button>
        </div>
        {showRaw && (
          <>
            <p className="mt-1.5 text-[10px] text-amber-300/80">{error}</p>
            <pre className="mt-1.5 overflow-x-auto rounded bg-slate-900 p-2 text-[10px] text-slate-300">
              {code}
            </pre>
          </>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="my-2 overflow-hidden rounded-xl border border-slate-700/80 bg-slate-950/90">
        <div className="flex items-center justify-between border-b border-slate-800 px-2.5 py-1.5 text-[10px] text-slate-400">
          <span className="font-medium text-indigo-300">Visual Diagram</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              title="Toggle source"
              onClick={() => setShowRaw((v) => !v)}
              className="rounded p-1 hover:bg-slate-800 hover:text-slate-100"
            >
              <Code2 className="h-3 w-3" />
            </button>
            <button
              type="button"
              title="Download SVG"
              disabled={!svg}
              onClick={handleDownload}
              className="rounded p-1 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-40"
            >
              <Download className="h-3 w-3" />
            </button>
            <button
              type="button"
              title="Expand diagram"
              disabled={!svg}
              onClick={() => setExpanded(true)}
              className="rounded p-1 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-40"
            >
              <Maximize2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {showRaw ? (
          <pre className="overflow-x-auto p-2.5 text-[10px] text-slate-300">{code}</pre>
        ) : svg ? (
          <div
            className={`overflow-x-auto p-2 [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full ${
              compact ? 'max-h-56 overflow-y-auto' : ''
            }`}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        ) : (
          <div className="p-3 text-center text-[11px] text-slate-500">Rendering diagram...</div>
        )}
      </div>

      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          onClick={() => setExpanded(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-slate-950 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
              <span className="text-sm font-semibold text-indigo-300">Visual Diagram</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  SVG
                </button>
                <button
                  type="button"
                  aria-label="Close expanded diagram"
                  onClick={() => setExpanded(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div
              className="flex-1 overflow-auto p-6 [&_svg]:mx-auto [&_svg]:h-auto [&_svg]:max-w-full"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </div>
        </div>
      )}
    </>
  );
}
