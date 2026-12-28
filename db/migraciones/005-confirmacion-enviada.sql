-- ============================================
-- Turnera - Migración 005: confirmación enviada por WhatsApp
-- ============================================
-- confirmacion_enviada: el horario del turno (inicio) cuando el negocio le mandó la confirmación por WhatsApp
--   desde la agenda. Si después el turno cambia de horario deja de coincidir y la agenda ya no la marca como
--   enviada. Arranca vacía: las instalaciones existentes siguen funcionando igual.
--
-- Se puede correr más de una vez sin romper nada (todo es IF NOT EXISTS).
-- Producción: subir este archivo por "Import Backup" en Coolify.
-- Local:      docker exec -i turnera-db psql -U turnera -d turnera -v ON_ERROR_STOP=1 < db/migraciones/005-confirmacion-enviada.sql

ALTER TABLE turnos
  ADD COLUMN IF NOT EXISTS confirmacion_enviada TIMESTAMPTZ;
