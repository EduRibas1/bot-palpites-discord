import { ActionRowBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } from 'discord.js';
import { countVotes } from './logic.js';
import { formatClockBR, formatMonthPt } from './time.js';

const COLORS = { open: 0x9146ff, resolved: 0x2ecc71, grey: 0x95a5a6 };
const NUMBER_EMOJIS = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣'];
const MEDALS = ['🥇', '🥈', '🥉'];
const MAX_LISTED_WINNERS = 30;

export const NO_MENTIONS = { parse: [] };

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

export function renderPoll(poll) {
  const totalVotes = Object.keys(poll.votes).length;
  const counts = countVotes(poll);

  const embed = new EmbedBuilder()
    .setTitle(`🔮 Palpite #${poll.id}`)
    .setDescription(poll.question);

  const showResults = poll.status === 'resolved';
  const lines = poll.options.map((opt, i) => {
    const base = `${NUMBER_EMOJIS[i]} ${opt}`;
    if (!showResults) return base;
    const mark = i === poll.correctOption ? '✅ ' : '';
    return `${mark}${base} — ${plural(counts[i], 'voto', 'votos')}`;
  });
  embed.addFields({ name: 'Opções', value: lines.join('\n') });

  if (poll.status === 'open') {
    embed.setColor(COLORS.open);
    const closing = poll.closesAt ? ` • fecha às ${formatClockBR(new Date(poll.closesAt))}` : '';
    embed.setFooter({ text: `${plural(totalVotes, 'voto', 'votos')}${closing}` });
  } else if (poll.status === 'resolved') {
    const hits = counts[poll.correctOption];
    embed.setColor(COLORS.resolved);
    embed.addFields({
      name: 'Resposta certa',
      value: `**${poll.options[poll.correctOption]}** — ${plural(hits, 'careca acertou', 'carecas acertaram')}`,
    });
    embed.setFooter({ text: `Encerrado • ${plural(totalVotes, 'voto', 'votos')}` });
  } else if (poll.status === 'cancelled') {
    embed.setColor(COLORS.grey);
    embed.setFooter({ text: 'Palpite cancelado' });
  } else {
    embed.setColor(COLORS.grey);
    embed.setFooter({ text: `Votação encerrada • ${plural(totalVotes, 'voto', 'votos')}` });
  }

  return embed;
}

export function renderPollComponents(poll) {
  const disabled = poll.status !== 'open';
  const row = new ActionRowBuilder();
  poll.options.forEach((opt, i) => {
    let style = ButtonStyle.Primary;
    if (poll.status === 'resolved') {
      style = i === poll.correctOption ? ButtonStyle.Success : ButtonStyle.Secondary;
    } else if (disabled) {
      style = ButtonStyle.Secondary;
    }
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`palpite:${poll.id}:${i}`)
        .setLabel(`${i + 1}. ${opt}`.slice(0, 80))
        .setStyle(style)
        .setDisabled(disabled),
    );
  });
  return [row];
}

export function pollMessagePayload(poll) {
  return {
    embeds: [renderPoll(poll)],
    components: renderPollComponents(poll),
    allowedMentions: NO_MENTIONS,
  };
}

export function renderResultAnnouncement(poll, winners) {
  const answer = poll.options[poll.correctOption];
  if (winners.length === 0) {
    return `✅ Resposta certa do palpite #${poll.id}: **${answer}**! Ninguém acertou dessa vez, os carecas erraram feio 😅`;
  }
  const listed = winners.slice(0, MAX_LISTED_WINNERS).map((id) => `<@${id}>`).join(', ');
  const extra = winners.length > MAX_LISTED_WINNERS ? ` +${winners.length - MAX_LISTED_WINNERS}` : '';
  const who = winners.length === 1 ? '1 careca acertou' : `${winners.length} carecas acertaram`;
  return `✅ Resposta certa do palpite #${poll.id}: **${answer}**! ${who}: ${listed}${extra}`;
}

export function renderRanking(ranking, key, viewerId) {
  const embed = new EmbedBuilder()
    .setColor(COLORS.open)
    .setTitle(`🏆 Ranking dos Palpites — ${formatMonthPt(key)}`);

  if (ranking.length === 0) {
    embed.setDescription('Ainda ninguém pontuou nesse mês. Bora palpitar, carecas!');
    return embed;
  }

  const line = (r) => {
    const badge = MEDALS[r.position - 1] ?? `**${r.position}º**`;
    return `${badge} <@${r.userId}> — ${plural(r.points, 'ponto', 'pontos')}`;
  };

  const top = ranking.slice(0, 10);
  const lines = top.map(line);
  const me = viewerId ? ranking.find((r) => r.userId === viewerId) : null;
  if (me && me.position > 10) {
    lines.push('…', line(me));
  }
  embed.setDescription(lines.join('\n'));
  embed.setFooter({ text: 'Pontos são só de zoeira, valem moral!' });
  return embed;
}

export function renderChampion(key, ranking) {
  const [champion, ...rest] = ranking;
  const embed = new EmbedBuilder()
    .setColor(COLORS.resolved)
    .setTitle(`🏆 Campeão dos Palpites de ${formatMonthPt(key)}`)
    .setDescription(`<@${champion.userId}> fechou o mês com **${plural(champion.points, 'ponto', 'pontos')}**! Aplausos pro careca 👏`);

  const podium = [champion, ...rest].slice(0, 3)
    .map((r) => `${MEDALS[r.position - 1]} <@${r.userId}> — ${plural(r.points, 'ponto', 'pontos')}`);
  embed.addFields({ name: 'Top 3', value: podium.join('\n') });
  embed.setFooter({ text: 'Os pontos zeraram, bora pro novo mês!' });
  return embed;
}
