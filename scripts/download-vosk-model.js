import fs from 'node:fs/promises';
import { createWriteStream } from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import unzipper from 'unzipper';

const modelName = 'vosk-model-small-en-us-0.15-onnx-int8';
const targetRoot = path.resolve('models');
const target = path.join(targetRoot, modelName);
const modelFile = path.join(target, 'am', 'final.int8.onnx');
const archive = path.join(targetRoot, `${modelName}.zip`);
const url = `https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/${modelName}.zip`;

await fs.mkdir(targetRoot, { recursive: true });
try {
  await fs.access(modelFile);
  console.log(`Vosk ONNX model already present: ${target}`);
  process.exit(0);
} catch {
  // Download or repair an incomplete model directory below.
}

console.log(`Downloading ${modelName} from the sherpa-onnx releases...`);
const response = await fetch(url, { signal: AbortSignal.timeout(180000) });
if (!response.ok || !response.body) {
  throw new Error(`Vosk ONNX model download failed: HTTP ${response.status}`);
}

await fs.rm(target, { recursive: true, force: true });
await fs.rm(archive, { force: true });
await pipeline(Readable.fromWeb(response.body), createWriteStream(archive));

console.log('Extracting Vosk ONNX model...');
await pipeline(
  (await import('node:fs')).createReadStream(archive),
  unzipper.Extract({ path: targetRoot })
);
await fs.unlink(archive).catch(() => {});
await fs.access(modelFile);
console.log(`Vosk ONNX model ready at ${target}`);
