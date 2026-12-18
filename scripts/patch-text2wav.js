import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function patchText2WavLoader(source) {
  const original = [
    "typeof WebAssembly.instantiateStreaming === 'function' &&",
    '        !isDataURI(wasmBinaryFile) &&',
    "        typeof fetch === 'function')",
  ].join('\n');
  const patched = [
    "typeof WebAssembly.instantiateStreaming === 'function' &&",
    '        !ENVIRONMENT_IS_NODE &&',
    '        !isDataURI(wasmBinaryFile) &&',
    "        typeof fetch === 'function')",
  ].join('\n');

  if (source.includes(patched)) return source;
  if (!source.includes(original)) {
    throw new Error(
      'The installed text2wav WASM loader does not match the expected 0.0.14 layout; refusing to modify an unknown version.',
    );
  }
  return source.replace(original, patched);
}

export async function applyText2WavPatch() {
  const loaderPath = fileURLToPath(new URL('../node_modules/text2wav/lib/espeak-ng.js', import.meta.url));
  const source = await readFile(loaderPath, 'utf8');
  const patched = patchText2WavLoader(source);

  if (patched === source) {
    console.info('[text2wav] Node.js WASM loader guard is already active.');
    return;
  }

  await writeFile(loaderPath, patched, 'utf8');
  console.info('[text2wav] Configured WASM loading through Node.js filesystem APIs.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  applyText2WavPatch().catch((error) => {
    console.error(`[postinstall] Could not patch text2wav WASM loader: ${error.message}`);
    process.exitCode = 1;
  });
}
