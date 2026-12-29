import { daysAgo } from '@/hooks/useStudyStats';
import type { ActivityEvent, ActivityType } from '@/types';

/** A made-up month, only shown on Progress when the student turns on the example. Never saved. */
export function exampleActivity(): ActivityEvent[] {
  const events: ActivityEvent[] = [];
  const add = (type: ActivityType, day: number, i: number, extra: Partial<ActivityEvent> = {}) =>
    events.push({ id: `example-${type}-${day}-${i}`, type, at: daysAgo(day).toISOString(), notebookId: 'nb-4', ...extra });
  for (let day = 29; day >= 0; day -= 1) {
    if (day % 9 === 4) continue;
    const effort = 0.55 + 0.45 * Math.sin(day * 1.7) + (29 - day) / 60;
    for (let i = 0; i < 12 + effort * 26; i += 1) add('study_minute', day, i);
    for (let i = 0; i < 2 + effort * 7; i += 1) add('page_viewed', day, i, { sourceId: 'src-4', page: i + 1 });
    for (let i = 0; i < effort * 15; i += 1) add('card_reviewed', day, i, { correct: (i * 7 + day) % 10 < 5 + (29 - day) / 8 ? 1 : 0, total: 1 });
    if (day % 3 === 0) add('note_created', day, 0);
    if (day % 5 === 0) add('quiz_completed', day, 0, { correct: Math.min(5, 2 + Math.round((29 - day) / 9)), total: 5 });
  }
  return events;
}
