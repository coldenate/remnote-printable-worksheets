export const size = 12, line = 17;
const words = new Intl.Segmenter('und', { granularity: 'word' });
const graphemes = new Intl.Segmenter('und', { granularity: 'grapheme' });

export type Line = { text: string; direction?: 'ltr' | 'rtl' };
export type Shaper = {
  supports: (character: string) => boolean;
  measure: (text: string, direction: 'ltr' | 'rtl') => number;
  render: (text: string, direction: 'ltr' | 'rtl') => Promise<{ bytes: ArrayBuffer; width: number; height: number }>;
};

// Wrap in logical order. The browser shapes each final line with the paragraph's
// base direction; a line starting with a number must not flip a whole RTL paragraph.
export function wrapShaped(text: string, max: number, measure: Shaper['measure']): Line[] {
  const firstLetter = text.match(/\p{Letter}/u)?.[0] ?? '';
  const direction = /[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(firstLetter) ? 'rtl' : 'ltr';
  const lines: Line[] = [];
  let row = '';
  for (const { segment } of words.segment(text)) {
    if (segment === ' ' && !row) continue;
    if (segment.length <= 512 && measure(row + segment, direction) <= max) {
      row += segment;
      continue;
    }
    if (row) lines.push({ text: row.trimEnd(), direction });
    row = '';
    if (segment === ' ') continue;
    if (segment.length <= 512 && measure(segment, direction) <= max) {
      row = segment;
      continue;
    }
    for (const { segment: cluster } of graphemes.segment(segment)) {
      if (measure(row + cluster, direction) > max) {
        if (measure(cluster, direction) > max) throw new Error('A text cluster is too wide to print safely.');
        lines.push({ text: row, direction });
        row = '';
      }
      row += cluster;
    }
  }
  if (row || !lines.length) lines.push({ text: row.trimEnd(), direction });
  return lines;
}
