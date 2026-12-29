import { create } from 'zustand';
import { toast } from '@/components/ui/toaster';
import { LANGUAGES, type LanguageCode } from '@/lib/languages';
import { splitSentences } from '@/lib/textTools';
import { toDevanagari } from '@/lib/transliterate';
import { useSettingsStore } from '@/stores/settingsStore';

export interface Passage {
  /** Identifies the passage, so the reader knows which paragraph to mark. */
  key: string;
  text: string;
  /** Produces the text when its turn comes, such as a translation. Replaces `text`. */
  load?: () => Promise<string>;
}

/** Speaks when the device has no suitable voice. A cloud voice can be plugged in here. */
export interface FallbackSpeaker {
  speak: (text: string, options: { language: LanguageCode; rate: number }) => Promise<void>;
  setRate?: (rate: number) => void;
  stop: () => void;
}

interface SpeechState {
  status: 'idle' | 'loading' | 'playing' | 'paused';
  title: string;
  language: LanguageCode;
  passages: Passage[];
  index: number;
  play: (passages: Passage[], options: { title: string; language?: LanguageCode; start?: number }) => void;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  goTo: (index: number) => void;
  /** Picks up a new speed or voice from the word being spoken. */
  refresh: () => void;
}

export const MIN_SPEED = 0.5;
export const MAX_SPEED = 2;

const synth = typeof window !== 'undefined' && 'speechSynthesis' in window ? window.speechSynthesis : null;
const MAX_CHUNK = 220;
/** Chrome drops speech that starts in the same moment as a cancel. */
const RESTART_DELAY = 70;

let fallback: FallbackSpeaker | null = null;
export const setFallbackSpeaker = (speaker: FallbackSpeaker | null) => {
  fallback = speaker;
};

const nameOf = (language: LanguageCode) => LANGUAGES.find((item) => item.code === language)?.name ?? language;

export const voicesFor = (language: LanguageCode) =>
  (synth?.getVoices() ?? []).filter((voice) => voice.lang.toLowerCase().replace('_', '-').startsWith(language));

export type VoicePlan =
  | { kind: 'own'; voice?: SpeechSynthesisVoice }
  /** A Hindi voice sounding out another Indian language. */
  | { kind: 'standin'; voice: SpeechSynthesisVoice }
  | { kind: 'fallback' }
  | null;

/** The best available way to speak a language on this device. */
export function voicePlan(language: LanguageCode): VoicePlan {
  const own = voicesFor(language);
  const chosen = own.find((voice) => voice.name === useSettingsStore.getState().voices[language]);
  // English speakers prefer an Indian English voice when there is one.
  const usual = own.find((voice) => /[-_]IN$/i.test(voice.lang)) ?? own[0];
  if (chosen ?? usual) return { kind: 'own', voice: chosen ?? usual };
  if (fallback) return { kind: 'fallback' };
  if (synth && language === 'en') return { kind: 'own' };
  const hindi = language === 'hi' ? undefined : voicesFor('hi')[0];
  return hindi ? { kind: 'standin', voice: hindi } : null;
}

/** Some browsers stop after about fifteen seconds of speech, so long passages are spoken in short pieces. */
function chunks(text: string): string[] {
  const result: string[] = [];
  for (const sentence of splitSentences(text)) {
    const last = result[result.length - 1];
    if (last && last.length + sentence.length < MAX_CHUNK) result[result.length - 1] = `${last} ${sentence}`;
    else result.push(sentence);
  }
  return result;
}

/** Changes whenever the current speech is replaced, so late events from old speech are ignored. */
let run = 0;
/** Where reading has reached inside the current passage. */
let place = { chunk: 0, char: 0 };
/** Some voices never report words, so the place is estimated from time instead. */
let timing: { text: string; from: number; startedAt: number; rate: number; reported: boolean } | null = null;
const LETTERS_PER_SECOND = 11;

function estimatePlace() {
  if (!timing || timing.reported) return;
  const { text, from, startedAt, rate } = timing;
  const reached = from + ((Date.now() - startedAt) / 1000) * LETTERS_PER_SECOND * rate;
  place.char = Math.max(from, text.lastIndexOf(' ', Math.min(reached, text.length - 2)) + 1);
}

export const useSpeechStore = create<SpeechState>((set, get) => {
  const silence = () => {
    if (get().status === 'playing') estimatePlace();
    timing = null;
    run += 1;
    synth?.cancel();
    fallback?.stop();
  };

  const fail = (title: string, description: string) => {
    toast({ title, description });
    get().stop();
  };

  const speak = async () => {
    silence();
    const current = run;
    const { passages, index, language } = get();
    const passage = passages[index];
    if (!passage) return get().stop();

    let { text } = passage;
    if (passage.load) {
      set({ status: 'loading' });
      try {
        text = await passage.load();
      } catch (error) {
        if (current === run) fail('Reading stopped', error instanceof Error ? error.message : 'This paragraph could not be prepared.');
        return;
      }
      if (current !== run) return;
      set({ passages: get().passages.map((item, i) => (i === index ? { key: item.key, text } : item)) });
    }
    set({ status: 'playing' });

    const plan = voicePlan(language);
    if (!plan) return fail(`No ${nameOf(language)} voice on this device`, 'Open the voice options to see how to add one.');
    const spoken = plan.kind === 'standin' ? toDevanagari(text, language) : text;
    const parts = chunks(spoken);

    const next = () => {
      if (current !== run) return;
      place = { chunk: 0, char: 0 };
      if (index + 1 < get().passages.length) {
        set({ index: index + 1 });
        void speak();
      } else get().stop();
    };

    if (plan.kind === 'fallback') {
      try {
        for (; place.chunk < parts.length; place.chunk += 1) {
          await fallback!.speak(parts[place.chunk], { language, rate: useSettingsStore.getState().readingSpeed });
          if (current !== run) return;
        }
        next();
      } catch {
        if (current === run) fail('Reading stopped', 'The voice service could not continue.');
      }
      return;
    }

    const speakPart = () => {
      if (current !== run || !synth) return;
      const part = parts[place.chunk];
      if (part === undefined) return next();
      const from = place.char;
      const utterance = new SpeechSynthesisUtterance(part.slice(from));
      utterance.lang = plan.voice?.lang ?? LANGUAGES.find((item) => item.code === language)?.speechTag ?? 'en-IN';
      if (plan.voice) utterance.voice = plan.voice;
      utterance.rate = Math.min(MAX_SPEED, Math.max(MIN_SPEED, useSettingsStore.getState().readingSpeed));
      utterance.onboundary = (event) => {
        if (current !== run) return;
        if (timing) timing.reported = true;
        place.char = from + event.charIndex;
      };
      utterance.onstart = () => {
        if (current === run) timing = { text: part, from, startedAt: Date.now(), rate: utterance.rate, reported: false };
      };
      utterance.onend = () => {
        if (current !== run) return;
        timing = null;
        place = { chunk: place.chunk + 1, char: 0 };
        speakPart();
      };
      utterance.onerror = (event) => {
        if (current !== run || event.error === 'canceled' || event.error === 'interrupted') return;
        fail('Reading stopped', event.error === 'not-allowed' ? 'Press play again. The browser needs a click before it can speak.' : 'Your browser could not continue reading aloud.');
      };
      synth.speak(utterance);
    };
    setTimeout(speakPart, RESTART_DELAY);
  };

  return {
    status: 'idle',
    title: '',
    language: 'en',
    passages: [],
    index: 0,
    play: (passages, { title, language = 'en', start = 0 }) => {
      const plan = voicePlan(language);
      if (!plan) {
        toast(
          synth
            ? { title: `No ${nameOf(language)} voice on this device`, description: 'Open the voice options to see how to add one.' }
            : { title: 'Read aloud is not available', description: 'This browser cannot read text aloud.' }
        );
        return;
      }
      const readable = passages.filter((passage) => passage.load || passage.text.trim());
      if (!readable.length) return;
      place = { chunk: 0, char: 0 };
      set({ passages: readable, index: Math.min(start, readable.length - 1), title, language, status: 'playing' });
      void speak();
    },
    // Pausing remembers the word and starts again from it. The browser's own pause is unreliable.
    pause: () => {
      if (get().status !== 'playing' && get().status !== 'loading') return;
      silence();
      set({ status: 'paused' });
    },
    resume: () => {
      if (get().status === 'paused') void speak();
    },
    stop: () => {
      silence();
      place = { chunk: 0, char: 0 };
      set({ status: 'idle', passages: [], index: 0 });
    },
    goTo: (index) => {
      if (index < 0 || index >= get().passages.length) return;
      place = { chunk: 0, char: 0 };
      set({ index });
      void speak();
    },
    refresh: () => {
      if (get().status !== 'playing') return;
      if (voicePlan(get().language)?.kind === 'fallback' && fallback?.setRate) fallback.setRate(useSettingsStore.getState().readingSpeed);
      else void speak();
    },
  };
});
