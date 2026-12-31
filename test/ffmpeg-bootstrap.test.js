import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { LINUX_FFMPEG_BUILDS, ensureBundledFfmpeg } from '../scripts/ensure-ffmpeg.js';

const TINY_FFMPEG_BINARY = Buffer.from('fake-ffmpeg-executable');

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

function notFound() {
  return { status: null, signal: null, error: Object.assign(new Error('not found'), { code: 'ENOENT' }) };
}

function linuxFixtureBuild() {
  const payload = Buffer.from(TINY_FFMPEG_BINARY);
  const build = {
    ...LINUX_FFMPEG_BUILDS.x64,
    sha256: createHash('sha256').update(payload).digest('hex'),
  };
  return { payload, build };
}

const CURRENT_RELEASE_ASSET_URL =
  'https://api.github.com/repos/palabok13418/HSoCrack/releases/assets/972794646';

function mockReleaseAssetFetch(build, payload, {
  assetUrl = CURRENT_RELEASE_ASSET_URL,
  onRelease,
  onDownload,
} = {}) {
  return async (url, options) => {
    if (url === build.releaseApiUrl) {
      onRelease?.(url, options);
      return new Response(JSON.stringify({
        assets: [{ name: build.assetName, url: assetUrl, state: 'uploaded' }],
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }

    onDownload?.(url, options);
    return new Response(payload, { status: 200 });
  };
}

function linuxSpawnStub({ dash = true } = {}) {
  return (command, args) => {
    if (command === 'ffmpeg' || command === 'ffmpeg-custom') return notFound();
    if (path.basename(String(command)) === 'ffmpeg') {
      if (args[0] === '-version') {
        return { status: 0, stdout: 'ffmpeg version n9.1-55-g7b14643730-20261221', stderr: '' };
      }
      if (args[0] === '-hide_banner' && args[1] === '-demuxers') {
        return { status: 0, stdout: dash ? ' D  dash  Dynamic Adaptive Streaming over HTTP\n' : ' D  mov  QuickTime / MOV\n', stderr: '' };
      }
      return { status: 0, stdout: '', stderr: '' };
    }
    return notFound();
  };
}

test('uses the verified bundled FFmpeg binary on macOS when FFMPEG_BIN is a missing bare command', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-existing-'));
  try {
    const directory = createPackage(root, { binary: true });
    const env = { FFMPEG_BIN: 'ffmpeg' };
    const logger = createLogger();
    let installerCalls = 0;
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'darwin',
      logger,
      spawn(command) {
        if (command === 'ffmpeg') return notFound();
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

test('retries the ffmpeg-static installer on macOS and exports the installed absolute path', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-install-'));
  try {
    const directory = createPackage(root);
    const env = { FFMPEG_BIN: 'ffmpeg' };
    const logger = createLogger();
    let calls = 0;
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'darwin',
      logger,
      spawn(command, args, options) {
        if (command === 'ffmpeg') return notFound();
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

test('reports a missing installer without claiming FFmpeg is ready', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-missing-'));
  try {
    createPackage(root, { installer: false });
    const env = {};
    const logger = createLogger();
    const result = await ensureBundledFfmpeg({ root, env, platform: 'darwin', logger });
    assert.equal(result, null);
    assert.equal(Object.hasOwn(env, 'FFMPEG_BIN'), false);
    assert.match(logger.errorMessages.join(' '), /without its installer or bundled binary/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('installs the checksum-pinned Linux static FFmpeg binary using streamed SHA-256 verification', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-static-install-'));
  try {
    const directory = createPackage(root, { binary: true });
    const { payload, build } = linuxFixtureBuild();
    const env = { GITHUB_RELEASE_TOKEN: 'test-read-only-token' };
    const logger = createLogger();
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      arch: 'x64',
      logger,
      linuxBuilds: { x64: build },
      fetchImpl: mockReleaseAssetFetch(build, payload, {
        onRelease(_url, options) {
          assert.equal(options.headers.Authorization, 'Bearer test-read-only-token');
          assert.equal(options.headers.Accept, 'application/vnd.github+json');
        },
        onDownload(url, options) {
          assert.equal(url, CURRENT_RELEASE_ASSET_URL);
          assert.equal(options.headers.Authorization, 'Bearer test-read-only-token');
          assert.equal(options.headers.Accept, 'application/octet-stream');
        },
      }),
      spawn: linuxSpawnStub(),
    });

    assert.equal(result, path.join(directory, 'ffmpeg'));
    assert.equal(env.FFMPEG_BIN, result);
    assert.equal(fs.readFileSync(result, 'utf8'), 'fake-ffmpeg-executable');
    assert.equal(fs.readFileSync(path.join(directory, '.hsocrack-ffmpeg-build'), 'utf8').trim(), build.buildId);
    assert.equal(fs.readdirSync(directory).some((name) => name.startsWith('.install-')), false);
    assert.match(logger.infoMessages.join(' '), /Installed and verified Linux static build/);
    assert.equal(logger.errorMessages.length, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('downloads a public FFmpeg release asset without requiring a GitHub token', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-public-ffmpeg-asset-'));
  try {
    const directory = createPackage(root);
    const { payload, build } = linuxFixtureBuild();
    const logger = createLogger();
    const env = {};
    let fetchCalls = 0;
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      arch: 'x64',
      logger,
      linuxBuilds: { x64: build },
      fetchImpl: mockReleaseAssetFetch(build, payload, {
        onRelease(_url, options) {
          fetchCalls += 1;
          assert.equal(Object.hasOwn(options.headers, 'Authorization'), false);
          assert.equal(options.headers.Accept, 'application/vnd.github+json');
        },
        onDownload(url, options) {
          fetchCalls += 1;
          assert.equal(url, CURRENT_RELEASE_ASSET_URL);
          assert.equal(Object.hasOwn(options.headers, 'Authorization'), false);
          assert.equal(options.headers.Accept, 'application/octet-stream');
        },
      }),
      spawn: linuxSpawnStub(),
    });
    assert.equal(result, path.join(directory, 'ffmpeg'));
    assert.equal(env.FFMPEG_BIN, result);
    assert.equal(fetchCalls, 2);
    assert.match(logger.infoMessages.join(' '), /Installed and verified Linux static build/);
    assert.equal(logger.errorMessages.length, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects a Linux FFmpeg binary without the DASH demuxer', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-static-no-dash-'));
  try {
    createPackage(root);
    const { payload, build } = linuxFixtureBuild();
    const logger = createLogger();
    const env = { GITHUB_RELEASE_TOKEN: 'test-read-only-token' };
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      arch: 'x64',
      logger,
      linuxBuilds: { x64: build },
      fetchImpl: mockReleaseAssetFetch(build, payload),
      spawn: linuxSpawnStub({ dash: false }),
    });

    assert.equal(result, null);
    assert.equal(Object.hasOwn(env, 'FFMPEG_BIN'), false);
    assert.match(logger.errorMessages.join(' '), /DASH-demuxer/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rejects an invalid FFMPEG_PATH override and installs static FFmpeg on Linux', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-btbn-invalid-override-'));
  try {
    const directory = createPackage(root, { binary: true });
    const { payload, build } = linuxFixtureBuild();
    const env = { FFMPEG_PATH: 'ffmpeg', GITHUB_RELEASE_TOKEN: 'test-read-only-token' };
    const logger = createLogger();
    const result = await ensureBundledFfmpeg({
      root, env, platform: 'linux', arch: 'x64', logger,
      linuxBuilds: { x64: build },
      fetchImpl: mockReleaseAssetFetch(build, payload),
      spawn: linuxSpawnStub(),
    });

    assert.equal(result, path.join(directory, 'ffmpeg'));
    assert.equal(env.FFMPEG_BIN, result);
    assert.equal(env.FFMPEG_PATH, '');
    assert.match(logger.warnMessages.join(' '), /Ignoring FFMPEG_PATH/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('accepts a configured Linux FFmpeg command only after version, DASH, and PCM checks pass', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-ffmpeg-valid-override-'));
  try {
    const env = { FFMPEG_PATH: 'ffmpeg-custom' };
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      arch: 'x64',
      spawn(command, args) {
        assert.equal(command, 'ffmpeg-custom');
        if (args[0] === '-hide_banner' && args[1] === '-demuxers') {
          return { status: 0, stdout: ' D  dash  Dynamic Adaptive Streaming over HTTP\\n', stderr: '' };
        }
        return { status: 0, error: null };
      },
    });
    assert.equal(result, 'ffmpeg-custom');
    assert.equal(env.FFMPEG_BIN, 'ffmpeg-custom');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('refuses a Linux FFmpeg binary whose SHA-256 does not match', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'hsocrack-btbn-hash-'));
  try {
    createPackage(root);
    const { payload, build } = linuxFixtureBuild();
    build.sha256 = '0'.repeat(64);
    const logger = createLogger();
    const env = { GITHUB_RELEASE_TOKEN: 'test-read-only-token' };
    let ffmpegCalls = 0;
    const result = await ensureBundledFfmpeg({
      root,
      env,
      platform: 'linux',
      arch: 'x64',
      logger,
      linuxBuilds: { x64: build },
      fetchImpl: mockReleaseAssetFetch(build, payload),
      spawn(command) {
        if (command === 'ffmpeg') return notFound();
        ffmpegCalls += 1;
        return notFound();
      },
    });

    assert.equal(result, null);
    assert.equal(ffmpegCalls, 0);
    assert.equal(Object.hasOwn(env, 'FFMPEG_BIN'), false);
    assert.equal(fs.readdirSync(path.join(root, 'node_modules', 'ffmpeg-static')).some((name) => name.startsWith('.install-')), false);
    assert.match(logger.errorMessages.join(' '), /SHA-256 mismatch/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
