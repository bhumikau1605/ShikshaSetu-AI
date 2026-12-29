import { useMemo } from 'react';
import { useActivityStore } from '@/stores/activityStore';
import type { ActivityEvent } from '@/types';

export const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
export const daysAgo = (count: number) => {
  const date = new Date();
  date.setDate(date.getDate() - count);
  return date;
};

export interface DayStats {
  date: Date;
  label: string;
  isToday: boolean;
  events: number;
  minutes: number;
  pages: number;
  cards: number;
  known: number;
  notes: number;
  questions: number;
}

function summarise(date: Date, events: ActivityEvent[], isToday: boolean): DayStats {
  const of = (type: ActivityEvent['type']) => events.filter((event) => event.type === type);
  return {
    date,
    isToday,
    label: date.toLocaleDateString(undefined, { weekday: 'short' }),
    events: events.length,
    minutes: of('study_minute').length,
    pages: new Set(of('page_viewed').map((event) => `${event.sourceId}:${event.page}`)).size,
    cards: of('card_reviewed').length,
    known: of('card_reviewed').filter((event) => event.correct).length,
    notes: of('note_created').length,
    questions: of('question_asked').length,
  };
}

/** Works out daily totals from recorded activity. Nothing here is made up. */
export function studyStats(events: ActivityEvent[], days: number) {
  const byDay = new Map<string, ActivityEvent[]>();
  for (const event of events) {
    const key = dayKey(new Date(event.at));
    const list = byDay.get(key);
    if (list) list.push(event);
    else byDay.set(key, [event]);
  }
  const range = Array.from({ length: days }, (_, i) => {
    const date = daysAgo(days - 1 - i);
    return summarise(date, byDay.get(dayKey(date)) ?? [], i === days - 1);
  });

  // A streak still stands before the first activity of the day.
  let streak = 0;
  for (let i = byDay.has(dayKey(new Date())) ? 0 : 1; byDay.has(dayKey(daysAgo(i))); i += 1) streak += 1;
  let longest = streak;
  let run = 0;
  let previous = 0;
  for (const time of [...byDay.values()].map(([event]) => new Date(event.at).setHours(12, 0, 0, 0)).sort((a, b) => a - b)) {
    run = previous && Math.round((time - previous) / 86_400_000) === 1 ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = time;
  }
  return { range, today: range[range.length - 1], streak, longest };
}

export function useStudyStats(days = 7) {
  const events = useActivityStore((state) => state.events);
  return useMemo(
    () => ({ ...studyStats(events, days), lastPage: events.filter((event) => event.type === 'page_viewed').slice(-1)[0] }),
    [days, events]
  );
}
