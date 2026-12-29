import { monthKey } from './time.js';

export const LIMITS = {
  questionMin: 5,
  questionMax: 200,
  optionsMin: 2,
  optionsMax: 5,
  optionMaxLength: 80,
  closeMinutesMin: 1,
  closeMinutesMax: 720,
};

export function emptyState() {
  return { version: 1, nextId: 1, polls: {}, points: {}, announcedMonths: [] };
}

export function parseOptions(raw) {
  const options = String(raw ?? '')
    .split(';')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);

  if (options.length < LIMITS.optionsMin || options.length > LIMITS.optionsMax) {
    return { ok: false, error: `Preciso de ${LIMITS.optionsMin} a ${LIMITS.optionsMax} opções separadas por ponto e vírgula (;).` };
  }
  if (options.some((o) => o.length > LIMITS.optionMaxLength)) {
    return { ok: false, error: `Cada opção pode ter no máximo ${LIMITS.optionMaxLength} caracteres.` };
  }
  const normalized = options.map((o) => o.toLowerCase().replace(/\s+/g, ' '));
  if (new Set(normalized).size !== normalized.length) {
    return { ok: false, error: 'Tem opção repetida aí, os carecas vão ficar confusos!' };
  }
  return { ok: true, options };
}

export function validateQuestion(question) {
  const text = String(question ?? '').trim();
  if (text.length < LIMITS.questionMin || text.length > LIMITS.questionMax) {
    return { ok: false, error: `A pergunta precisa ter de ${LIMITS.questionMin} a ${LIMITS.questionMax} caracteres.` };
  }
  return { ok: true, question: text };
}

export function createPoll(state, { question, options, createdBy, channelId, closeInMinutes = null, now = new Date() }) {
  const q = validateQuestion(question);
  if (!q.ok) return q;

  const parsed = Array.isArray(options) ? { ok: true, options } : parseOptions(options);
  if (!parsed.ok) return parsed;

  if (closeInMinutes != null) {
    const valid = Number.isInteger(closeInMinutes)
      && closeInMinutes >= LIMITS.closeMinutesMin
      && closeInMinutes <= LIMITS.closeMinutesMax;
    if (!valid) {
      return { ok: false, error: `O tempo pra fechar tem que ficar entre ${LIMITS.closeMinutesMin} e ${LIMITS.closeMinutesMax} minutos.` };
    }
  }

  const id = state.nextId;
  state.nextId += 1;

  const poll = {
    id,
    question: q.question,
    options: parsed.options,
    status: 'open',
    createdAt: now.toISOString(),
    createdBy,
    closesAt: closeInMinutes != null ? new Date(now.getTime() + closeInMinutes * 60_000).toISOString() : null,
    monthKey: monthKey(now),
    channelId,
    messageId: null,
    votes: {},
    correctOption: null,
    resolvedAt: null,
  };
  state.polls[String(id)] = poll;
  return { ok: true, poll };
}

export function isExpired(poll, now = new Date()) {
  return poll.closesAt != null && new Date(poll.closesAt).getTime() <= now.getTime();
}

export function getPoll(state, id) {
  return state.polls[String(id)] ?? null;
}

export function findDefaultPoll(state, statuses) {
  const candidates = Object.values(state.polls).filter((p) => statuses.includes(p.status));
  if (candidates.length === 0) return null;
  return candidates.reduce((latest, p) => (p.id > latest.id ? p : latest));
}

export function castVote(poll, userId, optionIndex, now = new Date()) {
  if (poll.status !== 'open' || isExpired(poll, now)) {
    return { ok: false, reason: 'closed' };
  }
  if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= poll.options.length) {
    return { ok: false, reason: 'invalid-option' };
  }
  const previous = poll.votes[userId];
  poll.votes[userId] = optionIndex;
  return { ok: true, changed: previous !== undefined && previous !== optionIndex, previous };
}

export function closePoll(poll) {
  if (poll.status !== 'open') return { ok: false, reason: `not-open:${poll.status}` };
  poll.status = 'closed';
  return { ok: true };
}

export function cancelPoll(poll) {
  if (poll.status !== 'open' && poll.status !== 'closed') {
    return { ok: false, reason: `not-cancellable:${poll.status}` };
  }
  poll.status = 'cancelled';
  return { ok: true };
}

export function resolvePoll(state, poll, optionIndex, now = new Date()) {
  if (poll.status === 'resolved' || poll.status === 'cancelled') {
    return { ok: false, reason: `already-${poll.status}` };
  }
  if (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= poll.options.length) {
    return { ok: false, reason: 'invalid-option' };
  }

  poll.status = 'resolved';
  poll.correctOption = optionIndex;
  poll.resolvedAt = now.toISOString();

  const winners = Object.entries(poll.votes)
    .filter(([, choice]) => choice === optionIndex)
    .map(([userId]) => userId);

  const month = (state.points[poll.monthKey] ??= {});
  for (const userId of winners) {
    const entry = month[userId];
    if (entry) {
      entry.points += 1;
    } else {
      month[userId] = { points: 1, firstPointAt: poll.resolvedAt };
    }
  }

  return { ok: true, winners };
}

export function countVotes(poll) {
  const counts = poll.options.map(() => 0);
  for (const choice of Object.values(poll.votes)) {
    if (counts[choice] !== undefined) counts[choice] += 1;
  }
  return counts;
}

export function buildRanking(state, key) {
  const month = state.points[key] ?? {};
  return Object.entries(month)
    .map(([userId, { points, firstPointAt }]) => ({ userId, points, firstPointAt }))
    .sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      const ta = new Date(a.firstPointAt).getTime();
      const tb = new Date(b.firstPointAt).getTime();
      if (ta !== tb) return ta - tb;
      return a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0;
    })
    .map((entry, i) => ({ ...entry, position: i + 1 }));
}

export function findInRanking(ranking, userId) {
  return ranking.find((r) => r.userId === userId) ?? null;
}

export function monthToAnnounce(state, previousKey) {
  if (state.announcedMonths.includes(previousKey)) return null;
  const pending = Object.values(state.polls).some(
    (p) => p.monthKey === previousKey && (p.status === 'open' || p.status === 'closed'),
  );
  if (pending) return null;
  const ranking = buildRanking(state, previousKey);
  return { monthKey: previousKey, ranking, champion: ranking[0] ?? null };
}

export function markAnnounced(state, key) {
  if (!state.announcedMonths.includes(key)) state.announcedMonths.push(key);
}
