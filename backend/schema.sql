CREATE TABLE IF NOT EXISTS personas (
  id INTEGER PRIMARY KEY,
  dni TEXT NOT NULL UNIQUE CHECK (length(dni) = 8 AND dni NOT GLOB '*[^0-9]*'),
  apellidos TEXT NOT NULL,
  nombres TEXT NOT NULL,
  genero TEXT NOT NULL CHECK (genero IN ('Femenino', 'Masculino', 'Otro', 'Prefiero no indicar')),
  fechanacimiento TEXT NOT NULL,
  tipocontrato TEXT NOT NULL CHECK (tipocontrato IN ('directo', 'tercero'))
) STRICT;

CREATE TABLE IF NOT EXISTS procesos (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  objetivo TEXT NOT NULL,
  periodo TEXT NOT NULL,
  fecha TEXT NOT NULL,
  inicio TEXT NOT NULL,
  fin TEXT NOT NULL CHECK (inicio < fin),
  creado_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE IF NOT EXISTS candidatos (
  id INTEGER PRIMARY KEY,
  proceso_id INTEGER NOT NULL REFERENCES procesos(id),
  nombre TEXT NOT NULL,
  slogan TEXT NOT NULL COLLATE NOCASE,
  UNIQUE (proceso_id, slogan),
  UNIQUE (proceso_id, id)
) STRICT;

CREATE TRIGGER IF NOT EXISTS limite_candidatos
BEFORE INSERT ON candidatos
WHEN (SELECT COUNT(*) FROM candidatos WHERE proceso_id = NEW.proceso_id) >= 5
BEGIN
  SELECT RAISE(ABORT, 'El proceso admite hasta cinco candidatos');
END;

CREATE TABLE IF NOT EXISTS propuestas (
  candidato_id INTEGER NOT NULL REFERENCES candidatos(id),
  orden INTEGER NOT NULL,
  texto TEXT NOT NULL,
  PRIMARY KEY (candidato_id, orden)
) STRICT;

CREATE TABLE IF NOT EXISTS votos (
  proceso_id INTEGER NOT NULL,
  persona_id INTEGER NOT NULL REFERENCES personas(id),
  candidato_id INTEGER NOT NULL,
  emitido_en TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (proceso_id, persona_id),
  FOREIGN KEY (proceso_id, candidato_id) REFERENCES candidatos(proceso_id, id)
) STRICT;

CREATE INDEX IF NOT EXISTS votos_resultados ON votos(proceso_id, candidato_id);
CREATE INDEX IF NOT EXISTS votos_persona ON votos(persona_id);

CREATE TABLE IF NOT EXISTS inicializacion (id INTEGER PRIMARY KEY);
