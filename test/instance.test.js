import test from 'node:test';
import assert from 'node:assert/strict';
import { decideStartup, parsePid, shouldRemovePidFile, isProcessAlive } from '../src/instance.js';

test('parsePid aceita números e rejeita lixo', () => {
  assert.equal(parsePid('1234'), 1234);
  assert.equal(parsePid(' 1234\r\n'), 1234);
  for (const bad of ['', 'abc', '12x', '-5', '0', null, undefined, '1.5']) {
    assert.equal(parsePid(bad), null);
  }
});

test('decideStartup: sem arquivo ou conteúdo inválido roda', () => {
  const alive = () => true;
  assert.deepEqual(decideStartup(null, 10, alive), { action: 'run' });
  assert.deepEqual(decideStartup('lixo', 10, alive), { action: 'run' });
});

test('decideStartup: PID de outro processo vivo fecha', () => {
  assert.deepEqual(decideStartup('99', 10, () => true), { action: 'exit', pid: 99 });
});

test('decideStartup: PID morto ou o próprio PID roda', () => {
  assert.deepEqual(decideStartup('99', 10, () => false), { action: 'run' });
  assert.deepEqual(decideStartup('10', 10, () => true), { action: 'run' });
});

test('shouldRemovePidFile só para o próprio PID', () => {
  assert.equal(shouldRemovePidFile('10', 10), true);
  assert.equal(shouldRemovePidFile('11', 10), false);
  assert.equal(shouldRemovePidFile('', 10), false);
});

test('isProcessAlive: processo atual vivo, PID absurdo não', () => {
  assert.equal(isProcessAlive(process.pid), true);
  assert.equal(isProcessAlive(2 ** 22 + 12345), false);
});
