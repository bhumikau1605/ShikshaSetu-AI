import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { spring } from '@/lib/motion';

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-16 text-center">
      <motion.span initial={{ scale: 0.6, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={spring} className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-cobalt-soft text-cobalt">
        <Icon className="h-7 w-7" strokeWidth={1.7} />
      </motion.span>
      <h2 className="text-2xl">{title}</h2>
      <p className="mt-2 text-ink-soft">{children}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
