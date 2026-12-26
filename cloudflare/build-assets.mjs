import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';


const projectDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(projectDirectory, '..');
const sourceDirectory = path.join(repositoryRoot, 'assets');
const publicDirectory = path.join(projectDirectory, 'public');
const targetDirectory = path.join(publicDirectory, 'assets');
const iconSourceDirectory = path.join(projectDirectory, 'node_modules', '@icons-d2', 'svg', 'svg');
const iconTargetDirectory = path.join(publicDirectory, 'icons');

const postQuantumModule = path.join(
  projectDirectory,
  'node_modules',
  '@noble',
  'post-quantum',
  'ml-kem.js',
);
try {
  await fs.access(postQuantumModule);
} catch {
  throw new Error(
    'Missing @noble/post-quantum/ml-kem.js. Install the Cloudflare project dependencies before building.',
  );
}


await build({
  absWorkingDir: repositoryRoot,
  entryPoints: [path.join(repositoryRoot, 'src', 'web', 'backgrounds', 'manager.jsx')],
  outfile: path.join(sourceDirectory, 'web', 'backgrounds.bundle.js'),
  bundle: true,
  minify: true,
  format: 'esm',
  platform: 'browser',
  target: ['es2022'],
  jsx: 'automatic',
  legalComments: 'eof',
  treeShaking: true,
  nodePaths: [path.join(projectDirectory, 'node_modules')],
  logLevel: 'info',
});

await fs.rm(targetDirectory, { recursive: true, force: true });
await fs.rm(iconTargetDirectory, { recursive: true, force: true });
await fs.mkdir(publicDirectory, { recursive: true });
await fs.mkdir(iconTargetDirectory, { recursive: true });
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

const icons = [
  'settings-linear.svg',
  'user-circle-linear.svg',
  'link-linear.svg',
  'close-circle-linear.svg',
  'letter-linear.svg',
  'check-circle-linear.svg',
  'lock-password-linear.svg',
  'key-linear.svg',
  'shield-check-linear.svg',
  'logout-2-linear.svg',
];
for (const icon of icons) {
  await fs.copyFile(path.join(iconSourceDirectory, icon), path.join(iconTargetDirectory, icon));
}

console.info('[cloudflare] Built supplied backgrounds and staged website assets and icons.');
