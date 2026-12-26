import fs from 'node:fs';
import path from 'node:path';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { DEFAULT_FAVICON_MARKUP } from '../src/web/favicon.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');

function copyDirectory(sourceName, destinationName) {
  const source = path.join(root, 'assets', sourceName);
  const destination = path.join(publicDir, 'assets', destinationName);
  if (!fs.existsSync(source)) throw new Error('Required static asset directory is missing: assets/' + sourceName);
  fs.rmSync(destination, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true });
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function createFaviconPng() {
  const width = 32;
  const height = 32;
  const pixels = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + width * 4);
    pixels[row] = 0;
    for (let x = 0; x < width; x += 1) {
      const inLeftBar = x >= 7 && x <= 11;
      const inRightBar = x >= 20 && x <= 24;
      const inCrossbar = y >= 14 && y <= 18 && x >= 10 && x <= 21;
      const foreground = inLeftBar || inRightBar || inCrossbar;
      const offset = row + 1 + x * 4;
      const color = foreground ? [245, 245, 247, 255] : [16, 16, 20, 255];
      pixels.set(color, offset);
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    pngChunk('IHDR', header),
    pngChunk('IDAT', deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createFaviconIco() {
  const png = createFaviconPng();
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);
  const entry = Buffer.alloc(16);
  entry[0] = 32;
  entry[1] = 32;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(png.length, 8);
  entry.writeUInt32LE(22, 12);
  return Buffer.concat([header, entry, png]);
}

const icons = {
  'settings-linear.svg': '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a7.8 7.8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a7.8 7.8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a7.8 7.8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a7.8 7.8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.9Z"/>',
  'logout-2-linear.svg': '<path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h6a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3h-6"/>',
  'check-circle-linear.svg': '<circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16.5 9"/>',
  'close-circle-linear.svg': '<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6m0-6-6 6"/>',
  'key-linear.svg': '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9m-4 4 3 3m-6-1 3 3"/>',
  'letter-linear.svg': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
  'link-linear.svg': '<path d="M10 13a5 5 0 0 0 7.1 0l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.1 0l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1"/>',
  'lock-password-linear.svg': '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v3"/>',
  'shield-check-linear.svg': '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  'user-circle-linear.svg': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="9" r="3"/><path d="M6.5 19a6 6 0 0 1 11 0"/>',
};
const iconDirectory = path.join(publicDir, 'icons');
fs.mkdirSync(iconDirectory, { recursive: true });
for (const [name, body] of Object.entries(icons)) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';
  fs.writeFileSync(path.join(iconDirectory, name), svg, 'utf8');
}

copyDirectory('web', 'web');
copyDirectory('activity', 'activity');
fs.mkdirSync(path.join(publicDir, 'activity'), { recursive: true });
fs.copyFileSync(
  path.join(root, 'assets', 'activity', 'index.html'),
  path.join(publicDir, 'activity', 'index.html'),
);
fs.writeFileSync(path.join(publicDir, 'favicon.svg'), DEFAULT_FAVICON_MARKUP, 'utf8');
fs.writeFileSync(path.join(publicDir, 'favicon.ico'), createFaviconIco());

// Vercel performs a second dependency installation when it assembles
// Serverless Functions. Keep the bot's optional dependencies out of that
// deployment-only install while leaving the repository manifest untouched.
const packageManifestPath = path.join(root, 'package.json');
const packageManifest = JSON.parse(fs.readFileSync(packageManifestPath, 'utf8'));
const removedOptionalDependencies = Object.keys(packageManifest.optionalDependencies || {}).length;
delete packageManifest.optionalDependencies;
delete packageManifest.scripts?.postinstall;
fs.writeFileSync(packageManifestPath, JSON.stringify(packageManifest, null, 2) + '\\n', 'utf8');

console.log('[vercel] Prepared static website assets for the Vercel CDN.');
console.log('[vercel] Published ' + Object.keys(icons).length + ' local interface icons and both favicon formats.');
console.log('[vercel] Removed ' + removedOptionalDependencies + ' bot-only optional dependencies from the deployment manifest.');
