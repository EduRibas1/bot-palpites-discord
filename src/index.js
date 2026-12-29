import { Client, Events, GatewayIntentBits, MessageFlags, PermissionFlagsBits } from 'discord.js';
import { loadConfig } from './config.js';
import { createStore } from './store.js';
import {
  buildRanking, cancelPoll, castVote, closePoll, createPoll, findDefaultPoll, findInRanking,
  getPoll, isExpired, markAnnounced, monthToAnnounce, resolvePoll,
} from './logic.js';
import { formatMonthPt, monthKey, parseMonthInput, previousMonthKey } from './time.js';
import { acquireInstanceLock, registerShutdown } from './instance.js';
import {
  NO_MENTIONS, pollMessagePayload, renderChampion, renderRanking, renderResultAnnouncement,
} from './render.js';

const EDIT_DEBOUNCE_MS = 3000;
const MONTH_CHECK_MS = 30 * 60_000;
const EPHEMERAL = MessageFlags.Ephemeral;

const config = loadConfig();
const store = createStore();
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

const closeTimers = new Map();
const editTimers = new Map();

function log(...args) {
  const stamp = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  console.log(`[${stamp}]`, ...args);
}

process.on('unhandledRejection', (err) => log('Promise rejeitada sem tratamento:', err));
client.on('error', (err) => log('Erro no client:', err));

async function getPalpitesChannel() {
  const channel = await client.channels.fetch(config.channelId);
  if (!channel?.isTextBased()) throw new Error('O canal de palpites não é um canal de texto.');
  return channel;
}

async function refreshPollMessage(poll) {
  if (!poll.messageId) return;
  try {
    const channel = await client.channels.fetch(poll.channelId);
    const message = await channel.messages.fetch(poll.messageId);
    await message.edit(pollMessagePayload(poll));
  } catch (err) {
    log(`Não consegui editar a mensagem do palpite #${poll.id}:`, err.message);
  }
}

function scheduleRefresh(poll) {
  if (editTimers.has(poll.id)) return;
  const timer = setTimeout(() => {
    editTimers.delete(poll.id);
    refreshPollMessage(poll);
  }, EDIT_DEBOUNCE_MS);
  editTimers.set(poll.id, timer);
}

function clearCloseTimer(pollId) {
  const timer = closeTimers.get(pollId);
  if (timer) clearTimeout(timer);
  closeTimers.delete(pollId);
}

async function closeAndRefresh(poll) {
  clearCloseTimer(poll.id);
  if (!closePoll(poll).ok) return false;
  await store.save();
  await refreshPollMessage(poll);
  log(`Palpite #${poll.id} fechado.`);
  return true;
}

function scheduleAutoClose(poll) {
  clearCloseTimer(poll.id);
  if (poll.status !== 'open' || !poll.closesAt) return;
  const delay = Math.max(0, new Date(poll.closesAt).getTime() - Date.now());
  const timer = setTimeout(() => {
    closeAndRefresh(poll).catch((err) => log('Erro ao fechar palpite:', err));
  }, delay);
  closeTimers.set(poll.id, timer);
}

async function announceMonthIfNeeded() {
  const previous = previousMonthKey(monthKey(new Date()));
  const result = monthToAnnounce(store.state, previous);
  if (!result) return;

  if (result.champion) {
    try {
      const channel = await getPalpitesChannel();
      await channel.send({
        embeds: [renderChampion(previous, result.ranking)],
        allowedMentions: NO_MENTIONS,
      });
      log(`Campeão de ${formatMonthPt(previous)} anunciado.`);
    } catch (err) {
      log('Não consegui anunciar o campeão (vou tentar de novo depois):', err.message);
      return;
    }
  }
  markAnnounced(store.state, previous);
  await store.save();
}

function reply(interaction, content) {
  return interaction.reply({ content, flags: EPHEMERAL, allowedMentions: NO_MENTIONS });
}

function resolveTarget(interaction, statuses) {
  const id = interaction.options.getInteger('id');
  const state = store.state;
  if (id !== null) {
    const poll = getPoll(state, id);
    return poll ? { poll } : { error: `Não achei o palpite #${id} 🤔` };
  }
  const poll = findDefaultPoll(state, statuses);
  return poll ? { poll } : { error: 'Não tem nenhum palpite em andamento por aqui 🤷' };
}

async function handleCreate(interaction) {
  const result = createPoll(store.state, {
    question: interaction.options.getString('pergunta', true),
    options: interaction.options.getString('opcoes', true),
    closeInMinutes: interaction.options.getInteger('fecha_em_minutos'),
    createdBy: interaction.user.id,
    channelId: config.channelId,
  });
  if (!result.ok) return interaction.editReply({ content: result.error, allowedMentions: NO_MENTIONS });

  const { poll } = result;
  try {
    const channel = await getPalpitesChannel();
    const message = await channel.send(pollMessagePayload(poll));
    poll.messageId = message.id;
    await store.save();
    scheduleAutoClose(poll);
    log(`Palpite #${poll.id} criado por ${interaction.user.tag}.`);
    return interaction.editReply({
      content: `Palpite #${poll.id} criado! 🔮 ${message.url}`,
      allowedMentions: NO_MENTIONS,
    });
  } catch (err) {
    delete store.state.polls[String(poll.id)];
    store.state.nextId = poll.id;
    log('Falha ao postar o palpite:', err.message);
    return interaction.editReply({
      content: 'Não consegui postar no canal de palpites. Confere se eu tenho permissão de ver e enviar mensagens lá 😅',
      allowedMentions: NO_MENTIONS,
    });
  }
}

async function handleClose(interaction) {
  const { poll, error } = resolveTarget(interaction, ['open']);
  if (error) return interaction.editReply(error);
  if (poll.status !== 'open') {
    return interaction.editReply(`O palpite #${poll.id} não está aberto (status: ${poll.status}).`);
  }
  await closeAndRefresh(poll);
  return interaction.editReply(`Palpite #${poll.id} fechado! Agora é só mandar o resultado 🔒`);
}

async function handleResult(interaction) {
  const { poll, error } = resolveTarget(interaction, ['open', 'closed']);
  if (error) return interaction.editReply(error);

  const optionNumber = interaction.options.getInteger('opcao', true);
  if (optionNumber > poll.options.length) {
    return interaction.editReply(`O palpite #${poll.id} só tem ${poll.options.length} opções, escolhe de 1 a ${poll.options.length}.`);
  }

  clearCloseTimer(poll.id);
  const result = resolvePoll(store.state, poll, optionNumber - 1);
  if (!result.ok) {
    const msg = result.reason === 'already-resolved'
      ? `O palpite #${poll.id} já foi resolvido, não dá pra pontuar duas vezes!`
      : `O palpite #${poll.id} foi cancelado, não dá pra dar resultado.`;
    return interaction.editReply(msg);
  }

  await store.save();
  await refreshPollMessage(poll);

  try {
    const channel = await getPalpitesChannel();
    await channel.send({
      content: renderResultAnnouncement(poll, result.winners),
      allowedMentions: NO_MENTIONS,
    });
  } catch (err) {
    log('Não consegui postar o resultado no canal:', err.message);
  }

  log(`Palpite #${poll.id} resolvido: ${result.winners.length} acertos.`);
  return interaction.editReply(`Resultado registrado! ${result.winners.length} ponto(s) distribuído(s) ✅`);
}

async function handleCancel(interaction) {
  const { poll, error } = resolveTarget(interaction, ['open', 'closed']);
  if (error) return interaction.editReply(error);

  clearCloseTimer(poll.id);
  if (!cancelPoll(poll).ok) {
    return interaction.editReply(`O palpite #${poll.id} já está ${poll.status === 'resolved' ? 'resolvido' : 'cancelado'}, não dá pra cancelar.`);
  }
  await store.save();
  await refreshPollMessage(poll);
  log(`Palpite #${poll.id} cancelado.`);
  return interaction.editReply(`Palpite #${poll.id} cancelado. Ninguém ganhou ponto 🚫`);
}

const STAFF_HANDLERS = {
  criar: handleCreate,
  fechar: handleClose,
  resultado: handleResult,
  cancelar: handleCancel,
};

async function handlePalpite(interaction) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageMessages)) {
    return reply(interaction, 'Esse comando é só da staff, careca 😎');
  }
  const handler = STAFF_HANDLERS[interaction.options.getSubcommand()];
  if (!handler) return reply(interaction, 'Não conheço esse subcomando 🤔');

  await interaction.deferReply({ flags: EPHEMERAL, allowedMentions: NO_MENTIONS });
  return handler(interaction);
}

async function handleRanking(interaction) {
  const input = interaction.options.getString('mes');
  const key = input ? parseMonthInput(input) : monthKey(new Date());
  if (!key) return reply(interaction, 'Não entendi esse mês. Usa o formato MM/AAAA, tipo 12/2026 📅');

  const ranking = buildRanking(store.state, key);
  return interaction.reply({
    embeds: [renderRanking(ranking, key, interaction.user.id)],
    allowedMentions: NO_MENTIONS,
  });
}

async function handleMyPoints(interaction) {
  const key = monthKey(new Date());
  const entry = findInRanking(buildRanking(store.state, key), interaction.user.id);
  if (!entry) {
    return reply(interaction, `Você ainda não pontuou em ${formatMonthPt(key)}. Bora palpitar na próxima live! 🔮`);
  }
  return reply(interaction, `Em ${formatMonthPt(key)} você tem **${entry.points}** ponto(s) e está em **${entry.position}º** lugar 🏆`);
}

async function handleButton(interaction) {
  const [, pollId, optionIndex] = interaction.customId.split(':');
  const poll = getPoll(store.state, pollId);
  if (!poll) return reply(interaction, 'Não achei esse palpite, talvez ele seja antigo demais 🤔');

  const now = new Date();
  if (poll.status === 'open' && isExpired(poll, now)) {
    await reply(interaction, 'A votação desse palpite já fechou!');
    await closeAndRefresh(poll);
    return;
  }

  const result = castVote(poll, interaction.user.id, Number(optionIndex), now);
  if (!result.ok) {
    return reply(interaction, result.reason === 'closed'
      ? 'A votação desse palpite já fechou!'
      : 'Essa opção não existe nesse palpite 🤔');
  }

  await store.save();
  await reply(interaction, `Seu palpite: **${poll.options[Number(optionIndex)]}** ✅ (dá pra trocar até fechar)`);
  scheduleRefresh(poll);
}

async function onInteraction(interaction) {
  if (interaction.isChatInputCommand()) {
    switch (interaction.commandName) {
      case 'palpite': return handlePalpite(interaction);
      case 'ranking': return handleRanking(interaction);
      case 'meuspontos': return handleMyPoints(interaction);
      default: return reply(interaction, 'Não conheço esse comando 🤔');
    }
  }
  if (interaction.isButton() && interaction.customId.startsWith('palpite:')) {
    return handleButton(interaction);
  }
  return undefined;
}

client.on('interactionCreate', async (interaction) => {
  try {
    await onInteraction(interaction);
  } catch (err) {
    log('Erro ao tratar interação:', err);
    const content = 'Deu ruim aqui, tenta de novo 😅';
    try {
      if (interaction.deferred || interaction.replied) {
        await interaction.editReply({ content, allowedMentions: NO_MENTIONS });
      } else if (interaction.isRepliable()) {
        await reply(interaction, content);
      }
    } catch (innerErr) {
      log('Também falhei ao avisar o usuário:', innerErr.message);
    }
  }
});

client.once(Events.ClientReady, async () => {
  log(`Bot online como ${client.user.tag}`);
  for (const poll of Object.values(store.state.polls)) {
    if (poll.status === 'open') scheduleAutoClose(poll);
  }
  await announceMonthIfNeeded().catch((err) => log('Erro na virada do mês:', err));
  setInterval(() => {
    announceMonthIfNeeded().catch((err) => log('Erro na virada do mês:', err));
  }, MONTH_CHECK_MS);
});

if (!acquireInstanceLock({ log })) process.exit(0);
registerShutdown(client);

try {
  await store.load();
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

client.login(config.token).catch((err) => {
  console.error('Não consegui entrar no Discord:', err.message);
  console.error('Confere o DISCORD_TOKEN no arquivo .env.');
  process.exit(1);
});
