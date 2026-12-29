import { AnimatePresence, motion } from 'framer-motion';
import { Check } from 'lucide-react';
import { Link } from 'react-router-dom';

interface GoalRingProps {
  label: string;
  value: number;
  target: number;
  color: string;
  action: string;
  to: string;
}

const RADIUS = 46;

export function GoalRing({ label, value, target, color, action, to }: GoalRingProps) {
  const done = value >= target;
  return (
    <Link to={to} className="group flex min-w-0 flex-1 flex-col items-center gap-3 rounded-2xl p-2 text-center">
      <span className="relative block aspect-square w-full max-w-[118px] transition-transform duration-300 group-hover:scale-105">
        <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
          <circle cx="55" cy="55" r={RADIUS} fill="none" stroke="var(--color-paper-soft)" strokeWidth="11" />
          <motion.circle
            cx="55" cy="55" r={RADIUS} fill="none" stroke={color} strokeWidth="11" strokeLinecap="round"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: Math.min(1, value / target) }}
            opacity={value > 0 ? 1 : 0}
            transition={{ type: 'spring', stiffness: 60, damping: 14, delay: 0.25 }}
          />
        </svg>
        <AnimatePresence>
          {done && (
            <motion.span
              initial={{ scale: 0.7, opacity: 0.7 }}
              animate={{ scale: 1.45, opacity: 0 }}
              transition={{ duration: 0.9, delay: 0.7, ease: 'easeOut' }}
              className="absolute inset-0 rounded-full border-4"
              style={{ borderColor: color }}
            />
          )}
        </AnimatePresence>
        <span className="absolute inset-0 flex items-center justify-center font-serif text-[28px]">
          {done ? <Check className="h-9 w-9" strokeWidth={2.4} /> : <span>{value}<span className="text-lg text-slate-500">/{target}</span></span>}
        </span>
      </span>
      <span>
        <span className="block font-semibold">{label}</span>
        <span className="text-sm text-slate-500 group-hover:text-cobalt">{done ? 'Done for today' : action}</span>
      </span>
    </Link>
  );
}
