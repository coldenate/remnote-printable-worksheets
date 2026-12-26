import assert from 'node:assert/strict';
import test from 'node:test';
import { wrapShaped } from '../src/unicode';

const clusters = new Intl.Segmenter('und', { granularity: 'grapheme' });
const measure = (value: string) => Array.from(clusters.segment(value)).length;

test('overlong words never split a combining sequence; no content lost at CJK wraps', () => {
  for (const paragraph of ['q\u0307'.repeat(14), '東京から北京へ。漢字とかなを練習します。', '서울에서 출발합니다']) {
    const lines = wrapShaped(paragraph, 4, measure);
    assert.ok(lines.every(row => measure(row.text) <= 4 && !/^\p{M}/u.test(row.text)));
    assert.equal(lines.map(row => row.text).join('').replaceAll(' ', ''), paragraph.replaceAll(' ', ''));
  }
  assert.throws(() => wrapShaped('q\u0307', .5, measure), /cluster/);
});

test('RTL keeps its base direction across numeric and Latin lines without reversing strings', () => {
  const lines = wrapShaped('مَرْحَبًا 2026 Paris', 5, measure);
  assert.deepEqual(lines.map(row => row.text), ['مَرْحَبًا', '2026', 'Paris']);
  assert.ok(lines.every(row => row.direction === 'rtl'));
  assert.ok(wrapShaped('River 2026 نهر', 5, measure).every(row => row.direction === 'ltr'));
});
