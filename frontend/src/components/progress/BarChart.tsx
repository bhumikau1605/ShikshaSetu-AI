import { useState } from 'react';
import { motion } from 'framer-motion';
import type { DayStats } from '@/hooks/useStudyStats';
import { cn } from '@/lib/utils';

interface BarChartProps {
  days: DayStats[];
  value: (day: DayStats) => number;
  /** Turns a number into words, such as "12 minutes". */
  describe: (value: number) => string;
  /** Dashed line for a daily goal. */
  goal?: number;
}

export function BarChart({ days, value, describe, goal = 0 }: BarChartProps) {
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(1, goal, ...days.map(value));
  const shown = days[active ?? days.length - 1];
  const every = days.length > 14 ? 7 : 1;
  return (
    <figure>
      <figcaption aria-live="polite" className="mb-4 text-ink-soft">
        <strong className="text-ink">{shown.isToday ? 'Today' : shown.date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })}</strong>: {describe(value(shown))}
      </figcaption>
      <div className="relative flex h-52 items-end gap-[3px] sm:gap-1.5" onPointerLeave={() => setActive(null)}>
        {goal > 0 && (
          <span className="pointer-events-none absolute inset-x-0 border-t-2 border-dashed border-[#e98a52]" style={{ bottom: `${(goal / max) * 100}%` }}>
            <span className="absolute -top-6 right-0 bg-paper pl-1 text-xs font-semibold text-apricot-deep">Daily goal</span>
          </span>
        )}
        {days.map((day, i) => (
          <button
            key={i}
            type="button"
            aria-label={`${day.date.toLocaleDateString()}: ${describe(value(day))}`}
            onPointerEnter={() => setActive(i)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className="flex h-full min-w-0 flex-1 items-end rounded"
          >
            <motion.span
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(1.5, (value(day) / max) * 100)}%` }}
              transition={{ type: 'spring', stiffness: 170, damping: 22, delay: i * 0.012 }}
              className={cn('block w-full rounded-t-md transition-colors', value(day) === 0 ? 'bg-slate-200' : (active ?? days.length - 1) === i ? 'bg-ink' : 'bg-cobalt')}
            />
          </button>
        ))}
      </div>
      <div aria-hidden="true" className="mt-2 flex gap-[3px] text-xs text-slate-500 sm:gap-1.5">
        {days.map((day, i) => (
          <span key={i} className="min-w-0 flex-1 whitespace-nowrap text-center">{(days.length - 1 - i) % every === 0 ? (every === 1 ? day.label : day.date.getDate()) : ''}</span>
        ))}
      </div>
    </figure>
  );
}
