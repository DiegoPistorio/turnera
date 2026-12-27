"use server";

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import bcrypt from "bcryptjs";
import { authOptions } from "@/lib/auth";
import { pool, query } from "@/lib/db";
import { ZONA_HORARIA } from "@/lib/zona-horaria";

export type Franja = { desde: string; hasta: string }; // "10:00"
export type DiaHorario = { local: number | null; franjas: Franja[] }; // local: null sin locales o sin elegir
export type Semana = (DiaHorario | null)[]; // 7 días, 0 = domingo ... 6 = sábado; null = no atiende

export type DatosProfesional = {
  id: number | null; // null = nuevo
  nombre: string;
  color: string;
  semana: Semana;
  servicios: number[];
  activo: boolean;
  acceso: boolean; // si tiene usuario para entrar al panel
  email: string;
  password: string; // vacío = no cambiar
};

async function soloAdmin() {
  const session = await getServerSession(authOptions);
  if (!session) return "Tu sesión venció. Volvé a ingresar.";
  if (session.user.rol === "profesional") return "Solo el administrador puede gestionar el equipo.";
  return null;
}

const NOMBRE_DIA = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

type FilasHorario = { dias: number[]; inicios: string[]; fines: string[]; locales: (number | null)[] };

// Revisa la semana del editor y la pasa a filas de la tabla horarios (una por franja). Las franjas de un día no se
// pueden pisar. Con más de un local activo, cada día que atiende tiene que tener el suyo; con uno solo, va ese; sin
// locales, ninguno (como siempre).
async function filasHorario(semana: Semana): Promise<{ error: string } | FilasHorario> {
  if (!Array.isArray(semana) || semana.length !== 7) return { error: "Revisá los horarios." };
  const activos = (await query<{ id: number }>(`SELECT id FROM locales WHERE activo ORDER BY id`)).map((l) => l.id);
  const filas: FilasHorario = { dias: [], inicios: [], fines: [], locales: [] };

  for (let n = 0; n < 7; n++) {
    const dia = semana[n];
    if (!dia) continue;
    const franjas = Array.isArray(dia.franjas) ? [...dia.franjas] : [];
    if (franjas.length === 0 || franjas.length > 4) return { error: `Revisá los horarios del ${NOMBRE_DIA[n]}.` };
    if (franjas.some((f) => !HORA.test(f.desde) || !HORA.test(f.hasta) || f.desde >= f.hasta)) {
      return { error: `El ${NOMBRE_DIA[n]}, cada horario tiene que terminar después de empezar.` };
    }
    franjas.sort((a, b) => a.desde.localeCompare(b.desde));
    if (franjas.some((f, i) => i > 0 && f.desde < franjas[i - 1].hasta)) {
      return { error: `El ${NOMBRE_DIA[n]}, los horarios se pisan.` };
    }

    let local: number | null = null;
    if (activos.length > 1) {
      if (dia.local === null || !activos.includes(dia.local)) return { error: `Elegí el local del ${NOMBRE_DIA[n]}.` };
      local = dia.local;
    } else if (activos.length === 1) {
      local = activos[0];
    }
    for (const f of franjas) {
      filas.dias.push(n);
      filas.inicios.push(f.desde);
      filas.fines.push(f.hasta);
      filas.locales.push(local);
    }
  }
  return filas;
}

export type TurnoAfectado = { id: number; cuando: string; cliente: string; servicio: string; motivo: string };

// Antes de guardar: los turnos futuros del profesional que quedarían fuera del horario nuevo o en otro local.
// No se cancelan ni se mueven: el negocio decide si avisarles o cambiarlos.
export async function revisarHorarios(
  profesionalId: number,
  semana: Semana
): Promise<{ error?: string; turnos?: TurnoAfectado[] }> {
  const sinPermiso = await soloAdmin();
  if (sinPermiso) return { error: sinPermiso };
  const filas = await filasHorario(semana);
  if ("error" in filas) return { error: filas.error };

  const turnos = await query<TurnoAfectado>(
    `WITH nuevas AS (
       SELECT * FROM unnest($2::smallint[], $3::time[], $4::time[], $5::int[]) AS n(dia, ini, fin, local_id)
     ),
     t AS (
       SELECT t.id, t.local_id, t.inicio AT TIME ZONE $6 AS ini, t.fin AT TIME ZONE $6 AS fin,
              c.nombre AS cliente, s.nombre AS servicio
         FROM turnos t
         JOIN clientes c  ON c.id = t.cliente_id
         JOIN servicios s ON s.id = t.servicio_id
        WHERE t.profesional_id = $1 AND t.inicio > now()
          AND (t.estado = 'confirmado' OR (t.estado = 'pendiente' AND t.vence_en >= now()))
     ),
     revisados AS (
       SELECT t.*,
              EXISTS (SELECT 1 FROM nuevas n
                       WHERE n.dia = EXTRACT(DOW FROM t.ini) AND t.ini::time >= n.ini AND t.fin::time <= n.fin
                         AND t.ini::date = t.fin::date) AS en_horario,
              -- un turno de antes de que hubiera locales no tiene local: solo cuenta el horario
              EXISTS (SELECT 1 FROM nuevas n
                       WHERE n.dia = EXTRACT(DOW FROM t.ini) AND t.ini::time >= n.ini AND t.fin::time <= n.fin
                         AND t.ini::date = t.fin::date
                         AND (t.local_id IS NULL OR n.local_id IS NOT DISTINCT FROM t.local_id)) AS ok
         FROM t
     )
     SELECT id, cliente, servicio,
            to_char(ini, 'DD/MM HH24:MI') AS cuando,
            CASE WHEN en_horario THEN 'en otro local' ELSE 'fuera del horario' END AS motivo
       FROM revisados WHERE NOT ok
      ORDER BY ini`,
    [profesionalId, filas.dias, filas.inicios, filas.fines, filas.locales, ZONA_HORARIA]
  );
  return { turnos };
}

export async function guardarProfesional(d: DatosProfesional): Promise<{ error?: string }> {
  const sinPermiso = await soloAdmin();
  if (sinPermiso) return { error: sinPermiso };

  const nombre = d.nombre.trim();
  const email = d.email.trim().toLowerCase();
  if (nombre.length < 2) return { error: "Ingresá el nombre." };
  if (!/^#[0-9a-f]{6}$/i.test(d.color)) return { error: "Elegí un color." };
  const horario = await filasHorario(d.semana);
  if ("error" in horario) return { error: horario.error };
  if (d.activo && horario.dias.length === 0) return { error: "Marcá al menos un día de trabajo." };
  if (d.acceso && !/^\S+@\S+\.\S+$/.test(email)) return { error: "Ingresá un email válido para el acceso." };
  if (d.password && d.password.length < 8) return { error: "La contraseña tiene que tener al menos 8 caracteres." };

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Datos del profesional
    let id = d.id;
    let usuarioId: number | null = null;
    if (id === null) {
      const { rows } = await client.query(
        `INSERT INTO profesionales (nombre, color, activo) VALUES ($1, $2, $3) RETURNING id`,
        [nombre, d.color, d.activo]
      );
      id = rows[0].id as number;
    } else {
      const { rows } = await client.query(
        `UPDATE profesionales SET nombre = $2, color = $3, activo = $4 WHERE id = $1 RETURNING usuario_id`,
        [id, nombre, d.color, d.activo]
      );
      if (!rows[0]) throw new Error("Profesional inexistente");
      usuarioId = rows[0].usuario_id;
    }

    // 2. Horario semanal: el editor muestra los 7 días, así que se reemplaza completo
    await client.query(`DELETE FROM horarios WHERE profesional_id = $1`, [id]);
    if (horario.dias.length > 0) {
      await client.query(
        `INSERT INTO horarios (profesional_id, dia_semana, hora_inicio, hora_fin, local_id)
         SELECT $1, * FROM unnest($2::smallint[], $3::time[], $4::time[], $5::int[])`,
        [id, horario.dias, horario.inicios, horario.fines, horario.locales]
      );
    }

    // 3. Servicios que hace
    await client.query(`DELETE FROM profesional_servicios WHERE profesional_id = $1`, [id]);
    if (d.servicios.length > 0) {
      await client.query(
        `INSERT INTO profesional_servicios (profesional_id, servicio_id) SELECT $1, unnest($2::int[])`,
        [id, d.servicios]
      );
    }

    // 4. Acceso al panel (usuario con rol "profesional": solo ve y carga sus turnos)
    if (d.acceso) {
      if (usuarioId === null) {
        if (!d.password) {
          await client.query("ROLLBACK");
          return { error: "Poné una contraseña para el acceso nuevo." };
        }
        const { rows } = await client.query(
          `INSERT INTO usuarios (nombre, email, password_hash, rol, activo)
           VALUES ($1, $2, $3, 'profesional', $4) RETURNING id`,
          [nombre, email, await bcrypt.hash(d.password, 10), d.activo]
        );
        await client.query(`UPDATE profesionales SET usuario_id = $2 WHERE id = $1`, [id, rows[0].id]);
      } else {
        await client.query(
          `UPDATE usuarios
              SET nombre = $2, email = $3, activo = $4,
                  password_hash = COALESCE($5, password_hash)
            WHERE id = $1`,
          [usuarioId, nombre, email, d.activo, d.password ? await bcrypt.hash(d.password, 10) : null]
        );
      }
    } else if (usuarioId !== null) {
      // Se le quitó el acceso: el usuario queda desactivado (no puede volver a entrar)
      await client.query(`UPDATE usuarios SET activo = false WHERE id = $1`, [usuarioId]);
    }

    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    if ((e as { code?: string }).code === "23505") {
      return { error: "Ese email ya lo usa otro usuario." };
    }
    throw e;
  } finally {
    client.release();
  }

  revalidatePath("/admin/equipo");
  return {};
}
