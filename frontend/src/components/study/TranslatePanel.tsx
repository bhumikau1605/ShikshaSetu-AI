import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDown, Check, Copy, Languages, LoaderCircle, MessageCircle, NotebookPen, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { LANGUAGES, type LanguageCode } from '@/lib/languages';
import { settle, spring } from '@/lib/motion';
import { askCompanion, copyText, readPassage, saveNote } from '@/lib/studyActions';
import { cn } from '@/lib/utils';
import { VoiceOptions } from '@/components/study/VoiceOptions';
import { TurnOnTranslation } from '@/components/study/TurnOnTranslation';
import { Segmented } from '@/components/ui/segmented';
import { useTranslationStatus } from '@/hooks/useTranslationStatus';
import { translationService, type TranslationResult } from '@/services/translation';
import { useActivityStore } from '@/stores/activityStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useStudyStore } from '@/stores/studyStore';

const VIEWS = [{ value: 'both', label: 'Both' }, { value: 'translation', label: 'Translation only' }] as const;

export function TranslatePanel({ notebookId }: { notebookId: string }) {
  const selection = useStudyStore((state) => state.selection);
  const openPage = useStudyStore((state) => state.openPage);
  const setSelection = useStudyStore((state) => state.setSelection);
  const [view, setView] = useState<'both' | 'translation'>('both');
  const language = useSettingsStore((state) => state.translationLanguage);
  const update = useSettingsStore((state) => state.update);
  const record = useActivityStore((state) => state.record);
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const text = selection?.notebookId === notebookId ? selection.text : '';
  const page = openPage?.notebookId === notebookId ? openPage : null;
  const engine = useTranslationStatus(language);
  const target = LANGUAGES.find((item) => item.code === language)!;

  useEffect(() => {
    if (!text) return;
    let active = true;
    setResult(null);
    setFailed(false);
    translationService
      .translate(text, language)
      .then((next) => {
        if (!active) return;
        setResult(next);
        if (next.status === 'translated' && language !== 'en') record({ type: 'text_translated', notebookId });
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
    };
  }, [attempt, engine.status, language, notebookId, record, text]);

  const done = result?.status === 'translated' ? result : null;

  return (
    <div className="flex h-full flex-col overflow-y-auto p-5">
      <p className="mb-2 text-sm font-semibold text-slate-500">Translate into</p>
      <div role="radiogroup" aria-label="Target language" className="grid grid-cols-2 gap-1.5">
        {LANGUAGES.map((item) => {
          const active = item.code === language;
          return (
            <button
              key={item.code}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => update({ translationLanguage: item.code as LanguageCode })}
              className={cn('relative flex h-14 items-center justify-between rounded-xl px-3.5 text-left transition active:scale-[0.97]', active ? 'text-white' : 'bg-paper hover:bg-cobalt-soft', item.code === 'en' && 'col-span-2 h-11')}
            >
              {active && <motion.span layoutId="language" transition={spring} className="absolute inset-0 rounded-xl bg-cobalt" />}
              <span className="relative">
                <span lang={item.code} className="block font-semibold leading-tight">{item.nativeName}</span>
                {item.code !== 'en' && <span className={cn('text-[13px]', active ? 'text-white/85' : 'text-slate-500')}>{item.name}</span>}
              </span>
              {active && <Check className="relative h-4 w-4" />}
            </button>
          );
        })}
      </div>

      {!text ? (
        <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
          <Languages className="mb-4 h-9 w-9 text-cobalt" strokeWidth={1.5} />
          <p className="font-serif text-xl">Select a passage to translate</p>
          <p className="mt-2 max-w-60 text-sm text-slate-500">Or take the whole page at once. The original stays beside it.</p>
          {page && <Button className="mt-5" onClick={() => setSelection(page)}><Languages className="h-4 w-4" /> Translate page {page.page}</Button>}
          {engine.status === 'download' && <div className="mt-6 w-full border-t border-border pt-5"><p className="mb-3 text-sm text-slate-500">{target.name} is added once, then works without sending your text anywhere.</p><TurnOnTranslation name={target.name} state={engine} /></div>}
        </div>
      ) : (
        <div className="mt-6">
          <Segmented label="Show" value={view} options={VIEWS} onChange={setView} className="mb-5" />
          {view === 'both' && (
            <>
              <p className="mb-1.5 text-sm font-semibold text-slate-500">English</p>
              <p className="max-h-60 overflow-y-auto whitespace-pre-line font-serif text-[17px] leading-relaxed text-ink-soft">{done?.original ?? text}</p>
              <div className="my-4 flex items-center gap-3">
                <span className="h-px flex-1 bg-border" />
                <motion.span key={`${language}${text}`} initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={spring} className="flex h-8 w-8 items-center justify-center rounded-full bg-lime">
                  <ArrowDown className="h-4 w-4" />
                </motion.span>
                <span className="h-px flex-1 bg-border" />
              </div>
            </>
          )}
          <AnimatePresence mode="wait">
            <motion.div key={`${language}-${text}-${result?.status ?? 'wait'}`} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={settle} aria-live="polite">
              {failed ? (
                <p className="text-red-700">The translation did not load. Try again.</p>
              ) : !result ? (
                <p className="flex items-center gap-2 text-slate-500"><LoaderCircle className="h-4 w-4 animate-spin" /> Translating into {target.name}</p>
              ) : done ? (
                <>
                  <p className="mb-1.5 text-sm font-semibold text-slate-500">{target.name}</p>
                  <p lang={language} className="whitespace-pre-line font-serif text-[21px] leading-[1.7]">{done.text}</p>
                  {done.partial && <p className="mt-3 text-sm text-slate-500">Only part of your selection has a prepared translation. The rest is left out.</p>}
                  {done.source && <p className={cn('mt-3 inline-block rounded-md px-2 py-0.5 text-xs font-medium', done.simulated ? 'bg-apricot-soft text-apricot-deep' : 'bg-lime-soft text-lime-deep')}>{done.source}</p>}
                  {done.simulated && engine.status === 'download' && <div className="mt-4"><p className="mb-2 text-sm text-slate-500">Turn on {target.name} to translate any passage, not only the samples.</p><TurnOnTranslation name={target.name} state={engine} /></div>}
                  <div className="mt-5 grid grid-cols-2 gap-2">
                    <Button
                      onClick={() =>
                        saveNote(notebookId, `${done.original}\n\n${done.text}`, {
                          title: `${target.name}: ${done.original.slice(0, 48)}…`, origin: 'translation', sourceId: selection?.sourceId, page: selection?.page,
                        })
                      }
                    >
                      <NotebookPen className="h-4 w-4" /> Save as note
                    </Button>
                    <Button variant="outline" onClick={() => readPassage(done.text, `${target.name} translation`, language)}><Volume2 className="h-4 w-4" /> Listen</Button>
                    <Button variant="outline" onClick={() => void copyText(done.text)}><Copy className="h-4 w-4" /> Copy</Button>
                    <Button variant="outline" onClick={() => void askCompanion(notebookId, 'explain', '', selection && { ...selection, text: done.original })}><MessageCircle className="h-4 w-4" /> Explain it</Button>
                  </div>
                </>
              ) : (
                <div className="rounded-xl bg-paper p-4">
                  {result?.status === 'download' ? (
                    <>
                      <p className="mb-1 font-semibold">{target.name} needs a one-time download</p>
                      <p className="mb-4 text-sm text-ink-soft">After that it works on your device, and your text is not sent anywhere.</p>
                      <TurnOnTranslation name={target.name} state={engine} />
                    </>
                  ) : (
                    <>
                      <p className="font-semibold">This browser cannot translate new passages</p>
                      <p className="mt-1 text-sm text-ink-soft">Open ShikshaSetu in an up-to-date Chrome or Edge on a computer. Sentences in the sample documents work everywhere, such as the first paragraph on page 2 of Transport Layer.</p>
                    </>
                  )}
                </div>
              )}
            </motion.div>
          </AnimatePresence>
          {done && language !== 'en' && (
            <details className="mt-5 border-t border-border pt-4">
              <summary className="cursor-pointer font-semibold">Voice and speed</summary>
              <div className="-mx-3"><VoiceOptions language={language} /></div>
            </details>
          )}
          {(result || failed) && (
            <button type="button" onClick={() => setAttempt((value) => value + 1)} className="mt-4 text-sm font-semibold text-cobalt hover:underline">Translate again</button>
          )}
        </div>
      )}
    </div>
  );
}
