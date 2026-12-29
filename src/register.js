import { REST, Routes } from 'discord.js';
import { loadConfig } from './config.js';
import { commandDefinitions } from './commands.js';

const config = loadConfig();
const rest = new REST({ version: '10' }).setToken(config.token);

try {
  await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), {
    body: commandDefinitions,
  });
  console.log(`Prontinho! ${commandDefinitions.length} comandos registrados no servidor.`);
} catch (err) {
  console.error('Não consegui registrar os comandos:', err.message ?? err);
  console.error('Confere o DISCORD_TOKEN, o CLIENT_ID e se o bot já foi convidado pro servidor.');
  process.exit(1);
}
