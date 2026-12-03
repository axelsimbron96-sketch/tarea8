import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

dotenv.config({
  path: fileURLToPath(new URL('./.env', import.meta.url))
});

const conexion = await mysql.createConnection({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME
});

try {
  const [filas] = await conexion.query(
    'SELECT COUNT(*) AS total FROM personas'
  );
  console.log('Conexión correcta. Personas registradas:', filas[0].total);
} finally {
  await conexion.end();
}