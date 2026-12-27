import fontkit from '@pdf-lib/fontkit';
import { PageSizes, PDFDocument, rgb, type PDFPage } from 'pdf-lib';
import type { Card } from './deck';
import { line, size, wrapShaped, type Line, type Shaper } from './unicode';

export type Mode = 'Study sheet' | 'Practice test';
export type Paper = 'Letter' | 'A4';
export type Direction = 'Forward' | 'Reverse';
type Worksheet = {
  mode: Mode;
  rows: { prompt: string; solution: string | null; reverse: boolean }[];
};

export function worksheet(cards: readonly Card[], mode: Mode, direction: Direction = 'Forward'): Worksheet {
  const rows: Worksheet['rows'] = [];
  for (const card of cards) {
    if (mode === 'Study sheet') {
      rows.push({ prompt: card.question, solution: card.answer, reverse: card.reverse });
    } else if (!card.twoWay) {
      rows.push({ prompt: card.question, solution: null, reverse: card.reverse });
    } else if (!card.reverse) {
      // The scan always keeps the forward entry, even when the cap splits a pair.
      const reverse = direction === 'Reverse';
      rows.push({ prompt: reverse ? card.answer : card.question, solution: null, reverse });
    }
  }
  return { mode, rows };
}

export function exceedsTextLimit(rows: Worksheet['rows']) {
  return rows.reduce((n, item) => n + item.prompt.length + (item.solution?.length ?? 0), 0) > 250_000;
}

const margin = 42, inset = 14, frame = 42, gap = 12, writingRows = 5;
const ink = rgb(.10, .15, .21), muted = rgb(.27, .33, .4), rule = rgb(.65, .69, .73);
const tooLarge = 'This worksheet is too large. Select a smaller branch and try again.';

export function printer(bytes: Uint8Array, shaper?: Shaper) {
  const face = fontkit.create(bytes);
  const widths = new Map<string, number>();
  const shaped = new Set<string>();
  function unsupported(text: string) {
    let base = false;
    for (const c of text) {
      const mark = /\p{M}/u.test(c);
      const orphan = mark && !base;
      if (!mark) base = c !== ' ' && c !== '\n';
      if (c === '\n' || (!orphan && (widths.has(c) || shaped.has(c)))) continue;
      const point = c.codePointAt(0)!;
      if (!orphan && point <= 0xffff && !/[\p{C}\p{Default_Ignorable_Code_Point}\ufffd]/u.test(c)) {
        if (!mark && face.hasGlyphForCodePoint(point)) {
          widths.set(c, face.glyphForCodePoint(point).advanceWidth * size / face.unitsPerEm);
          continue;
        }
        if (/[\p{M}\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Devanagari}\p{Script=Thai}\p{P}\p{N}\u30fc]/u.test(c)
          && shaper?.supports(c)) {
          shaped.add(c);
          continue;
        }
      }
      return 'U+' + point.toString(16).padStart(4, '0').toUpperCase();
    }
  }

  function wrap(text: string, max: number) {
    const problem = unsupported(text);
    if (problem) throw new Error(`Cannot print ${problem} with this font.`);
    const lines: Line[] = [];
    for (const paragraph of text.split('\n')) {
      let needsShaping = false;
      if (shaped.size) {
        for (const c of paragraph) {
          if (shaped.has(c)) { needsShaping = true; break; }
        }
      }
      if (shaper && needsShaping) {
        for (const row of wrapShaped(paragraph, max, shaper.measure)) lines.push(row);
        continue;
      }
      let row = '', width = 0;
      for (const word of paragraph.split(' ')) {
        if (row) {
          let added = widths.get(' ')!;
          for (const c of word) added += widths.get(c)!;
          if (width + added > max) {
            lines.push({ text: row }); row = ''; width = 0;
          } else {
            row += ' ' + word; width += added; continue;
          }
        }
        for (const c of word) {
          const advance = widths.get(c)!;
          if (width + advance > max) { lines.push({ text: row }); row = ''; width = 0; }
          row += c;
          width += advance;
        }
      }
      lines.push({ text: row });
    }
    return lines;
  }

  async function generate({ mode, rows: content }: Worksheet, paper: Paper, signal: AbortSignal) {
    signal.throwIfAborted();
    if (!content.length) throw new Error('No questions to print.');
    if (exceedsTextLimit(content)) throw new Error(tooLarge);
    const doc = await PDFDocument.create();
    doc.setTitle(mode);
    doc.registerFontkit(fontkit);
    const font = await doc.embedFont(bytes, { subset: true, features: { liga: false, calt: false } });
    const [width, height] = PageSizes[paper];
    const boxWidth = width - 2 * margin;
    const textWidth = boxWidth - 2 * inset;
    const left = margin + inset;
    const top = height - 71, bottom = 48;
    const capacity = Math.floor((top - bottom - frame) / line);
    let page: PDFPage | undefined;
    let imageBytes = 0;
    let y = top;
    let lastYield = performance.now();
    for (const [index, item] of content.entries()) {
      const questions = wrap(item.prompt, textWidth);
      const answers = item.solution === null ? [] : wrap(item.solution, textWidth);
      let q = 0, a = 0;
      const practice = item.solution === null;
      const rows = questions.length + (practice ? writingRows : 2 + answers.length);
      if (y - frame - rows * line < bottom) page = undefined;
      do {
        if (performance.now() - lastYield > 30) {
          await new Promise<void>(resolve => setTimeout(resolve, 0));
          lastYield = performance.now();
        }
        signal.throwIfAborted();
        if (!page) {
          if (doc.getPageCount() >= 250) throw new Error(tooLarge);
          page = doc.addPage([width, height]);
          y = top;
          page.drawText(mode, { x: margin, y: height - 50, font, size: 19, color: ink });
          page.drawText('Name: __________________________', { x: width - margin - 185, y: height - 49, font, size: 10, color: muted });
        }
        const continuing = q > 0;
        const answerOnly = q === questions.length;
        const qLeft = questions.length - q;
        let qCount = Math.min(qLeft, capacity);
        // Keep writing space with at least one line of the final question fragment.
        if (practice && qCount === qLeft && qCount + writingRows > capacity) qCount--;
        const write = practice && qCount === qLeft;
        const separator = answerOnly ? 0 : 2;
        const aCount = Math.min(answers.length - a, Math.max(0, capacity - qCount - separator));
        const used = qCount + (write ? writingRows : 0) + (aCount ? separator + aCount : 0);
        const boxHeight = frame + used * line;
        page.drawRectangle({ x: margin, y: y - boxHeight, width: boxWidth, height: boxHeight, borderColor: rule, borderWidth: .9 });
        const label = `${index + 1}   /   ${answerOnly ? 'ANSWER' : 'QUESTION'}${continuing ? '   (continued)' : ''}`;
        page.drawText(label, { x: left, y: y - 19, font, size: 9, color: muted });
        let baseline = y - 40;
        const draw = async ({ text, direction }: Line) => {
          if (text && direction && shaper) {
            signal.throwIfAborted();
            const raster = await shaper.render(text, direction);
            signal.throwIfAborted();
            imageBytes += raster.bytes.byteLength;
            if (imageBytes > 40_000_000) throw new Error(tooLarge);
            if (raster.width > textWidth || raster.height > line) throw new Error('Shaped text does not fit safely.');
            const image = await doc.embedJpg(raster.bytes);
            page!.drawImage(image, {
              x: direction === 'rtl' ? left + textWidth - raster.width : left,
              y: baseline + 12 - raster.height, width: raster.width, height: raster.height,
            });
          } else if (text) {
            if (font.widthOfTextAtSize(text, size) > textWidth + .01) throw new Error('Text could not fit safely. Try a different paper size.');
            page!.drawText(text, { x: left, y: baseline, font, size, color: ink });
          }
          baseline -= line;
        };
        for (let i = 0; i < qCount; i++) await draw(questions[q++]);
        if (aCount && !answerOnly) {
          page.drawLine({ start: { x: margin, y: baseline + 5 }, end: { x: width - margin, y: baseline + 5 }, thickness: .7, color: rule });
          page.drawText('ANSWER', { x: left, y: baseline - 13, font, size: 9, color: muted });
          baseline -= separator * line;
        }
        for (let i = 0; i < aCount; i++) await draw(answers[a++]);
        if (write) {
          for (let i = 0; i < 3; i++) {
            const ruleY = baseline - 10 - i * 26;
            page.drawLine({ start: { x: left, y: ruleY }, end: { x: width - left, y: ruleY }, thickness: .55, color: rule });
          }
        }
        y -= boxHeight + gap;
        if (q < questions.length || a < answers.length) page = undefined;
      } while (q < questions.length || a < answers.length);
    }
    const pages = doc.getPageCount();
    doc.getPages().forEach((sheet, i) => {
      sheet.drawText(`${mode}    /    ${paper}    /    ${i + 1} of ${pages}`, { x: margin, y: 28, font, size: 9, color: muted });
    });
    const data = await doc.save();
    signal.throwIfAborted();
    return { data, pages };
  }
  return { unsupported, generate };
}
