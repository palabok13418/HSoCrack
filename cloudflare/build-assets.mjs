import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(projectDirectory, '..');
const sourceDirectory = path.join(repositoryRoot, 'assets');
const publicDirectory = path.join(projectDirectory, 'public');
const targetDirectory = path.join(publicDirectory, 'assets');

await fs.rm(targetDirectory, { recursive: true, force: true });
await fs.mkdir(publicDirectory, { recursive: true });
await fs.cp(sourceDirectory, targetDirectory, {
  recursive: true,
  force: true,
  errorOnExist: false,
  filter: (source) => {
    const relative = path.relative(sourceDirectory, source).split(path.sep).join('/');
    return !relative.split('/').some((part) =>
      part === 'node_modules' || part === '.git' || part === '.DS_Store'
    );
  },
});

console.info('[cloudflare] Copied public website assets into cloudflare/public/assets.');
