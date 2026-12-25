import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputFile = path.join(projectRoot, 'assets', 'web', 'backgrounds.bundle.js');

await build({
  absWorkingDir: projectRoot,
  entryPoints: [path.join(projectRoot, 'src', 'web', 'backgrounds', 'manager.jsx')],
  outfile: outputFile,
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  jsx: 'automatic',
  legalComments: 'eof',
  treeShaking: true,
  logLevel: 'info',
});
