import type { AnswerBasis } from '@/types';

const LABELS: Record<AnswerBasis, string> = {
  sample: 'Prepared sample, not live AI',
  rules: 'Made from your text by simple rules, not AI',
  none: 'No AI connected yet',
};

/** Says how a simulated result was made. Shown wherever one appears. */
export const BasisTag = ({ basis }: { basis: AnswerBasis }) => (
  <span className="inline-block rounded-md bg-apricot-soft px-2 py-0.5 text-xs font-medium text-apricot-deep">{LABELS[basis]}</span>
);
