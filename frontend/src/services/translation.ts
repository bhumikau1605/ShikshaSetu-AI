import { SAMPLE_TRANSLATIONS } from '@/data/translations';
import { LANGUAGES, type LanguageCode } from '@/lib/languages';
import { cleanText, splitSentences } from '@/lib/textTools';

type Target = Exclude<LanguageCode, 'en'>;

/** `download` means the language must be fetched once before it can be used. */
export type EngineStatus = 'ready' | 'download' | 'unavailable';

/** One way of translating. Add a cloud service by registering another engine. */
export interface TranslationEngine {
  id: string;
  /** Shown beside every translation, so its origin is always clear. */
  label: string;
  status: (to: LanguageCode) => Promise<EngineStatus>;
  /** Fetches the language if needed. Browsers only allow a download just after a click. */
  prepare: (to: LanguageCode, onProgress?: (share: number) => void) => Promise<void>;
  translate: (text: string, to: LanguageCode) => Promise<string>;
}

export type TranslationResult =
  | { status: 'translated'; original: string; text: string; source: string; simulated: boolean; partial: boolean }
  | { status: 'download' }
  | { status: 'unavailable' };

/* ---------- The translator built into Chrome and Edge. Text stays on the device. ---------- */

interface BrowserTranslator {
  translate: (text: string) => Promise<string>;
}
interface BrowserTranslatorFactory {
  availability: (pair: { sourceLanguage: string; targetLanguage: string }) => Promise<string>;
  create: (options: {
    sourceLanguage: string;
    targetLanguage: string;
    monitor?: (monitor: { addEventListener: (type: 'downloadprogress', listener: (event: { loaded: number }) => void) => void }) => void;
  }) => Promise<BrowserTranslator>;
}

const factory = () => (globalThis as { Translator?: BrowserTranslatorFactory }).Translator;
/** Some browsers list a translator that never answers, so the app stops waiting after this. */
const ANSWER_TIMEOUT_MS = 1500;
const answers = new Map<LanguageCode, Promise<string>>();
/** Set after one long wait, so the student never waits for each language in turn. */
let isSlow = false;

function askBrowser(api: BrowserTranslatorFactory, to: LanguageCode): Promise<string> {
  let answer = answers.get(to);
  if (!answer) {
    answer = api.availability({ sourceLanguage: 'en', targetLanguage: to });
    answers.set(to, answer);
    answer.catch(() => answers.delete(to));
  }
  const timeout = new Promise<string>((resolve) => setTimeout(() => {
    isSlow = true;
    resolve('unavailable');
  }, isSlow ? 60 : ANSWER_TIMEOUT_MS));
  return Promise.race([answer, timeout]);
}

const translators = new Map<LanguageCode, Promise<BrowserTranslator>>();

const browserEngine: TranslationEngine = {
  id: 'browser',
  label: 'Translated on your device',
  async status(to) {
    const api = factory();
    if (!api) return 'unavailable';
    if (translators.has(to)) return 'ready';
    try {
      const state = await askBrowser(api, to);
      return state === 'available' ? 'ready' : state === 'unavailable' ? 'unavailable' : 'download';
    } catch {
      return 'unavailable';
    }
  },
  async prepare(to, onProgress) {
    const api = factory();
    if (!api) throw new Error('This browser has no built-in translator.');
    if (!translators.has(to)) {
      const created = api.create({
        sourceLanguage: 'en',
        targetLanguage: to,
        monitor: (monitor) => monitor.addEventListener('downloadprogress', (event) => onProgress?.(event.loaded)),
      });
      translators.set(to, created);
      created.catch(() => translators.delete(to));
    }
    await translators.get(to);
  },
  async translate(text, to) {
    await browserEngine.prepare(to);
    return (await translators.get(to)!).translate(text);
  },
};

const engines: TranslationEngine[] = [browserEngine];
/** Later engines are tried after earlier ones. */
export const registerTranslationEngine = (engine: TranslationEngine) => void engines.push(engine);

async function pickEngine(to: LanguageCode) {
  let waiting: TranslationEngine | undefined;
  for (const engine of engines) {
    const status = await engine.status(to);
    if (status === 'ready') return { engine, status };
    if (status === 'download') waiting ??= engine;
  }
  return waiting ? { engine: waiting, status: 'download' as const } : null;
}

/* ---------- Prepared translations for the sample documents ---------- */

const compare = (text: string) => cleanText(text).toLowerCase().replace(/[^\p{L}\p{N} ]/gu, '');

function fromSamples(text: string, to: Target): TranslationResult | null {
  const wanted = compare(text);
  if (wanted.length < 2) return null;
  const inside = SAMPLE_TRANSLATIONS.filter((item) => wanted.includes(compare(item.en)));
  // A few words from a prepared sentence show the whole sentence, so the meaning is not cut.
  const around = SAMPLE_TRANSLATIONS.filter((item) => ` ${compare(item.en)} `.includes(` ${wanted} `));
  const matches = inside.length ? inside : around.slice(0, 1);
  if (!matches.length) return null;
  const covered = matches.reduce((total, item) => total + compare(item.en).length, 0);
  return {
    status: 'translated',
    original: matches.map((item) => item.en).join(' '),
    text: matches.map((item) => item[to]).join(' '),
    source: 'Prepared sample translation',
    simulated: true,
    partial: inside.length > 0 && covered < wanted.length * 0.9,
  };
}

/* ---------- What the app uses ---------- */

const MAX_PIECE = 900;
const cache = new Map<string, string>();

/** Long paragraphs are translated a few sentences at a time, which engines handle better. */
function pieces(paragraph: string): string[] {
  const result: string[] = [];
  for (const sentence of splitSentences(paragraph)) {
    const last = result[result.length - 1];
    if (last && last.length + sentence.length < MAX_PIECE) result[result.length - 1] = `${last} ${sentence}`;
    else result.push(sentence);
  }
  return result;
}

const toParagraphs = (text: string) => text.split(/\n{2,}/).map(cleanText).filter(Boolean);

export const translationService = {
  /** How a language can be used right now. */
  async status(to: LanguageCode): Promise<EngineStatus> {
    return to === 'en' ? 'ready' : ((await pickEngine(to))?.status ?? 'unavailable');
  },

  /** Call straight from a click, because browsers require one before downloading. */
  async turnOn(to: LanguageCode, onProgress?: (share: number) => void) {
    const picked = await pickEngine(to);
    if (!picked) throw new Error('Translation is not available in this browser.');
    await picked.engine.prepare(to, onProgress);
  },

  async translate(text: string, to: LanguageCode): Promise<TranslationResult> {
    const paragraphs = toParagraphs(text);
    const original = paragraphs.join('\n\n');
    if (to === 'en') return { status: 'translated', original, text: original, source: '', simulated: false, partial: false };

    const picked = await pickEngine(to);
    if (picked?.status === 'ready') {
      const { engine } = picked;
      const translated: string[] = [];
      for (const paragraph of paragraphs) {
        const key = `${engine.id}|${to}|${paragraph}`;
        if (!cache.has(key)) {
          const parts: string[] = [];
          for (const piece of pieces(paragraph)) parts.push(await engine.translate(piece, to));
          cache.set(key, parts.join(' '));
        }
        translated.push(cache.get(key)!);
      }
      return { status: 'translated', original, text: translated.join('\n\n'), source: engine.label, simulated: false, partial: false };
    }
    return fromSamples(text, to) ?? { status: picked ? 'download' : 'unavailable' };
  },
};

export const languageName = (code: LanguageCode) => LANGUAGES.find((item) => item.code === code)?.name ?? code;
