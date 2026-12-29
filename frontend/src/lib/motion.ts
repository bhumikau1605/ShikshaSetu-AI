import type { Transition } from 'framer-motion';

/** Shared motion settings, so movement feels the same on every screen. */
export const spring: Transition = { type: 'spring', stiffness: 420, damping: 36, mass: 0.8 };
export const settle: Transition = { duration: 0.32, ease: [0.2, 0.8, 0.2, 1] };
