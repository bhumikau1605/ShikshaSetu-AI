import type { Card } from '@/types';

/** Days to wait after each correct answer in a row. A missed card goes back to the start. */
const WAIT_DAYS = [0, 1, 3, 7, 16, 35];
const DAY = 24 * 60 * 60 * 1000;

export const isDue = (card: Card) => new Date(card.dueAt).getTime() <= Date.now();
/** Known well enough that it only comes back after a week or more. */
export const isMastered = (card: Card) => card.step >= 3;

export function reviewed(card: Card, known: boolean): Pick<Card, 'step' | 'dueAt' | 'history'> {
  const step = known ? Math.min(card.step + 1, WAIT_DAYS.length - 1) : 0;
  const at = new Date();
  return {
    step,
    dueAt: new Date(at.getTime() + WAIT_DAYS[step] * DAY).toISOString(),
    history: [...card.history, { at: at.toISOString(), known }],
  };
}

export const waitLabel = (step: number) => {
  const days = WAIT_DAYS[step];
  return days === 0 ? 'later today' : days === 1 ? 'tomorrow' : `in ${days} days`;
};
