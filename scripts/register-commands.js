import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { commandData } from '../src/discord/commands.js';
import { getConfiguredGuilds } from '../src/config.js';

const token = process.env.DISCORD_TOKEN?.trim();
const clientId = process.env.DISCORD_CLIENT_ID?.trim() || '1582977609359294616';
const requestedGuildId = process.env.DISCORD_COMMAND_GUILD_ID?.trim() || '';
if (!token) throw new Error('Set DISCORD_TOKEN in .env before registering commands.');
if (!/^\d{15,25}$/.test(clientId)) throw new Error('DISCORD_CLIENT_ID must be a Discord application ID.');

const guilds = requestedGuildId
  ? [{ guildId: requestedGuildId }]
  : getConfiguredGuilds();
if (!guilds.length) throw new Error('Configure at least the main server before registering commands.');

const rest = new REST({ version: '10' }).setToken(token);
for (const guild of guilds) {
  if (!/^\d{15,25}$/.test(guild.guildId)) {
    throw new Error('The command-registration guild ID is not a valid Discord ID.');
  }
  const route = Routes.applicationGuildCommands(clientId, guild.guildId);
  await rest.put(route, { body: commandData });
  console.log('Registered ' + commandData.length + ' commands for guild ' + guild.guildId + '.');
}
