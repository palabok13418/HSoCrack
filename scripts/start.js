import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { applyText2WavPatch } from './patch-text2wav.js';
import { ensureBundledFfmpeg } from './ensure-ffmpeg.js';
import { startActivityServer } from '../src/services/activity-server.js';
import '../src/config.js'; // Load the same private env files before resolving FFmpeg.

const root = process.cwd();
const env = { ...process.env };
let activityServer = null;

try {
  activityServer = await startActivityServer({
    port: env.PORT || 3000,
    host: '0.0.0.0',
  });
  console.info(`[activities] BitChord web player is ready on port ${activityServer.address().port}.`);
} catch (error) {
  console.warn(`[activities] Could not start the BitChord web player page: ${error.message}`);
}

const closeActivityServer = () => {
  if (!activityServer?.listening) return;
  activityServer.close((error) => {
    if (error) console.warn('[activities] Web server shutdown warning: ' + error.message);
  });
};

try {
  await applyText2WavPatch();
} catch (error) {
  console.error(`[runtime] Could not prepare text2wav WASM loader: ${error.message}`);
  closeActivityServer();
  process.exit(1);
}

const ffmpegPath = await ensureBundledFfmpeg({ root, env });
if (!ffmpegPath) {
  console.error('[runtime] FFmpeg setup failed. See the [ffmpeg] error above; refusing to start a bot that cannot play audio.');
  closeActivityServer();
  process.exit(1);
}

if (process.platform === 'linux') {
  const platformPackage = process.arch === 'arm64'
    ? 'sherpa-onnx-linux-arm64'
    : process.arch === 'x64'
      ? 'sherpa-onnx-linux-x64'
      : null;
  const libraryDirs = [
    platformPackage ? path.join(root, 'node_modules', platformPackage) : null,
    path.join(root, 'node_modules', 'sherpa-onnx-node', 'lib'),
  ].filter((dir) => dir && fs.existsSync(dir));

  if (libraryDirs.length) {
    env.LD_LIBRARY_PATH = [...libraryDirs, env.LD_LIBRARY_PATH]
      .filter(Boolean)
      .join(path.delimiter);
  }
}

const entry = path.join(root, 'src', 'index.js');
const child = spawn(process.execPath, [entry], { stdio: 'inherit', env });

let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    closeActivityServer();
    child.kill(signal);
  });
}

child.on('error', (error) => {
  console.error(`[runtime] Could not start bot process: ${error.message}`);
  closeActivityServer();
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  closeActivityServer();
  if (signal) {
    console.error(`[runtime] Bot process exited after ${signal}.`);
    process.exitCode = 1;
  } else {
    process.exitCode = code ?? 1;
  }
});
