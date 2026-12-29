import type { Notebook } from '@/types';

export type Motif = 'network' | 'cells' | 'bars' | 'orbits' | 'waves' | 'lattice';

export interface CoverTheme {
  motif: Motif;
  /** Background, main line and highlight colours. */
  colors: { base: string; line: string; accent: string };
  dark: boolean;
}

const MOTIF_WORDS: [Motif, RegExp][] = [
  ['network', /network|internet|distributed|operating|cloud|security/i],
  ['cells', /bio|cell|anatomy|medic|botany|zoology|genetic/i],
  ['bars', /algorithm|data|computer|program|statistic|econom|account|software/i],
  ['orbits', /history|politic|geograph|law|civic|philosoph|astro|literature/i],
  ['waves', /physic|signal|math|calculus|electr|mechanic|algebra/i],
  ['lattice', /chem|material|crystal|structure/i],
];
const MOTIFS = MOTIF_WORDS.map(([motif]) => motif);

const PALETTES: Omit<CoverTheme, 'motif'>[] = [
  { colors: { base: '#1b2860', line: '#a9bbff', accent: '#dce9a4' }, dark: true },
  { colors: { base: '#f0a878', line: '#17191f', accent: '#fff6ee' }, dark: false },
  { colors: { base: '#17191f', line: '#8ea8ff', accent: '#f0a878' }, dark: true },
  { colors: { base: '#cfe07e', line: '#17191f', accent: '#315ef5' }, dark: false },
  { colors: { base: '#1f4d45', line: '#dce9a4', accent: '#f4d6be' }, dark: true },
  { colors: { base: '#c9d5ff', line: '#1e3fb8', accent: '#e8582f' }, dark: false },
];

const PALETTE_BY_COLOR: Record<string, number> = { cobalt: 0, apricot: 1, ink: 2, lime: 3, forest: 4, sky: 5 };

const hash = (text: string) => [...text].reduce((total, char) => (total * 31 + char.charCodeAt(0)) >>> 0, 7);

/** The same notebook always gets the same cover: artwork from its subject, colours from its id. */
export function coverTheme(notebook: Pick<Notebook, 'id' | 'title' | 'color'>): CoverTheme {
  const seed = hash(notebook.id);
  const motif = MOTIF_WORDS.find(([, words]) => words.test(notebook.title))?.[0] ?? MOTIFS[seed % MOTIFS.length];
  const palette = PALETTES[PALETTE_BY_COLOR[notebook.color ?? ''] ?? seed % PALETTES.length];
  return { motif, ...palette };
}
