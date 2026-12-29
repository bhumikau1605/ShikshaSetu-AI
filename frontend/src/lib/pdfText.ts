import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { PageRect } from '@/types';

export interface PageParagraph {
  page: number;
  text: string;
  rect: PageRect;
}

interface Line {
  text: string;
  x: number;
  right: number;
  top: number;
  bottom: number;
  size: number;
}

const cache = new WeakMap<PDFDocumentProxy, Map<number, Promise<PageParagraph[]>>>();

async function readPage(pdf: PDFDocumentProxy, page: number): Promise<PageParagraph[]> {
  const proxy = await pdf.getPage(page);
  const { width, height } = proxy.getViewport({ scale: 1 });
  const { items } = await proxy.getTextContent();
  const lines: Line[] = [];
  for (const item of items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const size = Math.abs(item.transform[3]) || item.height || 10;
    const x = item.transform[4];
    const baseline = height - item.transform[5];
    const last = lines[lines.length - 1];
    if (last && Math.abs(last.bottom - size * 0.25 - baseline) < size * 0.5 && x >= last.x) {
      last.text += (x - last.right > size * 0.15 ? ' ' : '') + item.str;
      last.right = Math.max(last.right, x + item.width);
    } else {
      lines.push({ text: item.str, x, right: x + item.width, top: baseline - size * 0.85, bottom: baseline + size * 0.25, size });
    }
  }
  const groups: Line[][] = [];
  for (const line of lines) {
    const group = groups[groups.length - 1];
    const last = group?.[group.length - 1];
    const gap = last ? line.top - last.bottom : 0;
    // A new paragraph starts after a wider gap, a change of size, or a jump back up the page.
    if (last && gap > -line.size && gap < line.size * 0.95 && Math.abs(line.size - last.size) < 1) group.push(line);
    else groups.push([line]);
  }
  return groups.map((group) => {
    const x = Math.min(...group.map((line) => line.x));
    const right = Math.max(...group.map((line) => line.right));
    const top = group[0].top;
    return {
      page,
      text: group.map((line) => line.text.trim()).join(' ').replace(/(\p{L})- (\p{Ll})/gu, '$1$2').replace(/\s+/g, ' ').trim(),
      rect: { x: x / width, y: top / height, w: (right - x) / width, h: (group[group.length - 1].bottom - top) / height },
    };
  });
}

/** The paragraphs on a page, with where each one sits. Scanned pages have none. */
export function pageParagraphs(pdf: PDFDocumentProxy, page: number): Promise<PageParagraph[]> {
  const pages = cache.get(pdf) ?? new Map<number, Promise<PageParagraph[]>>();
  cache.set(pdf, pages);
  if (!pages.has(page)) pages.set(page, readPage(pdf, page));
  return pages.get(page)!;
}

export async function searchPdf(pdf: PDFDocumentProxy, query: string): Promise<{ page: number; rect: PageRect; preview: string }[]> {
  const wanted = query.trim().toLowerCase();
  if (wanted.length < 2) return [];
  const results = [];
  for (let page = 1; page <= pdf.numPages; page += 1) {
    for (const paragraph of await pageParagraphs(pdf, page)) {
      const at = paragraph.text.toLowerCase().indexOf(wanted);
      if (at < 0) continue;
      const start = Math.max(0, at - 30);
      results.push({ page, rect: paragraph.rect, preview: `${start ? '…' : ''}${paragraph.text.slice(start, at + wanted.length + 50)}…` });
    }
  }
  return results;
}
