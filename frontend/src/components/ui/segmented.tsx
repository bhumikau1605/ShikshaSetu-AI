import { useId } from 'react';
import { motion } from 'framer-motion';
import { spring } from '@/lib/motion';
import { cn } from '@/lib/utils';

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}

/** A row of choices with a marker that slides to the selected one. */
export function Segmented<T extends string>({ label, value, options, onChange, className }: SegmentedProps<T>) {
  const id = useId();
  return (
    <div role="group" aria-label={label} className={cn('flex rounded-xl bg-paper-soft p-1', className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={cn('relative h-9 flex-1 whitespace-nowrap px-3 text-sm font-semibold transition-colors', value === option.value ? 'text-ink' : 'text-slate-500 hover:text-ink')}
        >
          {value === option.value && (
            <motion.span layoutId={id} transition={spring} className="absolute inset-0 rounded-lg bg-white shadow-[0_0_0_1px_var(--color-border)]" />
          )}
          <span className="relative">{option.label}</span>
        </button>
      ))}
    </div>
  );
}
