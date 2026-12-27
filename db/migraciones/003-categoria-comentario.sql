-- ============================================
-- Turnera - Migración 003: categorías de servicios y comentario del cliente
-- ============================================
-- categoria: agrupa la lista de servicios en la reserva (opcional; sin categoría se ve como antes).
-- comentario: lo que el cliente le escribe al profesional al reservar (opcional, hasta 300 caracteres).
-- Las dos columnas arrancan vacías: las instalaciones existentes siguen funcionando igual.
--
-- Se puede correr más de una vez sin romper nada (todo es IF NOT EXISTS).
-- Producción: subir este archivo por "Import Backup" en Coolify.
-- Local:      docker exec -i turnera-db psql -U turnera -d turnera -v ON_ERROR_STOP=1 < db/migraciones/003-categoria-comentario.sql

ALTER TABLE servicios
  ADD COLUMN IF NOT EXISTS categoria TEXT;

ALTER TABLE turnos
  ADD COLUMN IF NOT EXISTS comentario TEXT CHECK (char_length(comentario) <= 300);
