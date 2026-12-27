import { build } from 'esbuild';
import { zipSync } from 'fflate';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

await rm('dist', { force: true, recursive: true });
await rm('PluginZip.zip', { force: true });
const { outputFiles } = await build({
  entryPoints: ['src/index.ts', 'src/worksheet.tsx', 'src/App.css'], outdir: 'dist',
  bundle: true, format: 'iife', platform: 'browser', target: 'es2022', minify: true,
  write: false, legalComments: 'eof', loader: { '.ttf': 'binary' },
  define: { 'process.env.NODE_ENV': '"production"' },
});
const files = Object.fromEntries(outputFiles.map(file => [basename(file.path), file.contents]));
for (const path of ['LICENSE.txt', 'public/index.html', 'public/manifest.json', 'public/logo.svg', 'public/logo.png', 'public/screenshot.png', 'assets/OFL.txt']) {
  files[basename(path)] = await readFile(path);
}
const readme = await readFile('README.md', 'utf8');
files['README.md'] = Buffer.from(readme.replaceAll('](public/', ']('));
const licenses = ['pdf-lib/LICENSE.md', '@pdf-lib/upng/LICENSE', '@pdf-lib/standard-fonts/LICENSE.md',
  'pako/LICENSE', 'tslib/CopyrightNotice.txt', 'tslib/LICENSE.txt', 'react/LICENSE', 'react-dom/LICENSE',
  'scheduler/LICENSE', 'object-assign/license', 'loose-envify/LICENSE', 'js-tokens/LICENSE',
  'nanoid/LICENSE', 'mitt/LICENSE', 'underscore/LICENSE', 'zod/LICENSE'];
const notices = [await readFile('assets/NOTICES.txt', 'utf8'), await readFile('assets/Apache-2.0.txt', 'utf8')];
for (const path of licenses) notices.push(path, await readFile(`node_modules/${path}`, 'utf8'));
files['THIRD-PARTY.txt'] = Buffer.from(notices.join('\n\n'));
await mkdir('dist');
for (const [name, bytes] of Object.entries(files)) await writeFile(`dist/${name}`, bytes);
await writeFile('PluginZip.zip', zipSync(files));
console.log('Built PluginZip.zip:', Object.keys(files).join(', '));
