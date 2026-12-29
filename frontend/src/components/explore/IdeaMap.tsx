import { motion } from 'framer-motion';
import type { Idea } from '@/lib/ideas';

interface IdeaMapProps {
  idea: Idea;
  ideas: Idea[];
  onOpen: (id: string) => void;
}

const shorten = (text: string) => (text.length > 20 ? `${text.slice(0, 19)}…` : text);

/** One idea with the ideas it appears beside. Choosing a neighbour moves the map to it. */
export function IdeaMap({ idea, ideas, onOpen }: IdeaMapProps) {
  const related = idea.related.flatMap((id) => ideas.find((item) => item.id === id) ?? []);
  const places = related.map((item, i) => {
    const angle = -Math.PI / 2 + ((i + 0.5) / related.length) * Math.PI * 2;
    const shared = item.passages.filter((passage) => idea.passages.includes(passage)).length;
    return { item, shared, x: 300 + Math.cos(angle) * 208, y: 170 + Math.sin(angle) * 120 };
  });

  return (
    <>
    <div className="px-3 pb-3 sm:hidden">
      <p className="font-serif text-4xl">{idea.label}</p>
      <p className="mb-2 mt-4 text-sm text-white/75">Appears beside</p>
      <div className="flex flex-wrap gap-2">
        {related.map((item) => <button key={item.id} type="button" onClick={() => onOpen(item.id)} className="h-11 rounded-full bg-navy-soft px-4 font-semibold transition-colors active:bg-white active:text-ink">{item.label}</button>)}
      </div>
    </div>
    <svg viewBox="0 0 600 340" role="group" aria-label={`Ideas connected to ${idea.label}`} className="hidden w-full sm:block">
      {places.map(({ item, shared, x, y }, i) => (
        <motion.line
          key={`${idea.id}-${item.id}`}
          x1="300" y1="170" x2={x} y2={y} stroke="#8ea8ff" strokeOpacity="0.6" strokeWidth={1 + Math.min(4, shared)}
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: i * 0.04, ease: 'easeOut' }}
        />
      ))}
      {places.map(({ item, x, y }, i) => {
        const label = shorten(item.label);
        const width = label.length * 8.6 + 28;
        return (
          <motion.g
            key={`${idea.id}-${item.id}`}
            role="button"
            tabIndex={0}
            aria-label={`Go to ${item.label}`}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3, delay: 0.12 + i * 0.04 }}
            onClick={() => onOpen(item.id)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return;
              event.preventDefault();
              onOpen(item.id);
            }}
            className="group cursor-pointer outline-none"
          >
            <rect x={x - width / 2} y={y - 19} width={width} height="38" rx="19" className="fill-navy-soft transition-colors group-hover:fill-white group-focus-visible:fill-white" />
            <text x={x} y={y + 5} textAnchor="middle" fontSize="15" fontWeight="600" className="fill-white transition-colors group-hover:fill-ink group-focus-visible:fill-ink">{label}</text>
          </motion.g>
        );
      })}
      <motion.g key={idea.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
        <rect x={300 - (shorten(idea.label).length * 11.5 + 44) / 2} y="142" width={shorten(idea.label).length * 11.5 + 44} height="56" rx="28" fill="#dce9a4" />
        <text x="300" y="178" textAnchor="middle" fontSize="23" className="fill-ink font-serif">{shorten(idea.label)}</text>
      </motion.g>
    </svg>
    </>
  );
}
