import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const directory = process.argv[2];
if (!directory) throw new Error('Supply a directory containing the six synthetic browser-test PDFs. Requires Poppler.');
for (const paper of ['Letter', 'A4']) {
  for (const variant of ['study', 'Forward', 'Reverse']) {
    const base = join(directory, `${paper}-${variant}`);
    const file = `${base}.pdf`;
    const text = execFileSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8' });
    const metadata = execFileSync('pdfinfo', [file], { encoding: 'utf8' });
    assert.match(text, /Café/);
    assert.match(text, /Что такое река/);
    assert.match(text, /Ποτάμι/);
    assert.equal(text.includes('FRONTMARK834'), variant !== 'Reverse');
    assert.equal(text.includes('BACKMARK275'), variant !== 'Forward');
    assert.equal(text.includes('KEYONLY735'), variant === 'study');
    assert.doesNotMatch(metadata, /FRONTMARK834|BACKMARK275|KEYONLY735/);
    execFileSync('pdftoppm', ['-r', '144', '-png', file, base]);
    console.log(`Checked ${file}; visually inspect ${base}-*.png`);
  }
}
