import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const configUrl = pathToFileURL(path.join(root, 'src', 'config.js')).href;

function runConfigImport(cwd, extraEnv = {}) {
  const env = { ...process.env };
  delete env.ENV_LOADER_TEST_VALUE;
  delete env.DOTENV_CONFIG_PATH;
  Object.assign(env, extraEnv);
  const result = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', `await import(${JSON.stringify(configUrl)}); process.stdout.write(process.env.ENV_LOADER_TEST_VALUE ?? '');`],
    { cwd, env, encoding: 'utf8' },
  );
  assert.equal(result.status, 0, result.stderr || result.error?.message);
  return result.stdout;
}

test('loads standard and Kravn environment filenames from the project working directory', () => {
  for (const filename of ['.env', 'env', 'HSoCrack-Kravn.env']) {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-env-'));
    try {
      fs.writeFileSync(path.join(tempDir, filename), `ENV_LOADER_TEST_VALUE=${filename}\\n`);
      const env = { ...process.env };
      delete env.DOTENV_CONFIG_PATH;
      assert.equal(runConfigImport(tempDir, env), filename);
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }
});

test('keeps Kravn website environment variables ahead of values in environment files', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-env-priority-'));
  try {
    fs.writeFileSync(path.join(tempDir, 'HSoCrack-Kravn.env'), 'ENV_LOADER_TEST_VALUE=from-file\\n');
    const env = { ...process.env, ENV_LOADER_TEST_VALUE: 'from-kravn-panel' };
    delete env.DOTENV_CONFIG_PATH;
    assert.equal(runConfigImport(tempDir, env), 'from-kravn-panel');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('supports DOTENV_CONFIG_PATH for a custom environment filename', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-env-custom-'));
  try {
    fs.writeFileSync(path.join(tempDir, 'kravn-private.conf'), 'ENV_LOADER_TEST_VALUE=custom-path\\n');
    const env = { ...process.env, DOTENV_CONFIG_PATH: 'kravn-private.conf' };
    assert.equal(runConfigImport(tempDir, env), 'custom-path');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
