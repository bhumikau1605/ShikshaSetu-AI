import { useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, Check, RotateCcw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { spring } from '@/lib/motion';
import { cn } from '@/lib/utils';
import { useActivityStore } from '@/stores/activityStore';
import { useAttemptStore } from '@/stores/collections';
import { newId } from '@/stores/createCollection';
import type { Attempt, Question, Quiz } from '@/types';

const normal = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim();

/** Short answers are correct when they contain every keyword. `a|b` accepts either word. */
function isCorrect(question: Question, given: string): boolean {
  if (question.kind !== 'short') return given === question.answer;
  const answer = normal(given);
  return (question.keywords ?? [normal(question.answer)]).every((word) => word.split('|').some((option) => answer.includes(normal(option))));
}

/** A fixed order per question, so choices do not move while answering. */
const shuffled = (question: Question) =>
  question.kind === 'boolean' ? question.options : question.options.map((option, i) => ({ option, key: Math.sin((i + 1) * (question.id.charCodeAt(question.id.length - 1) + 3)) })).sort((a, b) => a.key - b.key).map((item) => item.option);

export function QuizSession({ quiz, onClose }: { quiz: Quiz; onClose: () => void }) {
  const addAttempt = useAttemptStore((state) => state.add);
  const record = useActivityStore((state) => state.record);
  const [questions, setQuestions] = useState(quiz.questions);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Attempt['answers']>([]);
  const [draft, setDraft] = useState('');

  const question = questions[index];
  const options = useMemo(() => (question ? shuffled(question) : []), [question]);
  const current = answers[index];
  const finished = index >= questions.length;
  const score = answers.filter((answer) => answer.correct).length;
  const missed = questions.filter((_, i) => answers[i] && !answers[i].correct);

  const submit = (given: string) => {
    if (current || !given.trim()) return;
    setAnswers([...answers, { questionId: question.id, given: given.trim(), correct: isCorrect(question, given) }]);
  };
  // Short answers can be right in words the check does not know, so the student has the last say.
  const accept = () => setAnswers(answers.map((answer, i) => (i === index ? { ...answer, correct: true } : answer)));
  const next = () => {
    setDraft('');
    setIndex(index + 1);
    if (index + 1 === questions.length) {
      addAttempt({ id: newId('attempt'), quizId: quiz.id, notebookId: quiz.notebookId, at: new Date().toISOString(), answers });
      record({ type: 'quiz_completed', notebookId: quiz.notebookId, correct: score, total: questions.length });
    }
  };
  const retry = (list: Question[]) => {
    setQuestions(list);
    setAnswers([]);
    setIndex(0);
    setDraft('');
  };

  if (finished) {
    return (
      <div className="mx-auto max-w-2xl px-5 py-12">
        <motion.p initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }} className="origin-left font-serif text-[clamp(72px,12vw,128px)] leading-none">
          {score}<span className="text-slate-300">/{questions.length}</span>
        </motion.p>
        <h1 className="mt-3 text-3xl">{missed.length === 0 ? 'Every answer was right' : `${missed.length} to look at again`}</h1>
        <div className="mt-6 flex flex-wrap gap-2">
          {missed.length > 0 && <Button size="lg" onClick={() => retry(missed)}><RotateCcw className="h-4 w-4" /> Retry the ones I missed</Button>}
          <Button size="lg" variant="outline" onClick={() => retry(quiz.questions)}>Take the whole quiz again</Button>
          <Button size="lg" variant="ghost" onClick={onClose}>Finish</Button>
        </div>
        <ol className="mt-10">
          {questions.map((item, i) => (
            <motion.li key={item.id} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ ...spring, delay: 0.25 + i * 0.07 }} className="flex gap-4 border-t border-border py-4">
              <span className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', answers[i]?.correct ? 'bg-lime' : 'bg-[#f0a878]')}>{answers[i]?.correct ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />}</span>
              <div>
                <p className="font-semibold">{item.prompt}</p>
                {!answers[i]?.correct && <p className="mt-1 text-sm text-slate-500">You answered: {answers[i]?.given}</p>}
                <p className="mt-1 text-ink-soft"><strong className="text-ink">{item.answer}</strong>{item.answer.endsWith('.') ? ' ' : '. '}{item.explanation}</p>
              </div>
            </motion.li>
          ))}
        </ol>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-5 py-6">
      <div className="mb-10 flex items-center gap-4">
        <Button variant="ghost" size="icon" aria-label="Leave the quiz" onClick={onClose}><ArrowLeft className="h-5 w-5" /></Button>
        <div role="progressbar" aria-label="Quiz progress" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={answers.length} className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-200">
          <motion.div className="h-full rounded-full bg-cobalt" animate={{ width: `${(answers.length / questions.length) * 100}%` }} transition={spring} />
        </div>
        <span className="text-sm font-semibold text-slate-500">{index + 1} of {questions.length}</span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={question.id} initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60 }} transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}>
          <h1 className="text-[clamp(26px,3.6vw,38px)] leading-tight">{question.prompt}</h1>
          {question.kind === 'short' ? (
            <form
              onSubmit={(event: FormEvent) => {
                event.preventDefault();
                submit(draft);
              }}
              className="mt-7"
            >
              <textarea autoFocus aria-label="Your answer" rows={3} disabled={Boolean(current)} value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Answer in your own words" className="w-full rounded-2xl bg-white p-4 text-lg shadow-[0_0_0_1px_var(--color-border)] outline-none focus-visible:shadow-[0_0_0_2px_var(--color-cobalt)]" />
              {!current && <Button type="submit" size="lg" className="mt-3" disabled={!draft.trim()}>Check my answer</Button>}
            </form>
          ) : (
            <div className="mt-7 grid gap-2.5">
              {options.map((option, i) => {
                const right = current && option === question.answer;
                const wrong = current && option === current.given && !current.correct;
                return (
                  <motion.button
                    key={option}
                    type="button"
                    disabled={Boolean(current)}
                    onClick={() => submit(option)}
                    initial={{ opacity: 0, y: 14 }}
                    animate={{ opacity: current && !right && !wrong ? 0.45 : 1, y: 0, x: wrong ? [0, -9, 9, -5, 0] : 0, scale: right ? [1, 1.03, 1] : 1 }}
                    transition={{ duration: 0.32, delay: current ? 0 : i * 0.05 }}
                    whileHover={current ? undefined : { x: 7 }}
                    className={cn('flex min-h-[60px] items-center justify-between gap-3 rounded-2xl px-5 py-3 text-left text-lg font-medium transition-colors', right ? 'bg-lime' : wrong ? 'bg-[#f0a878]' : 'bg-white shadow-[0_0_0_1px_var(--color-border)] enabled:hover:shadow-[0_0_0_2px_var(--color-cobalt)]')}
                  >
                    {option}
                    {right ? <Check className="h-5 w-5 shrink-0" /> : wrong ? <X className="h-5 w-5 shrink-0" /> : null}
                  </motion.button>
                );
              })}
            </div>
          )}
          <div aria-live="polite">
            {current && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={spring} className="mt-6">
                <p className="font-serif text-2xl">{current.correct ? 'Correct' : 'Not quite'}</p>
                {question.kind === 'short' && <p className="mt-1"><span className="text-slate-500">Model answer:</span> {question.answer}</p>}
                <p className="mt-1 text-ink-soft">{question.explanation}</p>
                <div className="mt-5 flex flex-wrap gap-2">
                  <Button size="lg" autoFocus onClick={next}>{index + 1 === questions.length ? 'See my score' : 'Next question'} <ArrowRight className="h-4 w-4" /></Button>
                  {question.kind === 'short' && !current.correct && <Button size="lg" variant="outline" onClick={accept}>My answer means the same</Button>}
                </div>
              </motion.div>
            )}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
