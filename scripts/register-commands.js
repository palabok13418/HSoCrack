import 'dotenv/config';
import { REST, Routes } from 'discord.js';
import { commandData } from '../src/discord/commands.js';

const token = process.env.DISCORD_TOKEN;
const clientId = process.env.DISCORD_CLIENT_ID || '1582977609359294616';
const guildId = process.env.DISCORD_COMMAND_GUILD_ID || process.env.DISCORD_GUILD_ID;
if (!token) throw new Error('Set DISCORD_TOKEN in .env before registering commands.');
const rest = new REST({ version: '10' }).setToken(token);
const route = guildId ? Routes.applicationGuildCommands(clientId, guildId) : Routes.applicationCommands(clientId);
await rest.put(route, { body: commandData });
console.log(`Registered ${commandData.length} commands ${guildId ? `for guild ${guildId}` : 'globally'}.`);
