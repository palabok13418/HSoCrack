import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(root, 'assets', 'web', 'liquid-glass-webgl.js');
const require = createRequire(import.meta.url);

let esbuild;
try {
  esbuild = require('esbuild');
} catch (error) {
  if (error?.code !== 'MODULE_NOT_FOUND' || !existsSync(outfile)) throw error;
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
    nodePaths: process.env.NODE_PATH ? process.env.NODE_PATH.split(path.delimiter) : [],
    minify: true,
    legalComments: 'inline',
    sourcemap: false,
  });
}
