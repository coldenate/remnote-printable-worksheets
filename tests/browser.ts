import '../src/worksheet';
import { checkPopupKeys } from './popup';
import { PDFDocument, PageSizes } from 'pdf-lib';
import { browserShaper } from '../src/browser';
import { printer, worksheet } from '../src/pdf';
import lato from '../assets/Lato-Regular.ttf';

async function run() {
  checkPopupKeys();
  const shaper = await browserShaper(lato);
  if (!shaper) throw new Error('Cannot load the browser fonts or canvas.');
  if (shaper.supports('\u0378')) throw new Error('The missing-glyph probe did not intercept an uncovered character.');
  const painted: string[] = [];
  const pdf = printer(lato, {
    ...shaper,
    render(text, direction) {
      painted.push(text);
      return shaper.render(text, direction);
    },
  });
  const front = 'FRONTMARK834\n東京から京都へ。汉字、かな、한글 · q\u0307 · Ελληνικά';
  const back = 'BACKMARK275\nمَرْحَبًا بالعالم — 2026 القاهرة';
  const river = 'Что такое река? · Ποτάμι · Café\n' + 'النهر يصب في البحر 2026. '.repeat(12);
  const answer = 'KEYONLY735\n' + '水は海に流れます。'.repeat(22);
  const cards = [
    { question: front, answer: back, reverse: false, twoWay: true },
    { question: back, answer: front, reverse: true, twoWay: true },
    { question: river, answer, reverse: true },
  ];
  for (const value of [front, back, river, answer]) {
    const problem = pdf.unsupported(value);
    if (problem) throw new Error(`No local coverage for ${problem}. Check system fonts.`);
  }
  for (const paper of ['Letter', 'A4'] as const) {
    for (const variant of ['study', 'Forward', 'Reverse'] as const) {
      const sheet = variant === 'study' ? worksheet(cards, 'Study sheet') : worksheet(cards, 'Practice test', variant);
      painted.length = 0;
      const result = await pdf.generate(sheet, paper, new AbortController().signal);
      const parsed = await PDFDocument.load(result.data);
      if (parsed.getTitle() !== sheet.mode || parsed.getPages().some(page =>
        page.getWidth() !== PageSizes[paper][0] || page.getHeight() !== PageSizes[paper][1])) throw new Error('Unexpected PDF metadata or page dimensions');
      const ink = painted.join('');
      if (ink.includes('東京') !== (variant !== 'Reverse') || ink.includes('القاهرة') !== (variant !== 'Forward') ||
        ink.includes('水') !== (variant === 'study') || !ink.includes('النهر')) throw new Error('Incorrect printed side');
      const anchor = document.createElement('a');
      anchor.download = `${paper}-${variant}.pdf`;
      anchor.href = URL.createObjectURL(new Blob([result.data as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }));
      anchor.textContent = anchor.download;
      document.body.append(anchor, document.createElement('br'));
    }
  }
}

run().then(() => { document.title = 'Passed'; }).catch(error => {
  document.title = 'Failed';
  document.body.append(String(error));
});
