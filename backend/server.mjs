import { createServer } from 'node:http';
import { db } from './db.mjs';

const server = createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/api/trabajadores') {
    try {
      const [trabajadores] = await db.query(
        'SELECT id, dni, apellidos, nombres FROM personas ORDER BY apellidos, nombres'
      );

      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(trabajadores));
    } catch (error) {
      console.error(error.message);
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('No se pudo consultar la lista de trabajadores.');
    }
    return;
  }

  res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Portal electoral de GRUPOJAVAL');
});

server.listen(3000, '127.0.0.1', () => {
  console.log('Servidor iniciado en http://127.0.0.1:3000');
});