import { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Headphones, Pause, Play, RotateCcw, SkipBack, SkipForward, Volume2 } from 'lucide-react';
import { Link } from 'react-router-dom';

const SAMPLE_PARAGRAPHS = [
  'A cell is the smallest unit of life that can function independently. Although cells vary widely in shape and purpose, they share a set of structures that help them take in materials, use energy, and respond to their surroundings.',
  'The cell membrane forms a boundary between the inside of a cell and its environment. Its flexible structure helps regulate what enters and leaves, allowing the cell to maintain conditions that support its work.',
  'Inside the cell, specialised structures called organelles carry out different tasks. The nucleus stores genetic information, while mitochondria help release usable energy from nutrients. Together, these parts let the cell operate as an organised system.',
];

type PlaybackState = 'idle' | 'speaking' | 'paused';

export function LiveReadingPage() {
  const [activeParagraph, setActiveParagraph] = useState(0);
  const [playbackState, setPlaybackState] = useState<PlaybackState>('idle');
  const [rate, setRate] = useState(1);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);

  const readParagraph = (index: number) => {
    if (!('speechSynthesis' in window)) {
      setError('Speech playback is not available in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(SAMPLE_PARAGRAPHS[index]);
    utterance.rate = rate;
    utterance.onend = () => setPlaybackState('idle');
    utterance.onerror = (event) => {
      if (event.error !== 'canceled') setError('Speech playback stopped unexpectedly.');
      setPlaybackState('idle');
    };
    setActiveParagraph(index);
    setError(null);
    setPlaybackState('speaking');
    window.speechSynthesis.speak(utterance);
  };

  const togglePlayback = () => {
    if (!('speechSynthesis' in window)) {
      setError('Speech playback is not available in this browser.');
      return;
    }
    if (playbackState === 'speaking') {
      window.speechSynthesis.pause();
      setPlaybackState('paused');
    } else if (playbackState === 'paused') {
      window.speechSynthesis.resume();
      setPlaybackState('speaking');
    } else {
      readParagraph(activeParagraph);
    }
  };

  const stopPlayback = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setPlaybackState('idle');
  };

  const selectParagraph = (index: number) => {
    stopPlayback();
    setActiveParagraph(Math.max(0, Math.min(SAMPLE_PARAGRAPHS.length - 1, index)));
  };

  const playbackLabel = playbackState === 'speaking' ? 'Pause' : playbackState === 'paused' ? 'Resume' : 'Play';

  return (
    <div className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
      <Link to="/" className="mb-6 inline-flex items-center gap-2 text-xs text-slate-500 no-underline hover:text-cobalt">
        <ArrowLeft className="h-3.5 w-3.5" /> Learning home
      </Link>
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          <div className="mb-7 max-w-3xl">
            <p className="text-xs font-medium uppercase tracking-[0.16em] text-cobalt">Live Reading · sample text</p>
            <h1 className="mt-2 font-serif text-4xl leading-tight text-ink sm:text-5xl">The living cell</h1>
            <p className="mt-3 text-sm text-ink-soft">An introductory passage for trying the browser’s built-in speech reader.</p>
          </div>

          <article className="max-w-3xl space-y-3">
            {SAMPLE_PARAGRAPHS.map((paragraph, index) => (
              <button
                key={paragraph}
                type="button"
                onClick={() => selectParagraph(index)}
                aria-current={activeParagraph === index ? 'true' : undefined}
                className={`block w-full rounded-xl border p-5 text-left text-base leading-8 transition sm:p-7 sm:text-lg ${activeParagraph === index ? 'border-cobalt/30 bg-white shadow-sm' : 'border-transparent bg-transparent hover:border-border hover:bg-white/60'}`}
              >
                <span className="mb-3 block text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Passage {String(index + 1).padStart(2, '0')}
                </span>
                <span className="font-serif text-ink">{paragraph}</span>
              </button>
            ))}
          </article>
        </div>

        <aside className="h-fit rounded-2xl border border-border bg-white/80 p-5 xl:sticky xl:top-6">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cobalt-soft p-2.5 text-cobalt"><Headphones className="h-5 w-5" /></div>
            <div>
              <h2 className="font-serif text-xl text-ink">Listen & follow</h2>
              <p className="text-xs text-slate-500">Powered by browser speech synthesis</p>
            </div>
          </div>

          <div className="my-6 rounded-xl bg-paper-soft p-4">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Current passage</span>
              <span>{activeParagraph + 1} of {SAMPLE_PARAGRAPHS.length}</span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-border">
              <div className="h-full rounded-full bg-cobalt transition-all" style={{ width: `${((activeParagraph + 1) / SAMPLE_PARAGRAPHS.length) * 100}%` }} />
            </div>
          </div>

          <div className="flex items-center justify-center gap-2">
            <button type="button" aria-label="Previous passage" onClick={() => selectParagraph(activeParagraph - 1)} disabled={activeParagraph === 0} className="rounded-full p-2.5 text-ink-soft hover:bg-paper-soft disabled:opacity-40">
              <SkipBack className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={togglePlayback}
              aria-label={`${playbackLabel} reading`}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-cobalt text-white shadow-sm transition hover:bg-cobalt/90"
            >
              {playbackState === 'speaking' ? <Pause className="h-5 w-5" /> : <Play className="ml-0.5 h-5 w-5" />}
            </button>
            <button type="button" aria-label="Next passage" onClick={() => selectParagraph(activeParagraph + 1)} disabled={activeParagraph === SAMPLE_PARAGRAPHS.length - 1} className="rounded-full p-2.5 text-ink-soft hover:bg-paper-soft disabled:opacity-40">
              <SkipForward className="h-4 w-4" />
            </button>
            <button type="button" aria-label="Stop reading" onClick={stopPlayback} className="rounded-full p-2.5 text-ink-soft hover:bg-paper-soft">
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
          <p aria-live="polite" className="mt-3 text-center text-xs text-slate-500">
            {playbackState === 'speaking' ? 'Reading aloud' : playbackState === 'paused' ? 'Playback paused' : 'Ready when you are'}
          </p>

          <div className="mt-6 border-t border-border pt-5">
            <label htmlFor="reading-rate" className="flex items-center justify-between text-sm font-medium text-ink-soft">
              <span className="flex items-center gap-2"><Volume2 className="h-4 w-4 text-cobalt" /> Speaking pace</span>
              <span className="text-xs text-slate-500">{rate.toFixed(1)}×</span>
            </label>
            <input id="reading-rate" type="range" min="0.7" max="1.3" step="0.1" value={rate} onChange={(event) => setRate(Number(event.target.value))} className="mt-3 w-full accent-cobalt" />
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">The new pace applies when the next passage starts.</p>
          </div>

          {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
          <p className="mt-5 flex items-start gap-2 rounded-lg bg-apricot-soft p-3 text-[11px] leading-relaxed text-ink-soft">
            <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-apricot-deep" />
            This demo passage is sample content, not extracted from an uploaded PDF.
          </p>
        </aside>
      </div>
    </div>
  );
}
