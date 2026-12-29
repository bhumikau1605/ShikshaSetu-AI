import type { LanguageCode } from '@/lib/languages';

/** Where each script's block starts. Indian scripts share one layout in Unicode. */
const BLOCKS: Partial<Record<LanguageCode, number>> = { ta: 0x0b80, te: 0x0c00, kn: 0x0c80 };
const DEVANAGARI = 0x0900;
/** Letters Hindi voices do not know, with the closest one they do. */
const CLOSEST: Record<string, string> = { '\u090e': 'ए', '\u0912': 'ओ', '\u0946': '\u0947', '\u094a': '\u094b', '\u0929': 'न', '\u0931': 'र', '\u0934': 'ळ' };

/** Writes Kannada, Tamil or Telugu in Devanagari, so a Hindi voice can sound it out. */
export function toDevanagari(text: string, from: LanguageCode): string {
  const start = BLOCKS[from];
  if (start === undefined) return text;
  return [...text.replace(/[\u200c\u200d]/g, '')]
    .map((char) => {
      const offset = char.charCodeAt(0) - start;
      if (offset < 0 || offset > 0x7f) return char;
      const letter = String.fromCharCode(DEVANAGARI + offset);
      return CLOSEST[letter] ?? letter;
    })
    .join('');
}
