import * as React from 'react';

interface VoiceAssistantProps {
  listening: boolean;
  onToggle: () => void;
}

export function VoiceAssistant({ listening, onToggle }: VoiceAssistantProps) {
  const [active, setActive] = React.useState(false);

  React.useEffect(() => {
    if (listening) {
      setActive(true);
      const timer = setTimeout(() => setActive(false), 3000);
      return () => clearTimeout(timer);
    }
    return () => {};
  }, [listening]);

  return (
    <div
      className={React.useMemo(
        () =>
          'fixed bottom-6 right-6 z-50 flex flex-col items-end gap-2 transition-opacity duration-300',
        []
      )}
    >
      <button
        type="button"
        aria-label={listening ? 'Stop listening' : 'Start voice assistant'}
        onClick={onToggle}
        className={
          'flex items-center justify-center w-14 h-14 rounded-full border border-border bg-paper shadow-lg transition-all duration-300' +
          (listening ? ' ring-2 ring-cobalt bg-cobalt-soft' : ' hover:bg-paper-soft hover:shadow-xl') +
          (active ? ' animate-pulse' : '')
        }
      >
        <span className={listening ? 'h-5 w-5 text-cobalt' : 'h-5 w-5 text-ink-soft'}>
          {listening ? (
            <svg className="w-5 h-5 animate-pulse" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7m-1.956 0c0 2.01-.84 3.83-2.106 5.133M7.2 19.2c-1.1 1.1-2.95 1.1-4.05 0s-1.1-2.95 0-4.05m9.75-9.75c1.1 1.1 2.95 1.1 4.05 0s1.1-2.95 0-4.05m-4.05 4.05c-1.1 1.1-2.95 1.1-4.05 0s-1.1-2.95 0-4.05" />
            </svg>
          ) : (
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
          )}
        </span>
      </button>
      <div
        className={
          'flex items-center gap-2 rounded-full border border-border bg-paper px-3 py-1.5 text-xs font-medium text-ink-soft shadow-md' +
          (listening ? ' text-cobalt border-cobalt bg-cobalt-soft' : ' hidden')
        }
      >
        <span className="h-1.5 w-1.5 rounded-full bg-cobalt animate-pulse" />
        <span>Listening…</span>
      </div>
    </div>
  );
}
