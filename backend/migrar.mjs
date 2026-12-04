import { readFileSync } from 'node:fs';
import { db, transaccion } from './db.mjs';

try {
  const esquema = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');
  transaccion(() => db.exec(esquema));
  console.log('Migraci?n aplicada.');
} finally {
  db.close();
}
