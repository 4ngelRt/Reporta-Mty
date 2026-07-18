-- Esquema inicial de Reporta MTY (servidor de base de datos PostgreSQL)
-- Se ejecuta automáticamente la primera vez que el contenedor "db" levanta
-- (ver docker-entrypoint-initdb.d en docker-compose.yml).

CREATE TABLE IF NOT EXISTS usuarios (
    id            SERIAL PRIMARY KEY,
    nombre        VARCHAR(120) NOT NULL,
    email         VARCHAR(160) NOT NULL UNIQUE,
    rol           VARCHAR(20)  NOT NULL DEFAULT 'ciudadano' CHECK (rol IN ('ciudadano', 'admin')),
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS reportes (
    id             SERIAL PRIMARY KEY,
    titulo         VARCHAR(160) NOT NULL,
    descripcion    TEXT,
    categoria      VARCHAR(60)  NOT NULL,
    estado         VARCHAR(20)  NOT NULL DEFAULT 'pendiente'
                   CHECK (estado IN ('pendiente', 'en_proceso', 'resuelto', 'rechazado')),
    latitud        DOUBLE PRECISION,
    longitud       DOUBLE PRECISION,
    usuario_id     INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reportes_categoria ON reportes(categoria);
CREATE INDEX IF NOT EXISTS idx_reportes_estado ON reportes(estado);
CREATE INDEX IF NOT EXISTS idx_reportes_fecha ON reportes(fecha_creacion DESC);

-- Datos de ejemplo para poder probar la API y el dashboard de inmediato
INSERT INTO usuarios (nombre, email, rol) VALUES
    ('Admin Reporta MTY', 'admin@reportamty.com', 'admin'),
    ('Vecino San Pedro', 'vecino1@example.com', 'ciudadano')
ON CONFLICT (email) DO NOTHING;

INSERT INTO reportes (titulo, descripcion, categoria, estado, latitud, longitud, usuario_id) VALUES
    ('Bache en Av. Constitución', 'Bache grande cerca del cruce con Garza Sada', 'vialidad', 'pendiente', 25.6717, -100.3097, 2),
    ('Luminaria apagada', 'Poste sin luz desde hace una semana', 'alumbrado', 'en_proceso', 25.6866, -100.3161, 2),
    ('Fuga de agua', 'Fuga visible en la banqueta', 'agua', 'resuelto', 25.6500, -100.2900, 2)
ON CONFLICT DO NOTHING;
