import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const isVercel = String(process.env.VERCEL || '').trim() === '1';

if (isVercel) {
  console.log('[postinstall] Skipping Discord-bot-only install patches on Vercel.');
  console.log('[postinstall] The committed browser bundles are already ready for static delivery.');
} else {
  for (const script of ['patch-text2wav.js', 'build-liquid-glass.mjs']) {
    execFileSync(process.execPath, [path.join(root, 'scripts', script)], {
      cwd: root,
      stdio: 'inherit',
      env: process.env,
    });
  }
}
