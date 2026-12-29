import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { LEVELS } from '@/components/study/CompanionPanel';
import { Button } from '@/components/ui/button';
import { Segmented } from '@/components/ui/segmented';
import { SpeedControl, VoicePicker } from '@/components/study/VoiceOptions';
import { TurnOnTranslation } from '@/components/study/TurnOnTranslation';
import { useTranslationStatus } from '@/hooks/useTranslationStatus';
import { languageName } from '@/services/translation';
import { LANGUAGES, type LanguageCode } from '@/lib/languages';
import { spring } from '@/lib/motion';
import { resetEverything } from '@/lib/persistence';
import { cn } from '@/lib/utils';
import { useSettingsStore } from '@/stores/settingsStore';
import { useUIStore } from '@/stores/uiStore';

function Row({ title, detail, children }: { title: string; detail?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-10 gap-y-3 border-t border-border py-5">
      <div className="min-w-56 flex-1">
        <h2 className="font-sans text-base font-semibold tracking-normal">{title}</h2>
        {detail && <p className="mt-0.5 text-sm text-slate-500">{detail}</p>}
      </div>
      {children}
    </div>
  );
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)} className={cn('flex h-8 w-[54px] items-center rounded-full p-1 transition-colors', checked ? 'justify-end bg-cobalt' : 'bg-slate-300')}>
      <motion.span layout transition={spring} className="h-6 w-6 rounded-full bg-white" />
    </button>
  );
}

const GOALS = [
  { key: 'pages', label: 'Pages', max: 50, step: 1 },
  { key: 'cards', label: 'Cards', max: 100, step: 5 },
  { key: 'minutes', label: 'Minutes', max: 180, step: 5 },
] as const;

export function SettingsPage() {
  const settings = useSettingsStore();
  const { update } = settings;
  const engine = useTranslationStatus(settings.translationLanguage);
  const target = languageName(settings.translationLanguage);
  const [voiceLanguage, setVoiceLanguage] = useState<LanguageCode>(settings.readingLanguage);
  const confirm = useUIStore((state) => state.confirm);

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:px-10">
      <h1 className="mb-8 text-[clamp(40px,5vw,64px)] leading-none">Settings</h1>
      <Row title="Your name" detail="Used in your greeting. It stays on this device.">
        <input aria-label="Your name" value={settings.name} maxLength={30} onChange={(event) => update({ name: event.target.value })} placeholder="Add your name" className="h-11 w-56 rounded-xl bg-white px-4 shadow-[0_0_0_1px_var(--color-border)] outline-none focus-visible:shadow-[0_0_0_2px_var(--color-cobalt)]" />
      </Row>
      <Row title="Translate into" detail="You can still switch language each time.">
        <div role="radiogroup" aria-label="Translation language" className="flex flex-wrap gap-1.5">
          {LANGUAGES.filter((item) => item.code !== 'en').map((item) => (
            <button key={item.code} type="button" role="radio" aria-checked={settings.translationLanguage === item.code} onClick={() => update({ translationLanguage: item.code })} className={cn('rounded-xl px-4 py-2 text-left transition active:scale-95', settings.translationLanguage === item.code ? 'bg-cobalt text-white' : 'bg-white hover:bg-cobalt-soft')}>
              <span lang={item.code} className="block font-semibold leading-tight">{item.nativeName}</span><span className="text-[13px] opacity-85">{item.name}</span>
            </button>
          ))}
          <div className="mt-3 w-full">{engine.status === 'ready' ? <p className="text-sm font-medium text-lime-deep">{target} is ready to use.</p> : engine.status === 'download' ? <TurnOnTranslation name={target} state={engine} /> : engine.status === 'unavailable' ? <p className="max-w-sm text-sm text-slate-500">This browser can only show the prepared sample translations. Use an up-to-date Chrome or Edge on a computer to translate anything.</p> : null}</div>
        </div>
      </Row>
      <Row title="Explanations start at"><Segmented label="Explanation level" value={settings.explanationLevel} options={LEVELS} onChange={(explanationLevel) => update({ explanationLevel })} /></Row>
      <Row title="Reading speed" detail="Changes straight away, even while something is being read."><div className="w-full max-w-sm"><SpeedControl /></div></Row>
      <Row title="Voices" detail="Pick a language, choose its voice and try it.">
        <div className="w-full max-w-sm">
          <div role="radiogroup" aria-label="Voice language" className="mb-3 flex flex-wrap gap-1.5">
            {LANGUAGES.map((item) => <button key={item.code} type="button" role="radio" aria-checked={voiceLanguage === item.code} onClick={() => setVoiceLanguage(item.code)} className={cn('h-10 rounded-lg px-3 text-sm font-semibold transition-colors', voiceLanguage === item.code ? 'bg-ink text-white' : 'bg-white hover:bg-cobalt-soft')}><span lang={item.code}>{item.nativeName}</span></button>)}
          </div>
          <VoicePicker language={voiceLanguage} />
        </div>
      </Row>
      <Row title="Daily goals">
        <div className="flex gap-3">
          {GOALS.map((goal) => (
            <label key={goal.key} className="text-sm text-slate-500">
              {goal.label}
              <input type="number" min={goal.step} max={goal.max} step={goal.step} value={settings.goals[goal.key]} onChange={(event) => { const next = Math.round(Number(event.target.value)); if (next >= 1 && next <= goal.max) update({ goals: { ...settings.goals, [goal.key]: next } }); }} className="mt-1 block h-11 w-20 rounded-xl bg-white px-3 text-base font-semibold text-ink shadow-[0_0_0_1px_var(--color-border)] outline-none focus-visible:shadow-[0_0_0_2px_var(--color-cobalt)]" />
            </label>
          ))}
        </div>
      </Row>
      <Row title="Streaks and milestones" detail="Turn these off if you prefer to study without them."><Switch label="Streaks and milestones" checked={settings.showStreaks} onChange={(showStreaks) => update({ showStreaks })} /></Row>
      <Row title="Larger text"><Switch label="Larger text" checked={settings.largeText} onChange={(largeText) => update({ largeText })} /></Row>
      <Row title="Reduce motion" detail="Your system setting is always respected too."><Switch label="Reduce motion" checked={settings.reduceMotion} onChange={(reduceMotion) => update({ reduceMotion })} /></Row>
      <Row title="Your data" detail="Everything is saved in this browser only. Nothing is uploaded.">
        <Button variant="outline" className="text-red-700" onClick={() => confirm({ title: 'Delete everything?', description: 'All notebooks, PDFs, notes, flashcards, diagrams and progress in this browser will be removed. This cannot be undone.', action: 'Delete everything', onConfirm: () => void resetEverything() })}>Delete everything</Button>
      </Row>
    </div>
  );
}
