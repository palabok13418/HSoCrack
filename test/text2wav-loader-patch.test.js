import test from 'node:test';
import assert from 'node:assert/strict';
import { patchText2WavLoader } from '../scripts/patch-text2wav.js';

const source = [
  "if (!Module['wasmBinary'] &&",
  "        typeof WebAssembly.instantiateStreaming === 'function' &&",
  '        !isDataURI(wasmBinaryFile) &&',
  "        typeof fetch === 'function') {",
  '      WebAssembly.instantiateStreaming(fetch(wasmBinaryFile), info);',
  '    }',
].join('\n');

test('disables fetch-based WASM streaming under Node', () => {
  const patched = patchText2WavLoader(source);
  assert.match(patched, /instantiateStreaming === 'function' &&\n        !ENVIRONMENT_IS_NODE &&\n        !isDataURI\(wasmBinaryFile\)/);
});

test('is idempotent', () => {
  const once = patchText2WavLoader(source);
  assert.equal(patchText2WavLoader(once), once);
});

test('refuses to patch an unexpected upstream loader', () => {
  assert.throws(
    () => patchText2WavLoader('different loader'),
    /does not match the expected 0\.0\.14 layout/,
  );
});
