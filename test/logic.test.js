import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRanking, cancelPoll, castVote, closePoll, createPoll, emptyState, findDefaultPoll,
  isExpired, markAnnounced, monthToAnnounce, parseOptions, resolvePoll,
} from '../src/logic.js';
import { formatMonthPt, monthKey, parseMonthInput, previousMonthKey } from '../src/time.js';

const T0 = new Date('2026-12-10T20:00:00Z');

function newPoll(state, overrides = {}) {
  const result = createPoll(state, {
    question: 'O Edu morre nos primeiros 10 minutos?',
    options: 'Sim; Não',
    createdBy: 'staff',
    channelId: 'c1',
    now: T0,
    ...overrides,
  });
  assert.equal(result.ok, true, result.error);
  return result.poll;
}

test('votar e trocar o voto', () => {
  const poll = newPoll(emptyState());
  assert.deepEqual(castVote(poll, 'u1', 0, T0), { ok: true, changed: false, previous: undefined });
  const swap = castVote(poll, 'u1', 1, T0);
  assert.equal(swap.ok, true);
  assert.equal(swap.changed, true);
  assert.equal(poll.votes.u1, 1);
  assert.equal(Object.keys(poll.votes).length, 1);
});

test('voto em opção inexistente é rejeitado', () => {
  const poll = newPoll(emptyState());
  assert.equal(castVote(poll, 'u1', 5, T0).ok, false);
  assert.equal(castVote(poll, 'u1', -1, T0).ok, false);
});

test('voto em enquete fechada é rejeitado', () => {
  const poll = newPoll(emptyState());
  castVote(poll, 'u1', 0, T0);
  assert.equal(closePoll(poll).ok, true);
  const late = castVote(poll, 'u2', 1, T0);
  assert.deepEqual(late, { ok: false, reason: 'closed' });
  assert.equal(poll.votes.u2, undefined);
});

test('voto depois do closesAt é rejeitado mesmo com status open', () => {
  const poll = newPoll(emptyState(), { closeInMinutes: 10 });
  assert.equal(isExpired(poll, new Date(T0.getTime() + 11 * 60_000)), true);
  const late = castVote(poll, 'u1', 0, new Date(T0.getTime() + 11 * 60_000));
  assert.equal(late.ok, false);
  assert.equal(castVote(poll, 'u1', 0, new Date(T0.getTime() + 5 * 60_000)).ok, true);
});

test('apuração dá ponto só a quem acertou, no monthKey da enquete', () => {
  const state = emptyState();
  const poll = newPoll(state);
  castVote(poll, 'a', 0, T0);
  castVote(poll, 'b', 1, T0);
  castVote(poll, 'c', 0, T0);

  const resolvedAt = new Date('2027-01-01T05:00:00Z');
  const result = resolvePoll(state, poll, 0, resolvedAt);

  assert.equal(result.ok, true);
  assert.deepEqual(result.winners.sort(), ['a', 'c']);
  assert.equal(poll.status, 'resolved');
  assert.equal(poll.correctOption, 0);
  assert.equal(state.points['2026-12'].a.points, 1);
  assert.equal(state.points['2026-12'].c.points, 1);
  assert.equal(state.points['2026-12'].b, undefined);
  assert.equal(state.points['2027-01'], undefined);
});

test('pontos acumulam entre enquetes e firstPointAt guarda o primeiro', () => {
  const state = emptyState();
  const first = newPoll(state);
  const second = newPoll(state);
  castVote(first, 'a', 0, T0);
  castVote(second, 'a', 0, T0);
  resolvePoll(state, first, 0, new Date('2026-12-10T21:00:00Z'));
  resolvePoll(state, second, 0, new Date('2026-12-11T21:00:00Z'));
  assert.equal(state.points['2026-12'].a.points, 2);
  assert.equal(state.points['2026-12'].a.firstPointAt, '2026-12-10T21:00:00.000Z');
});

test('enquete cancelada não dá ponto e não pode ser resolvida', () => {
  const state = emptyState();
  const poll = newPoll(state);
  castVote(poll, 'a', 0, T0);
  assert.equal(cancelPoll(poll).ok, true);
  const result = resolvePoll(state, poll, 0, T0);
  assert.deepEqual(result, { ok: false, reason: 'already-cancelled' });
  assert.deepEqual(state.points, {});
});

test('resolver duas vezes é rejeitado e não duplica pontos', () => {
  const state = emptyState();
  const poll = newPoll(state);
  castVote(poll, 'a', 0, T0);
  assert.equal(resolvePoll(state, poll, 0, T0).ok, true);
  assert.deepEqual(resolvePoll(state, poll, 0, T0), { ok: false, reason: 'already-resolved' });
  assert.equal(state.points['2026-12'].a.points, 1);
});

test('resolver com opção inválida é rejeitado sem mudar o estado', () => {
  const state = emptyState();
  const poll = newPoll(state);
  assert.deepEqual(resolvePoll(state, poll, 7, T0), { ok: false, reason: 'invalid-option' });
  assert.equal(poll.status, 'open');
});

test('resolver enquete aberta fecha e apura direto', () => {
  const state = emptyState();
  const poll = newPoll(state);
  assert.equal(resolvePoll(state, poll, 1, T0).ok, true);
  assert.equal(poll.status, 'resolved');
});

test('cancelar enquete já resolvida é rejeitado', () => {
  const state = emptyState();
  const poll = newPoll(state);
  resolvePoll(state, poll, 0, T0);
  assert.equal(cancelPoll(poll).ok, false);
});

test('ranking ordena por pontos e desempata por firstPointAt, depois userId', () => {
  const state = emptyState();
  state.points['2026-12'] = {
    zed: { points: 3, firstPointAt: '2026-12-05T10:00:00.000Z' },
    ana: { points: 3, firstPointAt: '2026-12-02T10:00:00.000Z' },
    bob: { points: 5, firstPointAt: '2026-12-09T10:00:00.000Z' },
    cid: { points: 1, firstPointAt: '2026-12-01T10:00:00.000Z' },
    abe: { points: 1, firstPointAt: '2026-12-01T10:00:00.000Z' },
  };
  const ranking = buildRanking(state, '2026-12');
  assert.deepEqual(ranking.map((r) => r.userId), ['bob', 'ana', 'zed', 'abe', 'cid']);
  assert.deepEqual(ranking.map((r) => r.position), [1, 2, 3, 4, 5]);
  assert.deepEqual(buildRanking(state, '2026-11'), []);
});

test('parse de opções: separador ;, espaços e vazios ignorados', () => {
  const result = parseOptions('  Sim ;Não;; Talvez  ');
  assert.deepEqual(result, { ok: true, options: ['Sim', 'Não', 'Talvez'] });
});

test('parse de opções: limites de 2 a 5', () => {
  assert.equal(parseOptions('Só uma').ok, false);
  assert.equal(parseOptions('').ok, false);
  assert.equal(parseOptions('a;b;c;d;e').ok, true);
  assert.equal(parseOptions('a;b;c;d;e;f').ok, false);
});

test('parse de opções: tamanho máximo e duplicadas', () => {
  assert.equal(parseOptions(`${'x'.repeat(80)};b`).ok, true);
  assert.equal(parseOptions(`${'x'.repeat(81)};b`).ok, false);
  assert.equal(parseOptions('Sim; sim').ok, false);
  assert.equal(parseOptions('Muito  bom; muito bom').ok, false);
});

test('criação valida pergunta e tempo para fechar', () => {
  const state = emptyState();
  const base = { options: 'a;b', createdBy: 's', channelId: 'c', now: T0 };
  assert.equal(createPoll(state, { ...base, question: 'oi' }).ok, false);
  assert.equal(createPoll(state, { ...base, question: 'x'.repeat(201) }).ok, false);
  assert.equal(createPoll(state, { ...base, question: 'Pergunta válida', closeInMinutes: 0 }).ok, false);
  assert.equal(createPoll(state, { ...base, question: 'Pergunta válida', closeInMinutes: 721 }).ok, false);
  assert.equal(state.nextId, 1);
  const ok = createPoll(state, { ...base, question: 'Pergunta válida', closeInMinutes: 30 });
  assert.equal(ok.ok, true);
  assert.equal(ok.poll.id, 1);
  assert.equal(ok.poll.closesAt, '2026-12-10T20:30:00.000Z');
  assert.equal(state.nextId, 2);
});

test('enquete padrão é a mais recente entre os status pedidos', () => {
  const state = emptyState();
  const p1 = newPoll(state);
  const p2 = newPoll(state);
  const p3 = newPoll(state);
  closePoll(p3);
  assert.equal(findDefaultPoll(state, ['open']).id, p2.id);
  assert.equal(findDefaultPoll(state, ['open', 'closed']).id, p3.id);
  cancelPoll(p1);
  assert.equal(findDefaultPoll(state, ['resolved']), null);
});

test('monthKey respeita o fuso de São Paulo', () => {
  assert.equal(monthKey(new Date('2027-01-01T02:00:00Z')), '2026-12');
  assert.equal(monthKey(new Date('2027-01-01T03:00:00Z')), '2027-01');
  assert.equal(monthKey(new Date('2026-12-15T12:00:00Z')), '2026-12');
});

test('previousMonthKey na virada de ano e formatMonthPt', () => {
  assert.equal(previousMonthKey('2027-01'), '2026-12');
  assert.equal(previousMonthKey('2026-12'), '2026-11');
  assert.equal(previousMonthKey('2026-03'), '2026-02');
  assert.equal(formatMonthPt('2026-12'), 'dezembro de 2026');
  assert.equal(formatMonthPt('2026-03'), 'março de 2026');
});

test('parseMonthInput aceita MM/AAAA e rejeita lixo', () => {
  assert.equal(parseMonthInput('12/2026'), '2026-12');
  assert.equal(parseMonthInput('3/2026'), '2026-03');
  assert.equal(parseMonthInput('13/2026'), null);
  assert.equal(parseMonthInput('dezembro'), null);
});

test('virada do mês: campeão é o 1º do ranking e só anuncia uma vez', () => {
  const state = emptyState();
  state.points['2026-12'] = {
    a: { points: 2, firstPointAt: '2026-12-03T00:00:00.000Z' },
    b: { points: 4, firstPointAt: '2026-12-04T00:00:00.000Z' },
  };
  const result = monthToAnnounce(state, '2026-12');
  assert.equal(result.champion.userId, 'b');
  markAnnounced(state, '2026-12');
  assert.equal(monthToAnnounce(state, '2026-12'), null);
});

test('virada do mês sem pontos: sem campeão', () => {
  const state = emptyState();
  const result = monthToAnnounce(state, '2026-11');
  assert.equal(result.champion, null);
});

test('não anuncia o mês enquanto houver palpite daquele mês sem resultado', () => {
  const state = emptyState();
  const { poll } = createPoll(state, {
    question: 'Pergunta de teste?', options: 'Sim;Não', createdBy: 'u0', channelId: 'c',
    now: new Date('2026-11-30T23:50:00-03:00'),
  });
  castVote(poll, 'u1', 0, new Date('2026-11-30T23:55:00-03:00'));
  assert.equal(monthToAnnounce(state, '2026-11'), null);
  resolvePoll(state, poll, 0, new Date('2026-12-01T00:30:00-03:00'));
  const result = monthToAnnounce(state, '2026-11');
  assert.equal(result.champion.userId, 'u1');
});
