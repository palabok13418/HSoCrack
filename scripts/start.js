import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { applyText2WavPatch } from './patch-text2wav.js';
import { ensureBundledFfmpeg } from './ensure-ffmpeg.js';
import { config } from '../src/config.js'; // Load private env and share the bot's resolved state path.
import { startWebServer } from '../src/web/server.js';

const root = process.cwd();

// Start the website immediately so Render's HTTP health check does not wait
// for the first FFmpeg download or Discord startup sequence.
const webServer = await startWebServer({ stateFile: config.stateFile });
const env = { ...process.env };
try {
  await applyText2WavPatch();
} catch (error) {
  console.error(`[runtime] Could not prepare text2wav WASM loader: ${error.message}`);
  process.exit(1);
}

const ffmpegPath = await ensureBundledFfmpeg({ root, env });
if (!ffmpegPath) {
  console.error('[runtime] FFmpeg setup failed. See the [ffmpeg] error above; refusing to start a bot that cannot play audio.');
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
    webServer.close();
    child.kill(signal);
  });
}

child.on('error', (error) => {
  console.error(`[runtime] Could not start bot process: ${error.message}`);
  webServer.close();
  process.exitCode = 1;
});

child.on('exit', (code, signal) => {
  // Do not leave Render's health check green if the Discord bot has stopped.
  webServer.close();
  if (signal) {
    console.error(`[runtime] Bot process exited after ${signal}.`);
    process.exitCode = 1;
  } else {
    process.exitCode = code ?? 1;
  }
});
