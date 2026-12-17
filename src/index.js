import { config, validateConfig } from './config.js';
import { startBot } from './discord/bot.js';

try {
  validateConfig();
  await startBot(config);
} catch (error) {
  console.error(`[fatal] ${error.message}`);
  process.exitCode = 1;
}
