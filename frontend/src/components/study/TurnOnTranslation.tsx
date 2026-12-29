import { motion } from 'framer-motion';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { useTranslationStatus } from '@/hooks/useTranslationStatus';

interface TurnOnTranslationProps {
  name: string;
  state: ReturnType<typeof useTranslationStatus>;
  onReady?: () => void;
}

export function TurnOnTranslation({ name, state, onReady }: TurnOnTranslationProps) {
  const { progress, error, turnOn } = state;
  if (progress !== null) {
    return (
      <div role="status">
        <p className="text-sm font-semibold">Adding {name}… {progress > 0 && `${Math.round(progress * 100)}%`}</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
          <motion.div className="h-full rounded-full bg-cobalt" animate={{ width: `${Math.max(4, progress * 100)}%` }} />
        </div>
      </div>
    );
  }
  return (
    <div>
      <Button onClick={async () => { if (await turnOn()) onReady?.(); }}><Download className="h-4 w-4" /> Turn on {name} translation</Button>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}
