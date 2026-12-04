import { db, reloj, transaccion } from './db.mjs';

if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'inicializacion'").get()) {
  console.error('Ejecuta npm run db:migrate antes de cargar las semillas.');
  db.close();
  process.exit(1);
}

const insertadas = transaccion(() => {
  if (db.prepare('SELECT id FROM inicializacion WHERE id = 1').get()) return false;

  const trabajador = db.prepare('INSERT INTO personas (dni, apellidos, nombres, genero, fechanacimiento, tipocontrato) VALUES (?, ?, ?, ?, ?, ?)');
  const nombres = ['Jhon Edward', 'Lucía', 'Miguel', 'Roxana', 'Luis', 'Daniela', 'Javier', 'Valeria', 'Andrés', 'Camila'];
  const apellidos = ['Francia Minaya', 'Vega Rojas', 'Pérez Silva', 'Tasayco León', 'Atuncar Ruiz', 'Torres Arias', 'Reyes Díaz', 'Campos Soto', 'Flores Paz', 'Mendoza Ríos'];
  const segundos = ['Mendoza', 'Vargas'];
  for (let i = 0; i < 30; i++) {
    const indice = i % 10;
    const apellido = i < 10 ? apellidos[indice] : apellidos[indice].split(' ')[0] + ' ' + segundos[Math.floor(i / 10) - 1];
    trabajador.run(String(77885500 + i), apellido, nombres[indice], indice % 2 ? 'Femenino' : 'Masculino',
      (1986 + i % 17) + '-05-14', i % 3 ? 'directo' : 'tercero');
  }

  const { fecha } = reloj();
  const anio = Number(fecha.slice(0, 4));
  const proceso = db.prepare('INSERT INTO procesos (nombre, objetivo, periodo, fecha, inicio, fin) VALUES (?, ?, ?, ?, ?, ?)');
  proceso.run('Comité de Deportes', 'Elegir al equipo que coordinará las actividades deportivas del semestre.', String(anio + 1) + '-I', fecha, '00:00', '23:59:59');
  proceso.run('Comité de Bienestar', 'Elegir representantes para las iniciativas de bienestar laboral.', String(anio) + '-II', (anio - 1) + '-12-01', '08:00', '16:00');
  proceso.run('Comité de Cultura', 'Elegir al equipo que organizará las actividades culturales.', String(anio + 1) + '-I', (anio + 1) + '-02-15', '08:00', '16:00');

  const equipos = [
    ['Juan Pérez', 'Deporte para todos', ['Organizar torneos internos', 'Abrir talleres de iniciación', 'Habilitar préstamo de material']],
    ['Luis Atuncar', 'Entrenamos en equipo', ['Formar grupos de entrenamiento', 'Realizar caminatas mensuales', 'Coordinar pausas activas']],
    ['Roxana Tasayco', 'Más espacios para movernos', ['Ampliar horarios de práctica', 'Crear ligas mixtas', 'Consultar qué actividades prefiere el personal']],
    ['Lucía Vega', 'Bienestar que se comparte', ['Programar talleres de descanso', 'Organizar jornadas de integración', 'Publicar un calendario de actividades']],
    ['Miguel Pérez', 'Cuidándonos en equipo', ['Coordinar charlas de nutrición', 'Impulsar grupos de apoyo', 'Recoger sugerencias del personal']],
    ['Daniela Torres', 'Cultura cerca de ti', ['Organizar clubes de lectura', 'Convocar una muestra artística', 'Realizar talleres de escritura']],
    ['Javier Reyes', 'Talento que nos une', ['Crear un coro interno', 'Programar visitas culturales', 'Organizar una feria de talentos']]
  ];
  const candidato = db.prepare('INSERT INTO candidatos (proceso_id, nombre, slogan) VALUES (?, ?, ?)');
  const propuesta = db.prepare('INSERT INTO propuestas VALUES (?, ?, ?)');
  equipos.forEach(([nombre, slogan, propuestas], i) => {
    const { lastInsertRowid } = candidato.run(i < 3 ? 1 : i < 5 ? 2 : 3, nombre, slogan);
    propuestas.forEach((texto, orden) => propuesta.run(lastInsertRowid, orden + 1, texto));
  });
  const voto = db.prepare('INSERT INTO votos (proceso_id, persona_id, candidato_id) VALUES (?, ?, ?)');
  for (let i = 2; i <= 10; i++) voto.run(1, i, i < 6 ? 1 : i < 9 ? 2 : 3);
  for (let i = 1; i <= 18; i++) voto.run(2, i, i <= 11 ? 4 : 5);
  db.exec('INSERT INTO inicializacion VALUES (1)');
  return true;
});

db.close();
console.log(insertadas ? 'Semillas cargadas.' : 'Las semillas ya estaban cargadas.');
