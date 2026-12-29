import type { PointerEvent, ReactNode } from 'react';
import { motion, useMotionValue, useSpring } from 'framer-motion';
import { cn } from '@/lib/utils';

const MAX_TILT = 7;

/** Leans toward the pointer, like picking up a real book. */
export function Tilt({ children, className }: { children: ReactNode; className?: string }) {
  const rotateX = useSpring(useMotionValue(0), { stiffness: 260, damping: 20 });
  const rotateY = useSpring(useMotionValue(0), { stiffness: 260, damping: 20 });

  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    rotateY.set(((event.clientX - box.left) / box.width - 0.5) * 2 * MAX_TILT);
    rotateX.set(-((event.clientY - box.top) / box.height - 0.5) * 2 * MAX_TILT);
  };
  const reset = () => {
    rotateX.set(0);
    rotateY.set(0);
  };

  return (
    <motion.div
      onPointerMove={onMove}
      onPointerLeave={reset}
      whileHover={{ y: -8 }}
      whileTap={{ scale: 0.98 }}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      className={cn('h-full', className)}
    >
      {children}
    </motion.div>
  );
}
