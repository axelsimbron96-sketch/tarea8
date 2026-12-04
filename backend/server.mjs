import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { db, reloj, transaccion } from './db.mjs';

class ErrorSolicitud extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

function exigir(condicion, mensaje, status = 400) {
  if (!condicion) throw new ErrorSolicitud(status, mensaje);
}

function texto(valor, maximo = 150) {
  exigir(typeof valor === 'string' && valor.trim().length > 0 && valor.trim().length <= maximo, 'Completa los campos respetando su longitud máxima.');
  return valor.trim();
}

function fechaValida(fecha) {
  if (typeof fecha !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;
  const dia = new Date(fecha + 'T00:00:00Z');
  return Number.isFinite(+dia) && dia.toISOString().slice(0, 10) === fecha;
}

function dniValido(dni) {
  exigir(typeof dni === 'string' && /^\d{8}$/.test(dni), 'Ingresa un DNI de ocho dígitos.');
  return dni;
}

function datosPersona(datos) {
  const { genero, fechanacimiento, tipocontrato } = datos;
  exigir(['Femenino', 'Masculino', 'Otro', 'Prefiero no indicar'].includes(genero), 'Selecciona un género válido.');
  exigir(['directo', 'tercero'].includes(tipocontrato), 'Selecciona un tipo de contrato válido.');
  exigir(fechaValida(fechanacimiento) && fechanacimiento < reloj().fecha, 'Ingresa una fecha de nacimiento válida.');
  return [dniValido(datos.dni), texto(datos.apellidos, 100), texto(datos.nombres, 100), genero, fechanacimiento, tipocontrato];
}

function estado(proceso, ahora) {
  if (proceso.fecha > ahora.fecha || (proceso.fecha === ahora.fecha && ahora.hora < proceso.inicio)) return 'Programado';
  if (proceso.fecha < ahora.fecha || ahora.hora >= proceso.fin) return 'Cerrado';
  return 'Activo';
}

function procesos() {
  const ahora = reloj();
  return db.prepare('SELECT * FROM procesos ORDER BY fecha DESC, inicio DESC, id DESC').all()
    .map(proceso => ({ ...proceso, estado: estado(proceso, ahora) }));
}

function candidatos(id) {
  const propuestas = db.prepare('SELECT texto FROM propuestas WHERE candidato_id = ? ORDER BY orden');
  return db.prepare('SELECT id, nombre, slogan FROM candidatos WHERE proceso_id = ? ORDER BY id').all(id)
    .map(candidato => ({ ...candidato, propuestas: propuestas.all(candidato.id).map(fila => fila.texto) }));
}

function crearProceso(datos) {
  const { fecha, inicio, fin } = datos;
  const hora = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
  exigir(fechaValida(fecha) && typeof inicio === 'string' && typeof fin === 'string' &&
    hora.test(inicio) && hora.test(fin) && inicio < fin, 'Indica un día y un horario de apertura anterior al cierre.');
  exigir(Array.isArray(datos.candidatos) && datos.candidatos.length >= 1 && datos.candidatos.length <= 5, 'Registra de uno a cinco candidatos.');
  const equipos = datos.candidatos.map(equipo => {
    exigir(equipo && Array.isArray(equipo.propuestas) && equipo.propuestas.length >= 3, 'Cada candidato requiere al menos tres propuestas.');
    return { nombre: texto(equipo.nombre), slogan: texto(equipo.slogan), propuestas: equipo.propuestas.map(item => texto(item, 300)) };
  });
  exigir(new Set(equipos.map(equipo => equipo.slogan.toLowerCase())).size === equipos.length, 'Cada eslogan debe ser único dentro del proceso.');
  return transaccion(() => {
    const { lastInsertRowid: id } = db.prepare(
      'INSERT INTO procesos (nombre, objetivo, periodo, fecha, inicio, fin) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(texto(datos.nombre), texto(datos.objetivo, 600), texto(datos.periodo, 60), fecha, inicio, fin);
    const agregar = db.prepare('INSERT INTO candidatos (proceso_id, nombre, slogan) VALUES (?, ?, ?)');
    const propuesta = db.prepare('INSERT INTO propuestas VALUES (?, ?, ?)');
    for (const equipo of equipos) {
      const { lastInsertRowid } = agregar.run(id, equipo.nombre, equipo.slogan);
      equipo.propuestas.forEach((item, i) => propuesta.run(lastInsertRowid, i + 1, item));
    }
    return { id };
  });
}

function personaPorDni(dni) {
  const persona = db.prepare('SELECT id, nombres, apellidos FROM personas WHERE dni = ?').get(dniValido(dni));
  exigir(persona, 'El DNI no está registrado en el padrón.', 404);
  return persona;
}

async function leerJson(req) {
  let cuerpo = '';
  req.setEncoding('utf8');
  for await (const parte of req.iterator({ destroyOnReturn: false })) {
    cuerpo += parte;
    if (Buffer.byteLength(cuerpo) > 65536) {
      req.resume();
      throw new ErrorSolicitud(413, 'La solicitud es demasiado grande.');
    }
  }
  try {
    const datos = JSON.parse(cuerpo);
    if (datos && typeof datos === 'object' && !Array.isArray(datos)) return datos;
  } catch {
    // Se responde con el mismo error para JSON inválido.
  }
  throw new ErrorSolicitud(400, 'El cuerpo de la solicitud debe ser un objeto JSON.');
}

async function api(req, ruta) {
  const metodo = req.method;
  const trabajador = ruta.match(/^\/api\/trabajadores\/(\d+)$/);
  const detalle = ruta.match(/^\/api\/procesos\/(\d+)\/(equipos|resultados)$/);

  if (ruta === '/api/trabajadores' && metodo === 'GET') {
    return db.prepare('SELECT * FROM personas ORDER BY apellidos, nombres').all();
  }
  if (ruta === '/api/trabajadores' && metodo === 'POST') {
    const datos = datosPersona(await leerJson(req));
    const { lastInsertRowid: id } = db.prepare(
      'INSERT INTO personas (dni, apellidos, nombres, genero, fechanacimiento, tipocontrato) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(...datos);
    return { id };
  }
  if (trabajador && metodo === 'PUT') {
    const datos = datosPersona(await leerJson(req));
    const { changes } = db.prepare(
      'UPDATE personas SET dni = ?, apellidos = ?, nombres = ?, genero = ?, fechanacimiento = ?, tipocontrato = ? WHERE id = ?'
    ).run(...datos, Number(trabajador[1]));
    exigir(changes, 'El trabajador no existe.', 404);
    return { mensaje: 'Trabajador actualizado.' };
  }
  if (trabajador && metodo === 'DELETE') {
    return transaccion(() => {
      const id = Number(trabajador[1]);
      exigir(!db.prepare('SELECT 1 FROM votos WHERE persona_id = ?').get(id), 'El trabajador tiene votos registrados y debe conservarse en el padrón.', 409);
      exigir(db.prepare('DELETE FROM personas WHERE id = ?').run(id).changes, 'El trabajador no existe.', 404);
      return { mensaje: 'Trabajador eliminado.' };
    });
  }
  if (ruta === '/api/procesos' && metodo === 'GET') return procesos();
  if (ruta === '/api/procesos' && metodo === 'POST') return crearProceso(await leerJson(req));

  if (detalle && metodo === 'GET') {
    const proceso = procesos().find(item => item.id === Number(detalle[1]));
    exigir(proceso, 'El proceso no existe.', 404);
    if (detalle[2] === 'equipos') return { proceso, candidatos: candidatos(proceso.id) };
    const filas = db.prepare(`
      SELECT c.id, c.nombre, c.slogan, COUNT(v.persona_id) AS votos
      FROM candidatos c LEFT JOIN votos v ON v.proceso_id = c.proceso_id AND v.candidato_id = c.id
      WHERE c.proceso_id = ? GROUP BY c.id ORDER BY votos DESC, c.id
    `).all(proceso.id);
    const total = filas.reduce((suma, fila) => suma + fila.votos, 0);
    return { proceso, total, candidatos: filas.map(fila => ({
      ...fila, porcentaje: total ? fila.votos * 100 / total : 0
    })) };
  }

  if (ruta === '/api/sufragio/consultar' && metodo === 'POST') {
    const { dni } = await leerJson(req);
    const persona = personaPorDni(dni);
    const voto = db.prepare('SELECT 1 FROM votos WHERE proceso_id = ? AND persona_id = ?');
    const activos = procesos().filter(proceso => proceso.estado === 'Activo').map(proceso => {
      const sufrago = Boolean(voto.get(proceso.id, persona.id));
      return { ...proceso, sufrago, candidatos: sufrago ? [] : candidatos(proceso.id) };
    });
    return { nombre: persona.apellidos + ', ' + persona.nombres, procesos: activos };
  }
  if (ruta === '/api/sufragio/votar' && metodo === 'POST') {
    const { dni, procesoId, candidatoId } = await leerJson(req);
    exigir(Number.isSafeInteger(procesoId) && Number.isSafeInteger(candidatoId), 'Selecciona un candidato válido.');
    return transaccion(() => {
      const proceso = db.prepare('SELECT * FROM procesos WHERE id = ?').get(procesoId);
      exigir(proceso && estado(proceso, reloj()) === 'Activo', 'El proceso no está habilitado.', 409);
      const persona = personaPorDni(dni);
      exigir(db.prepare('SELECT 1 FROM candidatos WHERE id = ? AND proceso_id = ?').get(candidatoId, procesoId), 'El candidato no pertenece a este proceso.');
      const resultado = db.prepare(`
        INSERT INTO votos (proceso_id, persona_id, candidato_id) VALUES (?, ?, ?)
        ON CONFLICT (proceso_id, persona_id) DO NOTHING
      `).run(procesoId, persona.id, candidatoId);
      exigir(resultado.changes, 'Ya sufragaste en este proceso.', 409);
      return { mensaje: 'Voto registrado correctamente.' };
    });
  }
  throw new ErrorSolicitud(404, 'Ruta no encontrada.');
}

const archivos = new Map([
  ['/', ['index.html', 'text/html']],
  ['/app.js', ['app.js', 'text/javascript']],
  ['/styles.css', ['styles.css', 'text/css']]
]);

function json(res, status, datos) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(datos));
}

const server = createServer(async (req, res) => {
  const ruta = req.url.split('?')[0];
  try {
    const archivo = archivos.get(ruta);
    if (req.method === 'GET' && archivo) {
      const [nombre, tipo] = archivo;
      const contenido = await readFile(new URL('../frontend/' + nombre, import.meta.url));
      res.writeHead(200, { 'Content-Type': tipo + '; charset=utf-8' });
      return res.end(contenido);
    }
    const datos = await api(req, ruta);
    json(res, req.method === 'POST' && ['/api/trabajadores', '/api/procesos', '/api/sufragio/votar'].includes(ruta) ? 201 : 200, datos);
  } catch (error) {
    if (error instanceof ErrorSolicitud) return json(res, error.status, { mensaje: error.message });
    if (error.message.includes('UNIQUE constraint failed: personas.dni')) {
      return json(res, 409, { mensaje: 'Este DNI ya está registrado.' });
    }
    console.error(error);
    json(res, 500, { mensaje: 'Ocurrió un error al procesar la solicitud.' });
  }
});

if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'inicializacion'").get()) {
  console.error('La base requiere la migraci?n. Ejecuta npm --prefix backend run db:migrate desde la ra?z del proyecto.');
  db.close();
  process.exit(1);
}

const puerto = Number(process.env.PORT ?? 3000);
server.listen(puerto, '127.0.0.1', () => {
  console.log('Portal electoral en http://127.0.0.1:' + server.address().port);
});
