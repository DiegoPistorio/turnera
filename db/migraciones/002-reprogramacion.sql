-- ============================================
-- Turnera - Migración 002: reprogramar un turno con confirmación del cliente
-- ============================================
-- Cuando el profesional no puede atender, el negocio propone otro horario. El turno se mueve
-- en el acto al horario propuesto (así nadie más lo toma) y el cliente, desde su link, acepta,
-- elige otro horario o cancela con devolución de la seña. Si no responde a tiempo, se cancela
-- solo y se devuelve la seña.
--
-- Se puede correr más de una vez sin romper nada (todo es IF NOT EXISTS).
-- Producción: subir este archivo por "Import Backup" en Coolify.
-- Local:      docker exec -i turnera-db psql -U turnera -d turnera -v ON_ERROR_STOP=1 < db/migraciones/002-reprogramacion.sql

ALTER TABLE turnos
  -- null = nunca se reprogramó; 'propuesta' = esperando respuesta del cliente; 'aceptada' = el cliente confirmó
  ADD COLUMN IF NOT EXISTS reprogramacion          TEXT CHECK (reprogramacion IN ('propuesta', 'aceptada')),
  ADD COLUMN IF NOT EXISTS inicio_anterior         TIMESTAMPTZ,   -- el horario que se tuvo que cambiar
  ADD COLUMN IF NOT EXISTS profesional_anterior_id INT REFERENCES profesionales(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS propuesta_vence_en      TIMESTAMPTZ,   -- hasta cuándo puede responder el cliente
  ADD COLUMN IF NOT EXISTS reprogramado_en         TIMESTAMPTZ;

-- Para encontrar rápido las propuestas sin respuesta
CREATE INDEX IF NOT EXISTS idx_turnos_propuestas ON turnos (propuesta_vence_en) WHERE reprogramacion = 'propuesta';
