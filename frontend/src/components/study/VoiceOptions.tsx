import { Info, Minus, Play, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useVoices } from '@/hooks/useVoices';
import { LANGUAGES, type LanguageCode } from '@/lib/languages';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/stores/settingsStore';
import { MAX_SPEED, MIN_SPEED, useSpeechStore, voicePlan } from '@/stores/speechStore';

const PRESETS = [0.75, 1, 1.25, 1.5, 2];
const SAMPLES: Record<LanguageCode, string> = {
  en: 'This is how your notes will sound.',
  kn: 'ನಿಮ್ಮ ಟಿಪ್ಪಣಿಗಳು ಹೀಗೆ ಕೇಳಿಸುತ್ತವೆ.',
  hi: 'आपके नोट्स ऐसे सुनाई देंगे।',
  ta: 'உங்கள் குறிப்புகள் இப்படி ஒலிக்கும்.',
  te: 'మీ నోట్స్ ఇలా వినిపిస్తాయి.',
};

/** Changes the pace straight away, even in the middle of a sentence. */
export function SpeedControl() {
  const speed = useSettingsStore((state) => state.readingSpeed);
  const update = useSettingsStore((state) => state.update);
  const refresh = useSpeechStore((state) => state.refresh);
  const change = (next: number) => {
    const readingSpeed = Math.min(MAX_SPEED, Math.max(MIN_SPEED, Math.round(next * 20) / 20));
    if (readingSpeed === speed) return;
    update({ readingSpeed });
    refresh();
  };
  const step = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-paper transition hover:bg-cobalt-soft active:scale-90 disabled:opacity-40';

  return (
    <div>
      <div className="flex items-center gap-2">
        <button type="button" aria-label="Slower" disabled={speed <= MIN_SPEED} onClick={() => change(speed - 0.1)} className={step}><Minus className="h-4 w-4" /></button>
        <input type="range" aria-label="Reading speed" aria-valuetext={`${speed} times normal`} min={MIN_SPEED} max={MAX_SPEED} step="0.05" value={speed} onChange={(event) => change(Number(event.target.value))} className="h-10 w-full accent-cobalt" />
        <button type="button" aria-label="Faster" disabled={speed >= MAX_SPEED} onClick={() => change(speed + 0.1)} className={step}><Plus className="h-4 w-4" /></button>
        <span className="w-14 text-right font-serif text-2xl tabular-nums">{speed}×</span>
      </div>
      <div className="mt-2 flex gap-1">
        {PRESETS.map((preset) => (
          <button key={preset} type="button" aria-pressed={speed === preset} onClick={() => change(preset)} className={cn('h-9 flex-1 rounded-lg text-sm font-semibold transition active:scale-95', speed === preset ? 'bg-ink text-white' : 'bg-paper hover:bg-cobalt-soft')}>{preset}×</button>
        ))}
      </div>
    </div>
  );
}

/** Choose and try a voice for one language. */
export function VoicePicker({ language }: { language: LanguageCode }) {
  const available = useVoices(language);
  const hindi = useVoices('hi');
  const voices = useSettingsStore((state) => state.voices);
  const update = useSettingsStore((state) => state.update);
  const { play, refresh } = useSpeechStore.getState();
  const name = LANGUAGES.find((item) => item.code === language)?.name ?? '';
  const plan = voicePlan(language);
  const selected = plan?.kind === 'own' ? plan.voice?.name : undefined;

  return (
    <div>
      {available.length > 0 ? (
        <select
          aria-label={`${name} voice`}
          value={voices[language] && available.some((voice) => voice.name === voices[language]) ? voices[language] : selected}
          onChange={(event) => {
            update({ voices: { ...voices, [language]: event.target.value } });
            refresh();
          }}
          className="h-11 w-full rounded-xl bg-paper px-3 font-medium outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
        >
          {available.map((voice) => <option key={voice.name} value={voice.name}>{voice.name.replace(/^(Microsoft|Google) /, '').replace(/ - .*$/, '')} ({voice.lang.replace('_', '-')})</option>)}
        </select>
      ) : (
        <p className="flex gap-2.5 rounded-xl bg-paper p-3 text-sm text-ink-soft">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-cobalt" />
          <span>
            {plan?.kind === 'fallback'
              ? `Your device has no ${name} voice, so an online voice reads it.`
              : plan?.kind === 'standin' && hindi.length > 0
                ? `Your device has no ${name} voice, so a Hindi voice sounds it out. The accent is approximate.`
                : language === 'en' ? 'Uses the standard voice of this browser.' : `Your device has no ${name} voice.`}
            {language !== 'en' && plan?.kind !== 'fallback' && <> For a natural voice, use Microsoft Edge, or add {name} in your computer’s speech settings.</>}
          </span>
        </p>
      )}
      <Button variant="outline" className="mt-2 w-full" disabled={!plan} onClick={() => play([{ key: 'try', text: SAMPLES[language] }], { title: `${name} voice`, language })}>
        <Play className="h-4 w-4 fill-current" /> Try this voice
      </Button>
    </div>
  );
}

/** Which language to read in, with its voice and speed. */
export function VoiceOptions({ language, onLanguage }: { language: LanguageCode; onLanguage?: (language: LanguageCode) => void }) {
  const heading = 'mb-2 text-sm font-semibold text-slate-500';
  return (
    <div className="w-[min(330px,calc(100vw-48px))] space-y-5 p-3">
      {onLanguage && (
        <div>
          <p className={heading}>Read in</p>
          <div role="radiogroup" aria-label="Read in" className="grid grid-cols-3 gap-1.5">
            {LANGUAGES.map((item) => (
              <button key={item.code} type="button" role="radio" aria-checked={language === item.code} onClick={() => onLanguage(item.code)} className={cn('h-12 rounded-lg text-sm font-semibold leading-tight transition active:scale-95', language === item.code ? 'bg-ink text-white' : 'bg-paper hover:bg-cobalt-soft')}>
                <span lang={item.code} className="block">{item.nativeName}</span>
                {item.code !== 'en' && <span className="text-xs font-normal opacity-80">{item.name}</span>}
              </button>
            ))}
          </div>
        </div>
      )}
      <div>
        <p className={heading}>Voice</p>
        <VoicePicker language={language} />
      </div>
      <div>
        <p className={heading}>Speed</p>
        <SpeedControl />
      </div>
    </div>
  );
}
