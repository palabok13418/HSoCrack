import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ensureBundledFfmpeg } from '../scripts/ensure-ffmpeg.js';

function createPackage(root, { binary = false, installer = true } = {}) {
  const directory = path.join(root, 'node_modules', 'ffmpeg-static');
  fs.mkdirSync(directory, { recursive: true });
  if (installer) fs.writeFileSync(path.join(directory, 'install.js'), '// mocked installer');
  if (binary) {
    const executable = path.join(directory, 'ffmpeg');
    fs.writeFileSync(executable, 'test binary');
    fs.chmodSync(executable, 0o755);
  }
  return directory;
}

function createLogger() {
  return {
    infoMessages: [],
    warnMessages: [],
    errorMessages: [],
    info(message) { this.infoMessages.push(message); },
    warn(message) { this.warnMessages.push(message); },
    error(message) { this.errorMessages.push(message); },
  };
}

test('uses the verified bundled FFmpeg binary even when FFMPEG_BIN is a bare command', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-existing-'));
  try {
    const directory = createPackage(root, { binary: true });
    const env = { FFMPEG_BIN: 'ffmpeg' };
    const logger = createLogger();
    let installerCalls = 0;
    const result = ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      logger,
      spawn(command) {
        if (command === 'ffmpeg') return { status: null, error: Object.assign(new Error('not found'), { code: 'ENOENT' }) };
        installerCalls += 1;
        return { status: 1 };
      },
    });
    assert.equal(result, path.join(directory, 'ffmpeg'));
    assert.equal(env.FFMPEG_BIN, result);
    assert.equal(installerCalls, 0);
    assert.match(logger.infoMessages.join(' '), /Verified bundled executable/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('retries the ffmpeg-static installer and exports the installed absolute path', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-install-'));
  try {
    const directory = createPackage(root);
    const env = { FFMPEG_BIN: 'ffmpeg' };
    const logger = createLogger();
    let calls = 0;
    const result = ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      logger,
      spawn(command, args, options) {
        if (command === 'ffmpeg') {
          return { status: null, error: Object.assign(new Error('not found'), { code: 'ENOENT' }) };
        }
        calls += 1;
        assert.equal(command, process.execPath);
        assert.equal(args[0], path.join(directory, 'install.js'));
        assert.equal(Object.hasOwn(options.env, 'FFMPEG_BIN'), false);
        const executable = path.join(directory, 'ffmpeg');
        fs.writeFileSync(executable, 'downloaded test binary');
        fs.chmodSync(executable, 0o755);
        return { status: 0, error: null };
      },
    });
    assert.equal(calls, 1);
    assert.equal(result, path.join(directory, 'ffmpeg'));
    assert.equal(env.FFMPEG_BIN, result);
    assert.match(logger.infoMessages.join(' '), /Installed and verified/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('reports a missing installer without claiming FFmpeg is ready', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-missing-'));
  try {
    createPackage(root, { installer: false });
    const env = {};
    const logger = createLogger();
    const result = ensureBundledFfmpeg({ root, env, platform: 'linux', logger });
    assert.equal(result, null);
    assert.equal(Object.hasOwn(env, 'FFMPEG_BIN'), false);
    assert.match(logger.errorMessages.join(' '), /without its installer or bundled binary/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
