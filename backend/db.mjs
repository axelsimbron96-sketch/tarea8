import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const calendario = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Lima', dateStyle: 'short', timeStyle: 'medium'
});

export function reloj() {
  const [fecha, hora] = calendario.format(new Date()).split(' ');
  return { fecha, hora };
}

const nombre = process.env.ELECCIONES_DB ?? 'elecciones.sqlite';
const ruta = nombre === ':memory:' ? nombre : resolve(fileURLToPath(new URL('.', import.meta.url)), nombre);
export const db = new DatabaseSync(ruta);
db.exec('PRAGMA busy_timeout = 5000');

export function transaccion(operacion) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const resultado = operacion();
    db.exec('COMMIT');
    return resultado;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
