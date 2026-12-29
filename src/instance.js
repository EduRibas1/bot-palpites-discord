import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
export const PID_FILE = path.join(DATA_DIR, 'bot.pid');

// Lê o conteúdo do arquivo de PID e devolve um inteiro positivo, ou null.
export function parsePid(content) {
  if (typeof content !== 'string') return null;
  const text = content.trim();
  if (!/^\d+$/.test(text)) return null;
  const pid = Number(text);
  return Number.isSafeInteger(pid) && pid > 0 ? pid : null;
}

// Decide se esta cópia deve fechar: há outro processo vivo registrado no arquivo.
export function decideStartup(content, ownPid, isAlive) {
  const other = parsePid(content);
  if (other !== null && other !== ownPid && isAlive(other)) {
    return { action: 'exit', pid: other };
  }
  return { action: 'run' };
}

// Só apaga o arquivo se ele ainda pertencer a este processo.
export function shouldRemovePidFile(content, ownPid) {
  return parsePid(content) === ownPid;
}

export function isProcessAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
}

// Garante instância única. Devolve false se outra cópia já está rodando.
export function acquireInstanceLock({ file = PID_FILE, log = console.log, isAlive = isProcessAlive } = {}) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  let content = null;
  try {
    content = fs.readFileSync(file, 'utf8');
  } catch {
    content = null;
  }
  const decision = decideStartup(content, process.pid, isAlive);
  if (decision.action === 'exit') {
    log(`O bot já está ligado (PID ${decision.pid}), fechando esta cópia.`);
    return false;
  }
  fs.writeFileSync(file, String(process.pid), 'utf8');
  return true;
}

export function releaseInstanceLock(file = PID_FILE) {
  try {
    if (shouldRemovePidFile(fs.readFileSync(file, 'utf8'), process.pid)) fs.unlinkSync(file);
  } catch {
    // arquivo já não existe: nada a fazer
  }
}

// Registra a limpeza ao sair e o desligamento limpo por sinais.
export function registerShutdown(client, file = PID_FILE) {
  process.on('exit', () => releaseInstanceLock(file));
  const shutdown = () => {
    Promise.resolve()
      .then(() => client.destroy())
      .catch(() => {})
      .finally(() => process.exit(0));
  };
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGBREAK']) process.on(signal, shutdown);
}
