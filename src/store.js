import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { emptyState } from './logic.js';

const DATA_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');

export function createStore(file = path.join(DATA_DIR, 'palpites.json')) {
  let state = emptyState();
  let queue = Promise.resolve();

  async function load() {
    await fs.mkdir(path.dirname(file), { recursive: true });
    try {
      const raw = await fs.readFile(file, 'utf8');
      const parsed = JSON.parse(raw);
      state = { ...emptyState(), ...parsed };
    } catch (err) {
      if (err.code === 'ENOENT') {
        state = emptyState();
        await save();
      } else {
        throw new Error(`Não consegui ler ${file}: ${err.message}. Confere se o arquivo não está corrompido.`);
      }
    }
    return state;
  }

  function save() {
    const run = async () => {
      const tmp = `${file}.tmp`;
      await fs.writeFile(tmp, JSON.stringify(state, null, 2), 'utf8');
      await fs.rename(tmp, file);
    };
    queue = queue.then(run, run);
    return queue.catch((err) => {
      console.error('Falha ao salvar os dados:', err);
    });
  }

  return {
    load,
    save,
    get state() {
      return state;
    },
  };
}
