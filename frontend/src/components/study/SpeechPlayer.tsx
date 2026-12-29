import { AnimatePresence, motion } from 'framer-motion';
import { AudioLines, LoaderCircle, Pause, Play, SkipBack, SkipForward, SlidersHorizontal, X } from 'lucide-react';
import { VoiceOptions } from '@/components/study/VoiceOptions';
import { Popover } from '@/components/ui/menu';
import { spring } from '@/lib/motion';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSpeechStore } from '@/stores/speechStore';

/** Controls for whatever is being read aloud. Stays available on every screen. */
export function SpeechPlayer() {
  const { status, title, passages, index, language, pause, resume, stop, goTo } = useSpeechStore();
  const readingSpeed = useSettingsStore((state) => state.readingSpeed);
  const button = 'flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/15 active:scale-90 disabled:opacity-35';
  const playing = status === 'playing';

  return (
    <AnimatePresence>
      {status !== 'idle' && (
        <motion.div
          role="region"
          aria-label="Read aloud"
          initial={{ y: 110, x: '-50%' }}
          animate={{ y: 0, x: '-50%' }}
          exit={{ y: 130, x: '-50%' }}
          transition={spring}
          className="fixed bottom-4 left-1/2 z-40 w-[min(580px,calc(100%-24px))] overflow-hidden rounded-2xl bg-ink text-white shadow-panel"
        >
          <motion.span className="absolute inset-x-0 top-0 h-1 origin-left bg-lime" animate={{ scaleX: (index + 1) / Math.max(1, passages.length) }} />
          {language !== 'en' && !passages[index]?.load && passages[index]?.text && (
            <p lang={language} className="max-h-24 overflow-y-auto border-b border-white/10 px-5 pb-3 pt-4 font-serif text-lg leading-relaxed">{passages[index].text}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5">
            <span className="flex h-6 items-center gap-0.5" aria-hidden="true">
              {playing ? [0, 1, 2, 3].map((i) => <motion.span key={i} animate={{ height: [6, 20, 9, 16, 6] }} transition={{ duration: 1, repeat: Infinity, delay: i * 0.14 }} className="w-1 rounded-full bg-lime" />) : <AudioLines className="h-5 w-5 text-lime" />}
            </span>
            <p className="min-w-0 flex-1 basis-28 truncate text-sm">
              <span className="font-semibold">{title}</span>
              {passages.length > 1 && <span className="text-white/65"> {index + 1} of {passages.length}</span>}
            </p>
            <div className="flex items-center">
              <button type="button" aria-label="Previous paragraph" disabled={index === 0} onClick={() => goTo(index - 1)} className={button}><SkipBack className="h-4 w-4" /></button>
              <button type="button" aria-label={status === 'paused' ? 'Resume reading' : 'Pause reading'} onClick={status === 'paused' ? resume : pause} className="mx-1 flex h-11 w-11 items-center justify-center rounded-full bg-white text-ink transition hover:bg-lime active:scale-90">
                {status === 'loading' ? <LoaderCircle className="h-5 w-5 animate-spin" /> : playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="ml-0.5 h-5 w-5 fill-current" />}
              </button>
              <button type="button" aria-label="Next paragraph" disabled={index >= passages.length - 1} onClick={() => goTo(index + 1)} className={button}><SkipForward className="h-4 w-4" /></button>
            </div>
            <Popover side="top" trigger={<button type="button" aria-label="Voice and speed" className="flex h-9 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-sm font-semibold transition hover:bg-white/20"><SlidersHorizontal className="h-4 w-4" /> {readingSpeed}×</button>}>
              <VoiceOptions language={language} />
            </Popover>
            <button type="button" aria-label="Stop reading" onClick={stop} className={button}><X className="h-4 w-4" /></button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
