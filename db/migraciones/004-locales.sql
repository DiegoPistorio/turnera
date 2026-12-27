-- ============================================
-- Turnera - Migración 004: locales y tiempo entre turnos
-- ============================================
-- locales: dónde atiende el negocio (nombre, dirección). Con uno o ningún local activo, la reserva se ve como antes.
-- horarios.local_id: en qué local atiende el profesional esa franja (NULL = el negocio no usa locales).
-- turnos.local_id: el local del turno, sacado del horario de ese día al reservarlo o moverlo.
-- ajustes: una sola fila con los ajustes del negocio que se cambian desde el panel. margen_min es el tiempo
--   entre turnos (0 = sin pausa, como hasta ahora).
-- Todo arranca vacío o en 0: las instalaciones existentes siguen funcionando igual.
--
-- Se puede correr más de una vez sin romper nada (todo es IF NOT EXISTS / ON CONFLICT).
-- Producción: subir este archivo por "Import Backup" en Coolify.
-- Local:      docker exec -i turnera-db psql -U turnera -d turnera -v ON_ERROR_STOP=1 < db/migraciones/004-locales.sql

CREATE TABLE IF NOT EXISTS locales (
  id        SERIAL PRIMARY KEY,
  nombre    TEXT NOT NULL,              -- el barrio o el nombre del local (ej. "Villa Ballester")
  direccion TEXT NOT NULL DEFAULT '',   -- puede ir vacía
  activo    BOOLEAN NOT NULL DEFAULT true
);

ALTER TABLE horarios
  ADD COLUMN IF NOT EXISTS local_id INT REFERENCES locales(id);

ALTER TABLE turnos
  ADD COLUMN IF NOT EXISTS local_id INT REFERENCES locales(id);

CREATE TABLE IF NOT EXISTS ajustes (
  id         SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  margen_min INT NOT NULL DEFAULT 0 CHECK (margen_min IN (0, 10, 15, 30))
);

INSERT INTO ajustes (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
