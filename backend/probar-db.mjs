import { db } from './db.mjs';

console.log(db.prepare(`
  SELECT (SELECT COUNT(*) FROM personas) AS personas,
         (SELECT COUNT(*) FROM procesos) AS procesos,
         (SELECT COUNT(*) FROM candidatos) AS candidatos
`).get());
db.close();
