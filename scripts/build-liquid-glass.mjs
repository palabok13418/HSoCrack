import { build } from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

await build({
  entryPoints: [path.join(root, 'assets', 'web', 'liquid-glass-ybouane', 'src', 'index.ts')],
  outfile: path.join(root, 'assets', 'web', 'liquid-glass-webgl.js'),
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2020'],
  minify: true,
  legalComments: 'inline',
  sourcemap: false,
});
