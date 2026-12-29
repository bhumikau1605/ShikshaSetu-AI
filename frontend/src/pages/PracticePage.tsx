import { useState } from 'react';
import { motion } from 'framer-motion';
import { ListChecks, Play, Trash2 } from 'lucide-react';
import { useParams, useSearchParams } from 'react-router-dom';
import { QuizSession } from '@/components/practice/QuizSession';
import { GenerateBar } from '@/components/study/GenerateBar';
import { BasisTag } from '@/components/ui/basis-tag';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/empty-state';
import { deleteQuiz } from '@/lib/library';
import { spring } from '@/lib/motion';
import { createQuiz } from '@/lib/studyActions';
import { useAttemptStore, useQuizStore } from '@/stores/collections';
import { useNotebookStore } from '@/stores/notebookStore';
import { useUIStore } from '@/stores/uiStore';

/** Every quiz, or the quizzes of one notebook when it opens inside a workspace. */
export function PracticePage() {
  const { id: notebookId } = useParams();
  const [params, setParams] = useSearchParams();
  const quizzes = useQuizStore((state) => state.items).filter((quiz) => !notebookId || quiz.notebookId === notebookId);
  const attempts = useAttemptStore((state) => state.items);
  const notebooks = useNotebookStore((state) => state.notebooks);
  const confirm = useUIStore((state) => state.confirm);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = quizzes.find((quiz) => quiz.id === (openId ?? params.get('quiz')));

  if (open) {
    return (
      <QuizSession
        key={open.id}
        quiz={open}
        onClose={() => {
          setOpenId(null);
          setParams({}, { replace: true });
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-5 py-7 sm:px-8">
      <h1 className={notebookId ? 'text-4xl' : 'text-[clamp(40px,5vw,64px)] leading-none'}>Practice</h1>
      <p className="mb-6 mt-2 text-ink-soft">Answer, see why, and retry what you missed.</p>
      {notebookId && <div className="mb-8"><GenerateBar notebookId={notebookId} makes="a quiz" create={createQuiz} /></div>}
      {quizzes.length === 0 ? (
        <EmptyState icon={ListChecks} title="No quizzes yet">{notebookId ? 'Make one from a topic above, or select text while you read.' : 'Open a notebook to make a quiz from what you are reading.'}</EmptyState>
      ) : (
        <ul>
          {quizzes.map((quiz, i) => {
            const own = attempts.filter((attempt) => attempt.quizId === quiz.id);
            const share = (attempt: (typeof own)[number]) => attempt.answers.filter((answer) => answer.correct).length / Math.max(1, attempt.answers.length);
            const best = own.length ? Math.round(Math.max(...own.map(share)) * 100) : null;
            return (
              <motion.li key={quiz.id} layout initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ ...spring, delay: Math.min(i * 0.05, 0.3) }} className="group flex flex-wrap items-center gap-x-5 gap-y-3 border-b border-border py-5">
                <div className="min-w-52 flex-1">
                  <h2 className="text-2xl">{quiz.title}</h2>
                  <p className="mb-2 mt-0.5 text-sm text-slate-500">
                    {quiz.questions.length} questions{!notebookId && `, ${notebooks.find((item) => item.id === quiz.notebookId)?.title ?? 'Notebook'}`}, {own.length ? `${own.length} ${own.length === 1 ? 'attempt' : 'attempts'}` : 'not tried yet'}
                  </p>
                  <BasisTag basis={quiz.basis} />
                </div>
                {own.length > 0 && (
                  <div aria-label={`Scores: ${own.slice(-8).map((attempt) => `${Math.round(share(attempt) * 100)}%`).join(', ')}`} className="flex h-12 items-end gap-1">
                    {own.slice(-8).map((attempt) => (
                      <motion.span key={attempt.id} initial={{ height: 0 }} animate={{ height: `${Math.max(10, share(attempt) * 100)}%` }} transition={{ ...spring, delay: 0.2 }} title={`${Math.round(share(attempt) * 100)}%`} className="w-2.5 rounded-sm bg-cobalt" />
                    ))}
                  </div>
                )}
                {best !== null && <p className="w-20 text-right"><span className="font-serif text-3xl">{best}%</span><span className="block text-xs text-slate-500">best score</span></p>}
                <Button onClick={() => setOpenId(quiz.id)}><Play className="h-4 w-4 fill-current" /> {own.length ? 'Again' : 'Start'}</Button>
                <Button variant="ghost" size="icon" aria-label={`Delete ${quiz.title}`} title="Delete" onClick={() => confirm({ title: `Delete “${quiz.title}”?`, description: 'The quiz and its scores will be removed.', action: 'Delete quiz', onConfirm: () => deleteQuiz(quiz.id) })}><Trash2 className="h-4 w-4" /></Button>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
