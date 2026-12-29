import { motion } from 'framer-motion';

/** A small bridge (setu) that draws itself once when the app opens. */
export function Logo() {
  const draw = (delay: number) => ({
    initial: { pathLength: 0 },
    animate: { pathLength: 1 },
    transition: { duration: 0.6, delay, ease: 'easeOut' as const },
  });

  return (
    <svg viewBox="0 0 28 20" className="h-5 w-7 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <motion.path d="M3 18V3" {...draw(0)} />
      <motion.path d="M25 18V3" {...draw(0.1)} />
      <motion.path d="M3 5q11 10 22 0" {...draw(0.25)} />
      <motion.path d="M2 14h24" {...draw(0.45)} />
    </svg>
  );
}
