import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(root, 'assets', 'web', 'liquid-glass-webgl.js');

let esbuild;
try {
  esbuild = await import('esbuild');
} catch (error) {
  if (error?.code !== 'ERR_MODULE_NOT_FOUND' || !existsSync(outfile)) throw error;
  console.log('[liquid-glass] Keeping the committed browser bundle; build tooling is not installed in this production environment.');
}

if (esbuild) {
  await esbuild.build({
    entryPoints: [path.join(root, 'assets', 'web', 'liquid-glass-ybouane', 'src', 'index.ts')],
    outfile,
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2020'],
    minify: true,
    legalComments: 'inline',
    sourcemap: false,
  });
}
