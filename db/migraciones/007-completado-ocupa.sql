-- ============================================
-- Turnera - Migración 007: "Atendido" sigue ocupando el horario
-- ============================================
-- Antes, un turno marcado "completado" (el cliente llegó) dejaba de contar como ocupado: liberaba el horario
-- antes de tiempo, y la reserva web o un turno cargado a mano podían pisarlo. Ahora la restricción de
-- superposición también cuenta "completado": el profesional sigue ocupado hasta el fin programado del turno,
-- aunque ya lo haya atendido. Cancelado, vencido y ausente siguen sin ocupar.
--
-- Antes de tocar la restricción, revisa si hay turnos que ya se superponen (algo que hoy la base permite,
-- porque "completado" no contaba): si encuentra alguno, frena con un mensaje que los lista, sin tocar nada.
-- Si no pasa esa revisión, no se puede correr tal cual: hay que resolver esos turnos a mano primero.
--
-- Se puede correr más de una vez sin romper nada.
-- NO correr en ninguna base de producción: esto es solo para copias de prueba, mientras se verifica el arreglo.
-- Producción (cuando esté verificado): subir este archivo por "Import Backup" en Coolify.
-- Local:                                docker exec -i turnera-db psql -U turnera -d turnera -v ON_ERROR_STOP=1 < db/migraciones/007-completado-ocupa.sql

BEGIN;

DO $$
DECLARE
  conflictos TEXT;
BEGIN
  SELECT string_agg(format('turno #%s (%s a %s) con turno #%s (%s a %s), profesional #%s',
                            a.id, a.inicio, a.fin, b.id, b.inicio, b.fin, a.profesional_id), E'\n')
    INTO conflictos
    FROM turnos a
    JOIN turnos b ON b.profesional_id = a.profesional_id AND b.id > a.id
   WHERE a.estado IN ('pendiente', 'confirmado', 'completado')
     AND b.estado IN ('pendiente', 'confirmado', 'completado')
     AND tstzrange(a.inicio, a.fin, '[)') && tstzrange(b.inicio, b.fin, '[)');

  IF conflictos IS NOT NULL THEN
    RAISE EXCEPTION E'No se aplicó la migración 007: hay turnos superpuestos que la restricción nueva no permitiría.\nResolvelos a mano (cambiarles el horario o el estado) y volvé a correr la migración:\n%', conflictos;
  END IF;
END $$;

ALTER TABLE turnos DROP CONSTRAINT IF EXISTS turnos_sin_superposicion;
ALTER TABLE turnos ADD CONSTRAINT turnos_sin_superposicion EXCLUDE USING gist (
  profesional_id WITH =,
  tstzrange(inicio, fin, '[)') WITH &&
) WHERE (estado IN ('pendiente', 'confirmado', 'completado'));

COMMIT;
