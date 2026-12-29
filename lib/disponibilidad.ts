import type { Pool, PoolClient } from "pg";
import { pool, query } from "@/lib/db";
import { negocio } from "@/lib/negocio";

export type Slot = { inicio: string; hora: string; local: number | null }; // local: el de la franja (NULL sin locales)

// Los turnos web que no se pagaron a tiempo pasan a "vencido" y liberan el horario.
// Se corre antes de mostrar o reservar horarios, así no hace falta un proceso aparte.
export async function vencerPendientes(db: Pool | PoolClient = pool) {
  await db.query(`UPDATE turnos SET estado = 'vencido' WHERE estado = 'pendiente' AND vence_en < now()`);
}

// Un turno ocupa su horario mientras está pendiente, confirmado o ya atendido ("completado": marcar que el
// cliente llegó no acorta el turno, sigue ocupando al profesional hasta el fin programado). Cancelado, vencido
// y ausente no ocupan: liberan el horario.
export const ESTADOS_OCUPAN = ["pendiente", "confirmado", "completado"] as const;

// El tiempo entre turnos vigente (ajustes.margen_min), para la reserva del cliente.
export async function margenMinutos(db: Pool | PoolClient = pool): Promise<number> {
  const { rows } = await db.query<{ margen_min: number }>(`SELECT margen_min FROM ajustes WHERE id = 1`);
  return rows[0]?.margen_min ?? 0;
}

// Devuelve los horarios libres de un profesional para un servicio en una fecha.
// Todo el cálculo lo hace Postgres: genera candidatos cada `intervalo` minutos dentro de las franjas de atención
// (las de un local, si se pide) y descarta los que pisan un turno activo o un bloqueo. Para el cliente, cada turno
// ocupa además el tiempo entre turnos (ajustes.margen_min) antes y después: así el turno nuevo no se alarga y no se
// pierde el último horario del día. Los turnos de cualquier local cuentan: el profesional no puede estar en dos.
const SQL = `
WITH params AS (
  SELECT $1::int AS prof, $2::int AS serv, $3::date AS fecha,
         -- un servicio dado de baja ya no se reserva, pero un turno existente igual se puede reprogramar
         (SELECT duracion_min FROM servicios WHERE id = $2 AND (activo OR $4::uuid IS NOT NULL)) AS dur,
         $4::uuid AS excluir, -- al reprogramar, el propio turno no cuenta como ocupado
         make_interval(mins => $5::int) AS paso,
         $6::int AS local, -- NULL = todas las franjas del día
         make_interval(mins => CASE WHEN $7::boolean
                                    THEN COALESCE((SELECT margen_min FROM ajustes WHERE id = 1), 0) ELSE 0 END) AS margen
),
franjas AS (
  SELECT (p.fecha + h.hora_inicio) AT TIME ZONE 'America/Argentina/Buenos_Aires' AS ini,
         (p.fecha + h.hora_fin)    AT TIME ZONE 'America/Argentina/Buenos_Aires' AS fin,
         h.local_id, p.dur, p.paso
  FROM params p
  JOIN horarios h ON h.profesional_id = p.prof
                 AND h.dia_semana = EXTRACT(DOW FROM p.fecha)
                 AND (p.local IS NULL OR h.local_id = p.local)
  WHERE EXISTS (SELECT 1 FROM profesional_servicios ps
                WHERE ps.profesional_id = p.prof AND ps.servicio_id = p.serv)
),
candidatos AS (
  SELECT gs AS inicio, gs + make_interval(mins => f.dur) AS fin, f.local_id
  FROM franjas f,
       generate_series(f.ini, f.fin - make_interval(mins => f.dur), f.paso) AS gs
)
SELECT c.inicio, c.local_id,
       to_char(c.inicio AT TIME ZONE 'America/Argentina/Buenos_Aires', 'HH24:MI') AS hora
FROM candidatos c, params p
WHERE c.inicio > now() + interval '30 minutes'
  AND NOT EXISTS (
    SELECT 1 FROM turnos t
    WHERE t.profesional_id = p.prof
      AND t.estado IN ('pendiente', 'confirmado', 'completado')
      AND t.token IS DISTINCT FROM p.excluir
      AND tstzrange(t.inicio - p.margen, t.fin + p.margen, '[)') && tstzrange(c.inicio, c.fin, '[)'))
  AND NOT EXISTS (
    SELECT 1 FROM bloqueos b
    WHERE (b.profesional_id = p.prof OR b.profesional_id IS NULL)
      AND tstzrange(b.inicio, b.fin, '[)') && tstzrange(c.inicio, c.fin, '[)'))
ORDER BY c.inicio;
`;

export type OpcionesDisponibilidad = {
  excluirTurno?: string | null; // token de un turno que se está reprogramando: su propio horario no figura ocupado
  // El cliente (reserva y elegir otro horario): horarios cada `reserva.intervaloMinutos` del config y con el tiempo
  // entre turnos. Si no, el panel: cada 15 minutos y sin margen (el negocio puede cargar turnos pegados).
  paraCliente?: boolean;
  local?: number | null; // solo las franjas de ese local
};

export async function obtenerDisponibilidad(
  profesionalId: number,
  servicioId: number,
  fecha: string, // "YYYY-MM-DD"
  { excluirTurno = null, paraCliente = false, local = null }: OpcionesDisponibilidad = {}
): Promise<Slot[]> {
  const rows = await query<{ inicio: Date; hora: string; local_id: number | null }>(SQL, [
    profesionalId,
    servicioId,
    fecha,
    excluirTurno,
    paraCliente ? negocio().reserva.intervaloMinutos : 15,
    local,
    paraCliente,
  ]);
  return rows.map((r) => ({ inicio: r.inicio.toISOString(), hora: r.hora, local: r.local_id }));
}

export type SlotConProfesionales = Slot & { profesionales: number[] };

// "El primero disponible": junta los horarios de todos los profesionales
// que hacen el servicio y recuerda quién está libre en cada horario.
export async function obtenerDisponibilidadCualquiera(
  servicioId: number,
  fecha: string,
  opciones: OpcionesDisponibilidad = {}
): Promise<SlotConProfesionales[]> {
  const profesionales = await query<{ id: number }>(
    `SELECT p.id
       FROM profesionales p
       JOIN profesional_servicios ps ON ps.profesional_id = p.id
      WHERE ps.servicio_id = $1 AND p.activo
      ORDER BY p.id`,
    [servicioId]
  );

  const porHorario = new Map<string, SlotConProfesionales>();
  for (const { id } of profesionales) {
    const slots = await obtenerDisponibilidad(id, servicioId, fecha, opciones);
    for (const s of slots) {
      const existente = porHorario.get(s.inicio);
      if (existente) existente.profesionales.push(id);
      else porHorario.set(s.inicio, { ...s, profesionales: [id] });
    }
  }
  return [...porHorario.values()].sort((a, b) => a.inicio.localeCompare(b.inicio));
}

// El local de un turno sale del horario del profesional ese día: la franja donde cae el turno o, si se cargó fuera
// de horario desde el panel, la primera franja del día. NULL si ese día no tiene horario o el negocio no usa locales.
// Devuelve un pedazo de SQL para usar dentro de un INSERT o UPDATE; `prof` e `inicio` son sus parámetros ($n).
export function localDelHorario(prof: string, inicio: string) {
  const hora = `(${inicio}::timestamptz AT TIME ZONE 'America/Argentina/Buenos_Aires')`;
  return `(SELECT h.local_id FROM horarios h
            WHERE h.profesional_id = ${prof}::int AND h.dia_semana = EXTRACT(DOW FROM ${hora})
            ORDER BY (${hora}::time >= h.hora_inicio AND ${hora}::time < h.hora_fin) DESC, h.hora_inicio
            LIMIT 1)`;
}
