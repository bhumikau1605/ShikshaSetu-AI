import { useEffect } from 'react';
import { useActivityStore } from '@/stores/activityStore';

const MINUTE = 60_000;
/** Time stops counting when nothing has happened for this long. */
const IDLE_AFTER = 3 * MINUTE;

/** Counts active minutes inside a notebook. Time in the background or away from the keyboard is left out. */
export function useStudyTimer(notebookId: string | undefined) {
  const record = useActivityStore((state) => state.record);
  useEffect(() => {
    if (!notebookId) return;
    let lastAction = Date.now();
    const touch = () => (lastAction = Date.now());
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;
    events.forEach((name) => window.addEventListener(name, touch, { passive: true }));
    const timer = setInterval(() => {
      if (!document.hidden && Date.now() - lastAction < IDLE_AFTER) record({ type: 'study_minute', notebookId });
    }, MINUTE);
    return () => {
      clearInterval(timer);
      events.forEach((name) => window.removeEventListener(name, touch));
    };
  }, [notebookId, record]);
}
