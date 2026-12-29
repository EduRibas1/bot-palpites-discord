import 'dotenv/config';

const REQUIRED = ['DISCORD_TOKEN', 'CLIENT_ID', 'GUILD_ID', 'PALPITES_CHANNEL_ID'];

export function loadConfig({ requireToken = true } = {}) {
  const missing = REQUIRED.filter((name) => {
    if (name === 'DISCORD_TOKEN' && !requireToken) return false;
    return !process.env[name]?.trim();
  });

  if (missing.length > 0) {
    console.error(`Faltou configurar no arquivo .env: ${missing.join(', ')}`);
    console.error('Copie o .env.example para .env e preencha os valores que estão vazios.');
    process.exit(1);
  }

  return {
    token: process.env.DISCORD_TOKEN?.trim(),
    clientId: process.env.CLIENT_ID.trim(),
    guildId: process.env.GUILD_ID.trim(),
    channelId: process.env.PALPITES_CHANNEL_ID.trim(),
  };
}
