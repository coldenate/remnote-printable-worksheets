import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PDFDocument, PageSizes } from 'pdf-lib';
import { exceedsTextLimit, printer, worksheet } from '../src/pdf';
import { oversized, sample } from './fixtures';

const pdf = printer(readFileSync('assets/Lato-Regular.ttf'));
const signal = new AbortController().signal;
for (const paper of ['Letter', 'A4'] as const) {
  for (const mode of ['Study sheet', 'Practice test'] as const) {
    test(`${paper} ${mode}: valid PDF, pagination and page dimensions`, async () => {
      const { data, pages } = await pdf.generate(worksheet([...sample, oversized], mode), paper, signal);
      assert.equal(Buffer.from(data.subarray(0, 5)).toString(), '%PDF-');
      const doc = await PDFDocument.load(data);
      assert.equal(doc.getTitle(), mode);
      assert.equal(doc.getPageCount(), pages);
      assert.ok(pages >= (mode === 'Study sheet' ? 5 : 3));
      for (const page of doc.getPages()) assert.deepEqual([page.getWidth(), page.getHeight()], PageSizes[paper]);
    });
  }
}

test('mixed selectable scripts and explicit rejection without a shaping engine', async () => {
  const prompt = 'Café — Αθήνα · Москва';
  assert.equal(pdf.unsupported(prompt), undefined);
  const card = { ...sample[0], question: prompt };
  const result = await pdf.generate(worksheet([card], 'Practice test'), 'A4', signal);
  assert.equal(result.pages, 1);
  assert.equal(pdf.unsupported('q\u0307'), 'U+0307');
  assert.equal(pdf.unsupported('漢'), 'U+6F22');
  assert.equal(pdf.unsupported('\u0301alone'), 'U+0301');
  assert.equal(pdf.unsupported('left\u202eright'), 'U+202E');
  assert.equal(pdf.unsupported('\u{20000}'), 'U+20000');
});

test('practice never reads answer data, even for metadata or glyph selection', async () => {
  const card = { ...sample[0], get answer(): string { throw new Error('answer read'); } };
  const result = await pdf.generate(worksheet([card], 'Practice test'), 'Letter', signal);
  assert.equal(result.pages, 1);
});

test('last fitting answer row stays; the following row gets a continuation page', async () => {
  const card = { ...sample[0], answer: Array(34).fill('é — “flow”').join('\n') };
  assert.equal((await pdf.generate(worksheet([card], 'Study sheet'), 'Letter', signal)).pages, 1);
  card.answer += '\nNext';
  assert.equal((await pdf.generate(worksheet([card], 'Study sheet'), 'Letter', signal)).pages, 2);
});

test('empty, excessive, cancelled and unprintable exports do not emit a partial file', async () => {
  await assert.rejects(pdf.generate(worksheet([], 'Study sheet'), 'Letter', signal), /No questions/);
  await assert.rejects(pdf.generate(worksheet([{ ...sample[0], answer: 'x'.repeat(250001) }], 'Study sheet'), 'A4', signal), /too large/);
  await assert.rejects(pdf.generate(worksheet(sample, 'Study sheet'), 'A4', AbortSignal.abort()), { name: 'AbortError' });
  await assert.rejects(pdf.generate(worksheet([{ ...sample[0], question: '\u0378' }], 'Practice test'), 'A4', signal), /U\+0378/);
});

test('preview and PDF text limits apply only to the selected layout', async () => {
  const card = { question: 'X', answer: 'y'.repeat(249_999), reverse: false };
  assert.equal(exceedsTextLimit(worksheet([card], 'Study sheet').rows), false);
  card.answer += 'z';
  const study = worksheet([card], 'Study sheet');
  assert.equal(exceedsTextLimit(study.rows), true);
  await assert.rejects(pdf.generate(study, 'Letter', signal), /too large/);
  const practice = worksheet([card], 'Practice test');
  assert.equal(exceedsTextLimit(practice.rows), false);
  assert.equal((await pdf.generate(practice, 'Letter', signal)).pages, 1);
});

test('the renderer can yield on engines without Promise.withResolvers', async t => {
  let elapsed = 0;
  t.mock.method(performance, 'now', () => (elapsed += 40));
  t.mock.method(Promise, 'withResolvers', () => { throw new Error('ES2024 API unavailable'); });
  const result = await pdf.generate(worksheet([sample[0]], 'Practice test'), 'Letter', signal);
  assert.equal(result.pages, 1);
  assert.ok(elapsed >= 80);
});

test('cancelled or over-budget image encoding cannot reach PDF embedding', async () => {
  for (const abort of [true, false]) {
    const controller = new AbortController();
    const shaped = printer(readFileSync('assets/Lato-Regular.ttf'), {
      supports: () => true,
      measure: () => 12,
      render: async () => {
        if (abort) controller.abort();
        return { bytes: { byteLength: 40_000_001 } as ArrayBuffer, width: 12, height: 12 };
      },
    });
    const sheet = worksheet([{ ...sample[0], question: '漢' }], 'Practice test');
    const pending = shaped.generate(sheet, 'Letter', controller.signal);
    if (abort) await assert.rejects(pending, { name: 'AbortError' });
    else await assert.rejects(pending, /too large/);
  }
});
