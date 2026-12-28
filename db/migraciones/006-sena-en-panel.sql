-- ============================================
-- Turnera - Migración 006: la seña se edita desde el panel
-- ============================================
-- ajustes.sena_activa / ajustes.sena_monto: "Pedir seña" y su monto, antes fijos en el config, ahora editables
--   desde el panel (Servicios y precios) en los negocios que lo permiten (config sena.editable).
--   Arrancan en false / 0: las instalaciones existentes siguen funcionando igual, porque los negocios con
--   sena.editable=false (por ahora, King Black) siguen leyendo la seña directo del config, sin tocar estas
--   columnas.
--
-- Se puede correr más de una vez sin romper nada (todo es IF NOT EXISTS).
-- Producción: subir este archivo por "Import Backup" en Coolify.
-- Local:      docker exec -i turnera-db psql -U turnera -d turnera -v ON_ERROR_STOP=1 < db/migraciones/006-sena-en-panel.sql

ALTER TABLE ajustes
  ADD COLUMN IF NOT EXISTS sena_activa BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS sena_monto  INT NOT NULL DEFAULT 0 CHECK (sena_monto >= 0);
