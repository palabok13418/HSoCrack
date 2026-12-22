import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { spawnSync } from 'node:child_process';
import tar from 'tar-stream';
import xz from '@napi-rs/lzma/xz';
const { createDecompressStream } = xz;

const BTBN_RELEASE_TAG = 'autobuild-2026-12-21-12-44';
export const BTBN_LINUX_BUILDS = Object.freeze({
  x64: Object.freeze({
    buildId: 'btbn-n9.1-55-g7b14643730-linux64-gpl',
    versionNeedle: 'g7b14643730',
    archive: 'ffmpeg-n9.1-55-g7b14643730-linux64-gpl-9.1.tar.xz',
    sha256: '5275b84d8a028681a927140c44e28d0d46fb9f2f15a9894bceb1daa074f1b211',
  }),
  arm64: Object.freeze({
    buildId: 'btbn-n9.1-55-g7b14643730-linuxarm64-gpl',
    versionNeedle: 'g7b14643730',
    archive: 'ffmpeg-n9.1-55-g7b14643730-linuxarm64-gpl-9.1.tar.xz',
    sha256: '93b5b18e3aba8dd2e50c265d66ae923f3f57d597f2634d0a94f830d45129deda',
  }),
});

function isFile(filePath) {
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function makeExecutable(filePath, platform) {
  if (!isFile(filePath)) return false;
  if (platform !== 'win32') {
    try {
      fs.accessSync(filePath, fs.constants.X_OK);
    } catch {
      try {
        fs.chmodSync(filePath, 0o755);
        fs.accessSync(filePath, fs.constants.X_OK);
      } catch {
        return false;
      }
    }
  }
  return true;
}

function isPathLike(value) {
  return path.isAbsolute(value) || value.includes('/') || value.includes(String.fromCharCode(92));
}

function commandWorks(command, spawn) {
  const version = spawn(command, ['-version'], {
    encoding: 'utf8',
    timeout: 10000,
    maxBuffer: 1024 * 1024,
  });
  if (version.error || version.status !== 0) return false;

  const smoke = spawn(command, [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', '0.1', '-ac', '2', '-ar', '48000',
    '-f', 's16le', '-',
  ], {
    stdio: 'ignore',
    timeout: 10000,
  });
  return !smoke.error && smoke.status === 0;
}

function versionLine(binaryPath, build, spawn) {
  if (!makeExecutable(binaryPath, 'linux')) return null;
  const result = spawn(binaryPath, ['-version'], {
    encoding: 'utf8',
    timeout: 10000,
    maxBuffer: 1024 * 1024,
  });
  const output = String(result.stdout || '') + String(result.stderr || '');
  if (result.error || result.status !== 0 || !output.includes(build.versionNeedle)) return null;

  const smoke = spawn(binaryPath, [
    '-hide_banner', '-loglevel', 'error',
    '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-t', '0.1', '-ac', '2', '-ar', '48000',
    '-f', 's16le', '-',
  ], {
    stdio: 'ignore',
    timeout: 10000,
  });
  if (smoke.error || smoke.status !== 0) return null;
  return output.split(/\r?\n/).find((line) => line.toLowerCase().includes('ffmpeg version')) || 'verified build';
}

async function extractBtbNFfmpegArchive(archiveStream, destinationPath, expectedSha256) {
  const extractor = tar.extract();
  const hash = createHash('sha256');
  const hashTap = new Transform({
    transform(chunk, encoding, callback) {
      hash.update(chunk);
      callback(null, chunk);
    },
  });
  let found = false;
  let seen = false;

  extractor.on('entry', (header, entryStream, next) => {
    let entryName = String(header?.name || '').split(String.fromCharCode(92)).join('/');
    if (entryName.startsWith('./')) entryName = entryName.slice(2);
    const isFfmpeg = (entryName === 'bin/ffmpeg' || entryName.endsWith('/bin/ffmpeg')) &&
      ['file', 'contiguous-file', undefined].includes(header?.type);

    if (!isFfmpeg) {
      entryStream.once('end', next);
      entryStream.resume();
      return;
    }

    if (seen) {
      entryStream.resume();
      next(new Error('BtbN archive contains more than one bin/ffmpeg executable.'));
      return;
    }
    seen = true;

    const size = Number(header.size);
    if (!Number.isFinite(size) || size < 1 || size > 256 * 1024 * 1024) {
      entryStream.resume();
      next(new Error('BtbN FFmpeg executable has an invalid or unsafe archive size.'));
      return;
    }

    const output = fs.createWriteStream(destinationPath, { flags: 'wx', mode: 0o755 });
    pipeline(entryStream, output)
      .then(() => {
        found = true;
        next();
      })
      .catch((error) => next(error));
  });

  // Hash the compressed response as it streams through. This avoids storing
  // both the .tar.xz archive and the extracted executable on Kravn's small disk.
  await pipeline(archiveStream, hashTap, createDecompressStream(), extractor);

  const actualSha = hash.digest('hex');
  if (actualSha !== expectedSha256) {
    throw new Error('BtbN archive SHA-256 mismatch; refusing to install an unverified binary.');
  }
  if (!found) {
    throw new Error('BtbN archive did not contain a regular bin/ffmpeg executable.');
  }
}
function assertCommandSucceeded(result, action) {
  if (result.error) throw new Error(action + ' could not run: ' + result.error.message);
  if (result.status !== 0) {
    throw new Error(action + ' failed (code=' + (result.status ?? 'null') +
      ', signal=' + (result.signal || 'none') + ').');
  }
}

async function installBtbNLinuxFfmpeg({
  packageDirectory,
  binaryPath,
  build,
  spawn,
  fetchImpl,
  logger,
}) {
  const markerPath = path.join(packageDirectory, '.hsocrack-ffmpeg-build');
  if (fs.existsSync(markerPath) &&
      fs.readFileSync(markerPath, 'utf8').trim() === build.buildId) {
    const existingVersion = versionLine(binaryPath, build, spawn);
    if (existingVersion) {
      logger.info?.('[ffmpeg] Verified BtbN Linux static build: ' + existingVersion);
      return binaryPath;
    }
  }

  fs.mkdirSync(packageDirectory, { recursive: true });

  // Remove abandoned temp folders from older/crashed installer attempts. These
  // names are exclusively owned by this installer.
  try {
    for (const entry of fs.readdirSync(os.tmpdir(), { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith('hsocrack-btb-ffmpeg-')) {
        fs.rmSync(path.join(os.tmpdir(), entry.name), { recursive: true, force: true });
      }
    }
  } catch {
    // Cleanup is best-effort; the active install below still reports real errors.
  }
  try {
    for (const entry of fs.readdirSync(packageDirectory, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith('.install-')) {
        fs.rmSync(path.join(packageDirectory, entry.name), { recursive: true, force: true });
      }
    }
  } catch {
    // Cleanup is best-effort.
  }

  // Stage the single extracted executable on the same filesystem as the final
  // path, so installation can use an atomic rename instead of a second copy.
  const temporaryDirectory = fs.mkdtempSync(path.join(packageDirectory, '.install-'));
  const extractedBinary = path.join(temporaryDirectory, 'ffmpeg');
  const archiveUrl = 'https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/download/' +
    BTBN_RELEASE_TAG + '/' + build.archive;

  try {
    logger.info?.('[ffmpeg] Installing the verified BtbN Linux static build for this host.');
    const response = await fetchImpl(archiveUrl, {
      redirect: 'follow',
      signal: AbortSignal.timeout(300000),
    });
    if (!response?.ok || !response.body) {
      throw new Error('BtbN download returned HTTP ' + (response?.status ?? 'no response') + '.');
    }

    await extractBtbNFfmpegArchive(
      Readable.fromWeb(response.body),
      extractedBinary,
      build.sha256,
    );

    const extractedVersion = versionLine(extractedBinary, build, spawn);
    if (!extractedVersion) {
      throw new Error('Downloaded BtbN FFmpeg did not pass its version and PCM smoke tests.');
    }

    fs.renameSync(extractedBinary, binaryPath);
    fs.chmodSync(binaryPath, 0o755);
    const installedVersion = versionLine(binaryPath, build, spawn);
    if (!installedVersion) {
      throw new Error('Installed BtbN FFmpeg failed its post-install verification.');
    }
    fs.writeFileSync(markerPath, build.buildId + '\\n', 'utf8');
    logger.info?.('[ffmpeg] Installed and verified BtbN Linux static build: ' + installedVersion);
    return binaryPath;
  } finally {
    fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  }
}

/**
 * Kravn's Linux container must not use ffmpeg-static's John Van Sickle binary:
 * that static build can segfault while resolving DNS for network stream URLs
 * on hosts without nscd. Linux therefore gets a checksum-pinned BtbN build.
 * Windows/macOS retain the normal ffmpeg-static binary.
 */
export async function ensureBundledFfmpeg({
  root = process.cwd(),
  env = process.env,
  platform = process.platform,
  arch = process.arch,
  spawn = spawnSync,
  fetchImpl = globalThis.fetch,
  logger = console,
  linuxBuilds = BTBN_LINUX_BUILDS,
} = {}) {
  const packageDirectory = path.join(root, 'node_modules', 'ffmpeg-static');
  const executableName = platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg';
  const binaryPath = path.join(packageDirectory, executableName);
  const installerPath = path.join(packageDirectory, 'install.js');

  const configuredCommand = String(env.FFMPEG_PATH || '').trim();
  if (configuredCommand) {
    const resolvedCommand = isPathLike(configuredCommand)
      ? path.resolve(root, configuredCommand)
      : configuredCommand;
    const usable = isPathLike(configuredCommand)
      ? makeExecutable(resolvedCommand, platform) && commandWorks(resolvedCommand, spawn)
      : commandWorks(resolvedCommand, spawn);
    if (usable) {
      env.FFMPEG_BIN = resolvedCommand;
      logger.info?.('[ffmpeg] Using verified FFMPEG_PATH override: ' + resolvedCommand);
      return resolvedCommand;
    }
    logger.warn?.('[ffmpeg] Ignoring FFMPEG_PATH because it is not an executable FFmpeg: ' + configuredCommand);
    // Prevent the bot's own dotenv loader from restoring this invalid value
    // after the startup wrapper has selected a working replacement.
    env.FFMPEG_PATH = '';
  }

  const configuredBin = String(env.FFMPEG_BIN || '').trim();
  if (configuredBin && isPathLike(configuredBin)) {
    const resolved = path.resolve(root, configuredBin);
    if (makeExecutable(resolved, platform)) {
      env.FFMPEG_BIN = resolved;
      logger.info?.('[ffmpeg] Using configured FFmpeg binary: ' + resolved);
      return resolved;
    }
  } else if (configuredBin && !isPathLike(configuredBin)) {
    if (commandWorks(configuredBin, spawn)) {
      logger.info?.('[ffmpeg] Using FFmpeg command available on the host PATH: ' + configuredBin);
      return configuredBin;
    }
  }

  if (platform === 'linux' && linuxBuilds[arch]) {
    if (!configuredBin && commandWorks('ffmpeg', spawn)) {
      env.FFMPEG_BIN = 'ffmpeg';
      logger.info?.('[ffmpeg] Using the host Linux FFmpeg executable.');
      return 'ffmpeg';
    }

    try {
      const installed = await installBtbNLinuxFfmpeg({
        packageDirectory,
        binaryPath,
        build: linuxBuilds[arch],
        spawn,
        fetchImpl,
        logger,
      });
      env.FFMPEG_BIN = installed;
      return installed;
    } catch (error) {
      delete env.FFMPEG_BIN;
      logger.error?.('[ffmpeg] Could not install the verified BtbN Linux build: ' +
        String(error?.message || error).slice(0, 240));
      logger.error?.('[ffmpeg] Playback needs a working system FFmpeg command or a successful BtbN download. The bot will still start.');
      return null;
    }
  }

  if (makeExecutable(binaryPath, platform)) {
    env.FFMPEG_BIN = binaryPath;
    logger.info?.('[ffmpeg] Verified bundled executable: ' + binaryPath);
    return binaryPath;
  }

  if (!isFile(installerPath)) {
    delete env.FFMPEG_BIN;
    logger.error?.('[ffmpeg] ffmpeg-static is installed without its installer or bundled binary. Reinstall dependencies on the host.');
    return null;
  }

  logger.warn?.('[ffmpeg] Bundled executable is missing; retrying the ffmpeg-static installer.');
  const installEnv = { ...env };
  delete installEnv.FFMPEG_BIN;
  const result = spawn(process.execPath, [installerPath], {
    cwd: packageDirectory,
    env: installEnv,
    stdio: 'inherit',
    timeout: 180000,
  });

  if (result.error) {
    logger.error?.('[ffmpeg] Installer could not run: ' + result.error.message);
  } else if (result.status !== 0) {
    logger.error?.('[ffmpeg] Installer exited with code ' + (result.status ?? 'unknown') + '.');
  }

  if (!result.error && result.status === 0 && makeExecutable(binaryPath, platform)) {
    env.FFMPEG_BIN = binaryPath;
    logger.info?.('[ffmpeg] Installed and verified bundled executable: ' + binaryPath);
    return binaryPath;
  }

  delete env.FFMPEG_BIN;
  logger.error?.('[ffmpeg] No usable bundled FFmpeg was found. Check the host install log or set FFMPEG_PATH to an installed FFmpeg executable.');
  return null;
}
