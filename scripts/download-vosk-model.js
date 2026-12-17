import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import unzipper from 'unzipper';

const modelName = 'vosk-model-small-en-us-0.15';
const targetRoot = path.resolve('models');
const target = path.join(targetRoot, modelName);
const archive = path.join(targetRoot, `${modelName}.zip`);
const url = `https://alphacephei.com/vosk/models/${modelName}.zip`;
await fs.mkdir(targetRoot, { recursive: true });
try { await fs.access(path.join(target, 'am', 'final.mdl')); console.log(`Model already present: ${target}`); process.exit(0); } catch { /* Download below. */ }
console.log(`Downloading ${url}`);
const response = await fetch(url, { signal: AbortSignal.timeout(180000) });
if (!response.ok || !response.body) throw new Error(`Model download failed: HTTP ${response.status}`);
await pipeline(Readable.fromWeb(response.body), createWriteStream(archive));
console.log('Extracting model...');
await pipeline((await import('node:fs')).createReadStream(archive), unzipper.Extract({ path: targetRoot }));
await fs.unlink(archive).catch(() => {});
await fs.access(path.join(target, 'am', 'final.mdl'));
console.log(`Vosk model ready at ${target}`);
