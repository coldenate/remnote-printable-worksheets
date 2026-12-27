import { build } from 'esbuild';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const directory = await mkdtemp(join(tmpdir(), 'worksheet-test-'));
await build({
  plugins: [{ name: 'popup-host', setup(builder) {
    builder.onResolve({ filter: /^@remnote\/plugin-sdk$/ }, () => ({ path: resolve('tests/popup.ts') }));
  } }],
  entryPoints: ['tests/browser.ts'], outfile: join(directory, 'browser.js'),
  bundle: true, platform: 'browser', target: 'es2022', loader: { '.ttf': 'binary' },
});
const file = join(directory, 'test.html');
await writeFile(file, `<!doctype html><meta charset="utf-8"><title>Rendering</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; font-src 'self'; connect-src 'none'">
<h1>Multilingual worksheet test</h1><script src="browser.js"></script>`);
console.log('Open in a desktop browser; wait for the title Passed, then save all six files:', pathToFileURL(file).href);
