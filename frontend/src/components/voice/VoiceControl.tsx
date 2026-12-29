import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Mic, MicOff } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { createRecognition, type Recognition } from '@/components/voice/speechRecognition';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { toast } from '@/components/ui/toaster';
import { askCompanion, createDiagram, createFlashcards, createQuiz, currentPassage, readPassage, saveNote } from '@/lib/studyActions';
import { parseVoiceCommand, VOICE_EXAMPLES, type VoiceCommand } from '@/lib/voiceCommands';
import { useNotebookStore } from '@/stores/notebookStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSpeechStore } from '@/stores/speechStore';
import { useStudyStore } from '@/stores/studyStore';
import { useUIStore } from '@/stores/uiStore';

type Phase = 'idle' | 'listening' | 'understood' | 'unknown';

const ERRORS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it in your browser settings, or type the command.',
  'service-not-allowed': 'Voice recognition is turned off in this browser. Type the command instead.',
  'no-speech': 'I did not hear anything. Try again a little closer to the microphone.',
  'audio-capture': 'No microphone was found. You can type the command instead.',
  network: 'Voice recognition needs an internet connection in this browser.',
};

/** Runs one command from the fixed list in lib/voiceCommands. Nothing here can delete anything. */
export function VoiceControl() {
  const open = useUIStore((state) => state.voiceOpen);
  const setOpen = useUIStore((state) => state.setVoiceOpen);
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [phase, setPhase] = useState<Phase>('idle');
  const [heard, setHeard] = useState('');
  const [typed, setTyped] = useState('');
  const [error, setError] = useState('');
  const [command, setCommand] = useState<VoiceCommand | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const run = useCallback(
    async (next: VoiceCommand) => {
      const speech = useSpeechStore.getState();
      const passage = currentPassage();
      const notebookId = pathname.match(/^\/notebooks\/([^/]+)/)?.[1] ?? passage?.notebookId;
      const follow = (to: string | null) => to && navigate(to);
      const needText = () => toast({ title: 'Open a page first', description: 'Go to a document, or select the text you mean, then try again.' });
      switch (next.type) {
        case 'open': return navigate(next.to);
        case 'pause': return speech.pause();
        case 'resume': return speech.resume();
        case 'stop': return speech.stop();
        case 'search': return useUIStore.getState().setSearchOpen(true);
        case 'read':
          if (pathname.includes('/sources/')) return window.dispatchEvent(new Event('shikshasetu:read-page'));
          return passage ? readPassage(passage.text, 'Selected text') : needText();
        case 'note':
          if (!notebookId) return navigate('/notes');
          return navigate(`/notebooks/${notebookId}/notes`, { state: { noteId: saveNote(notebookId, '', { title: 'Untitled note', silent: true }).id } });
        default:
      }
      if (!passage || !notebookId) return needText();
      switch (next.type) {
        case 'translate':
          useSettingsStore.getState().update({ translationLanguage: next.language });
          // A whole page can be translated too, so the open page becomes the selection.
          useStudyStore.getState().setSelection(passage);
          return useStudyStore.getState().openPanel('translate');
        case 'explain': return askCompanion(notebookId, 'explain');
        case 'flashcards': return follow(await createFlashcards(notebookId, passage.text));
        case 'quiz': return follow(await createQuiz(notebookId, passage.text));
        case 'visualise': return follow(await createDiagram(notebookId, passage.text));
        default:
      }
    },
    [navigate, pathname]
  );

  const handle = useCallback(
    (text: string) => {
      setHeard(text);
      setError('');
      const next = parseVoiceCommand(text, useNotebookStore.getState().notebooks, useSettingsStore.getState().translationLanguage);
      setCommand(next);
      setPhase(next ? 'understood' : 'unknown');
      if (!next) return;
      // Long enough to read what was understood, and to cancel it.
      timer.current = setTimeout(() => {
        setOpen(false);
        void run(next);
      }, 1100);
    },
    [run, setOpen]
  );
  const handleRef = useRef(handle);
  handleRef.current = handle;

  const listen = useCallback(() => {
    clearTimeout(timer.current);
    recognition.current?.abort();
    setHeard('');
    setError('');
    setCommand(null);
    const next = createRecognition();
    if (!next) {
      setPhase('idle');
      setError('This browser cannot recognise speech. Type a command instead, or try Chrome or Edge.');
      return;
    }
    recognition.current = next;
    next.lang = 'en-IN';
    next.interimResults = true;
    next.maxAlternatives = 1;
    let finished = false;
    next.onresult = (event) => {
      const result = event.results[event.results.length - 1];
      setHeard(result[0].transcript);
      if (result.isFinal) {
        finished = true;
        handleRef.current(result[0].transcript);
      }
    };
    next.onerror = (event) => {
      if (event.error === 'aborted') return;
      finished = true;
      setPhase('idle');
      setError(ERRORS[event.error] ?? 'Listening stopped. Try again, or type the command.');
    };
    next.onend = () => !finished && setPhase((current) => (current === 'listening' ? 'idle' : current));
    try {
      next.start();
      setPhase('listening');
    } catch {
      setPhase('idle');
      setError('Listening could not start. Try again, or type the command.');
    }
  }, []);

  useEffect(() => {
    if (open) {
      setTyped('');
      // Reading aloud would be picked up by the microphone.
      useSpeechStore.getState().pause();
      listen();
    } else {
      recognition.current?.abort();
      setPhase('idle');
    }
  }, [listen, open]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        clearTimeout(timer.current);
        setOpen(next);
      }}
    >
      <DialogContent className="justify-items-center text-center">
        <DialogHeader className="items-center">
          <DialogTitle>{phase === 'listening' ? 'Listening' : phase === 'understood' ? command?.label : phase === 'unknown' ? 'I don’t know that command' : 'Voice commands'}</DialogTitle>
          <DialogDescription aria-live="polite" className="min-h-6 text-base">{heard ? `“${heard}”` : phase === 'listening' ? 'Say a command' : error || 'Press the microphone and say a command'}</DialogDescription>
        </DialogHeader>
        <button type="button" aria-label={phase === 'listening' ? 'Stop listening' : 'Start listening'} onClick={() => (phase === 'listening' ? (recognition.current?.abort(), setPhase('idle')) : listen())} className="relative my-5 flex h-24 w-24 items-center justify-center rounded-full">
          {phase === 'listening' && [0, 1, 2].map((i) => <motion.span key={i} initial={{ scale: 1, opacity: 0.45 }} animate={{ scale: 2, opacity: 0 }} transition={{ duration: 1.9, repeat: Infinity, delay: i * 0.6, ease: 'easeOut' }} className="absolute inset-0 rounded-full bg-cobalt" />)}
          <motion.span animate={{ backgroundColor: phase === 'understood' ? '#dce9a4' : phase === 'listening' ? '#315ef5' : '#17191f', color: phase === 'understood' ? '#17191f' : '#ffffff' }} whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.93 }} className="relative flex h-full w-full items-center justify-center rounded-full">
            {phase === 'understood' ? <Check className="h-9 w-9" /> : error && phase === 'idle' ? <MicOff className="h-8 w-8" /> : <Mic className="h-9 w-9" />}
          </motion.span>
        </button>
        {phase === 'understood' ? (
          <Button variant="outline" onClick={() => { clearTimeout(timer.current); setPhase('idle'); setHeard(''); }}>Cancel</Button>
        ) : (
          <>
            <form
              className="flex w-full gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                recognition.current?.abort();
                if (typed.trim()) handle(typed);
              }}
            >
              <input aria-label="Type a command" value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="Or type a command" className="h-11 flex-1 rounded-xl bg-paper px-4 outline-none focus-visible:ring-2 focus-visible:ring-cobalt" />
              <Button type="submit" size="lg" disabled={!typed.trim()}>Run</Button>
            </form>
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              {VOICE_EXAMPLES.map((example) => <button key={example} type="button" onClick={() => { recognition.current?.abort(); handle(example); }} className="h-9 rounded-lg bg-paper px-3 text-sm font-medium transition hover:bg-lime active:scale-95">{example}</button>)}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
