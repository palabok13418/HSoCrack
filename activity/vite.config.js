import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const activityRoot = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(activityRoot, '..');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, '');
  return {
    root: activityRoot,
    envDir: projectRoot,
    define: {
      __DISCORD_CLIENT_ID__: JSON.stringify(process.env.DISCORD_CLIENT_ID || env.DISCORD_CLIENT_ID || '1582977609359294616'),
    },
    build: {
      outDir: path.join(activityRoot, 'dist'),
      emptyOutDir: true,
      sourcemap: false,
    },
  };
});
