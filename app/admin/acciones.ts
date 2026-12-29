"use server";

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { pool, query } from "@/lib/db";
import { ZONA_HORARIA } from "@/lib/zona-horaria";
import { localDelHorario, vencerPendientes } from "@/lib/disponibilidad";
import { cancelarTurno, devolverPago } from "@/lib/pagos";
import { urlPublica } from "@/lib/mercadopago";
import { mensajePropuesta, proponerReprogramacion } from "@/lib/reprogramacion";
import { linkWhatsApp } from "@/lib/telefono";

// Cancelar no va por acá: tiene su propia acción porque puede devolver la seña
const ESTADOS = ["confirmado", "completado", "ausente"];

export async function cambiarEstado(id: number, estado: string): Promise<{ error?: string }> {
  const session = await getServerSession(authOptions);
  if (!session) return { error: "Tu sesión venció. Volvé a ingresar." };
  if (!ESTADOS.includes(estado)) return { error: "Estado inválido." };

  // Un profesional solo puede tocar sus propios turnos; el admin, todos
  const soloUsuario = session.user.rol === "profesional" ? Number(session.user.id) : null;

  // "No vino" es una ausencia: recién tiene sentido cuando el turno ya empezó. Antes, antes de la hora, solo
  // puede cancelarse (o quedarse confirmado). "Atendido" no tiene esta restricción.
  if (estado === "ausente") {
    const [t] = await query<{ inicio: Date }>(
      `SELECT t.inicio FROM turnos t
         JOIN profesionales p ON p.id = t.profesional_id
        WHERE t.id = $1 AND ($2::int IS NULL OR p.usuario_id = $2)`,
      [id, soloUsuario]
    );
    if (t && t.inicio > new Date()) {
      return { error: "Todavía no llegó la hora del turno: no se puede marcar \"No vino\" antes de que empiece." };
    }
  }

  try {
    await query(
      // $2 lleva el tipo en cada uso: sin eso Postgres lo deduce como estado_turno en el SET y como texto en las
      // comparaciones, y rechaza la consulta ("inconsistent types deduced for parameter $2")
      `UPDATE turnos t
          SET estado = $2::estado_turno,
              cancelado_por = CASE WHEN $2::estado_turno = 'confirmado' THEN NULL ELSE t.cancelado_por END,
              -- Al reactivar, un cambio de horario que había quedado sin respuesta deja de esperarla
              reprogramacion = CASE WHEN $2::estado_turno = 'confirmado' AND t.reprogramacion = 'propuesta' THEN NULL
                                    ELSE t.reprogramacion END,
              propuesta_vence_en = CASE WHEN $2::estado_turno = 'confirmado' THEN NULL ELSE t.propuesta_vence_en END
         FROM profesionales p
        WHERE t.id = $1
          AND p.id = t.profesional_id
          AND ($3::int IS NULL OR p.usuario_id = $3)`,
      [id, estado, soloUsuario]
    );
  } catch (e) {
    // Reactivar un turno cancelado cuyo horario ya tomó otra persona
    if ((e as { code?: string }).code === "23P01") {
      return { error: "Ese horario ya lo ocupa otro turno. No se puede reactivar." };
    }
    throw e;
  }

  revalidatePath("/admin");
  return {};
}

// `por` solo hace falta si el turno tiene la seña cobrada: "cliente" la retiene, "barberia" la devuelve
export async function cancelar(
  id: number,
  por: "cliente" | "barberia" | null
): Promise<{ error?: string; devolucionFallida?: boolean }> {
  const session = await getServerSession(authOptions);
  if (!session) return { error: "Tu sesión venció. Volvé a ingresar." };
  if (por !== null && por !== "cliente" && por !== "barberia") return { error: "Opción inválida." };

  const soloUsuario = session.user.rol === "profesional" ? Number(session.user.id) : null;
  const r = await cancelarTurno(id, por, { soloUsuario });

  revalidatePath("/admin");
  return r;
}

// Vuelve a intentar las devoluciones de seña que fallaron en un turno
export async function reintentarDevolucion(turnoId: number): Promise<{ error?: string }> {
  const session = await getServerSession(authOptions);
  if (!session) return { error: "Tu sesión venció. Volvé a ingresar." };
  const soloUsuario = session.user.rol === "profesional" ? Number(session.user.id) : null;

  const pagos = await query<{ mp_payment_id: string }>(
    `SELECT g.mp_payment_id
       FROM pagos g
       JOIN turnos t        ON t.id = g.turno_id
       JOIN profesionales p ON p.id = t.profesional_id
      WHERE g.turno_id = $1 AND g.reembolso_estado = 'error'
        AND ($2::int IS NULL OR p.usuario_id = $2)`,
    [turnoId, soloUsuario]
  );
  let error: string | undefined;
  for (const g of pagos) {
    const r = await devolverPago(g.mp_payment_id);
    if (r.error) error = `Mercado Pago no aceptó la devolución: ${r.error}`;
  }

  revalidatePath("/admin");
  return { error };
}

// ---------- Reprogramar ----------

// Propone otro horario al cliente. Devuelve el link de WhatsApp con el aviso ya escrito.
export async function proponerCambio(
  id: number,
  profesionalId: number,
  inicio: string
): Promise<{ error?: string; whatsapp?: string }> {
  const session = await getServerSession(authOptions);
  if (!session) return { error: "Tu sesión venció. Volvé a ingresar." };
  const soloUsuario = session.user.rol === "profesional" ? Number(session.user.id) : null;

  const r = await proponerReprogramacion(id, profesionalId, inicio, soloUsuario);
  revalidatePath("/admin");
  if (r.error || !r.propuesta) return { error: r.error ?? "No se pudo cambiar el horario." };
  return { whatsapp: await avisoPorWhatsApp(r.propuesta.token, r.propuesta.telefono) };
}

async function avisoPorWhatsApp(token: string, telefono: string) {
  const mensaje = await mensajePropuesta(token, urlPublica(`/turno/${token}`));
  return linkWhatsApp(telefono, mensaje ?? undefined);
}

// ---------- Carga manual de turnos ----------

export async function buscarCliente(telefono: string): Promise<{ nombre: string; turnos: number } | null> {
  const session = await getServerSession(authOptions);
  if (!session) return null;
  const digitos = telefono.replace(/\D/g, "");
  if (digitos.length < 8) return null;

  const [c] = await query<{ nombre: string; turnos: number }>(
    `SELECT c.nombre, count(t.id)::int AS turnos
       FROM clientes c
       LEFT JOIN turnos t ON t.cliente_id = c.id AND t.estado NOT IN ('cancelado', 'vencido')
      WHERE c.telefono = $1
      GROUP BY c.id`,
    [digitos]
  );
  return c ?? null;
}

type NuevoTurno = {
  telefono: string;
  nombre: string;
  servicioId: number;
  profesionalId: number;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:MM
  notas?: string;
};

export async function crearTurno(d: NuevoTurno): Promise<{ error?: string }> {
  const session = await getServerSession(authOptions);
  if (!session) return { error: "Tu sesión venció. Volvé a ingresar." };

  const telefono = d.telefono.replace(/\D/g, "");
  const nombre = d.nombre.trim();
  const notas = d.notas?.trim() || null;
  if (telefono.length < 8 || telefono.length > 15) return { error: "Ingresá el celular con característica." };
  if (nombre.length < 2) return { error: "Ingresá el nombre del cliente." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.fecha) || !/^\d{2}:\d{2}$/.test(d.hora)) {
    return { error: "Elegí día y horario." };
  }

  // Un profesional solo puede cargarse turnos a sí mismo
  const [prof] = await query<{ nombre: string; usuario_id: number | null; hace_servicio: boolean }>(
    `SELECT p.nombre, p.usuario_id,
            EXISTS (SELECT 1 FROM profesional_servicios ps
                     WHERE ps.profesional_id = p.id AND ps.servicio_id = $2) AS hace_servicio
       FROM profesionales p
      WHERE p.id = $1 AND p.activo`,
    [d.profesionalId, d.servicioId]
  );
  if (!prof) return { error: "El profesional no existe." };
  if (session.user.rol === "profesional" && prof.usuario_id !== Number(session.user.id)) {
    return { error: "Solo podés cargar turnos para vos." };
  }
  if (!prof.hace_servicio) return { error: `${prof.nombre} no hace ese servicio.` };

  const [servicio] = await query<{ duracion_min: number; precio: string }>(
    `SELECT duracion_min, precio FROM servicios WHERE id = $1 AND activo`,
    [d.servicioId]
  );
  if (!servicio) return { error: "El servicio no existe." };

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { rows: [cliente] } = await client.query(
      `INSERT INTO clientes (nombre, telefono) VALUES ($1, $2)
       ON CONFLICT (telefono) DO UPDATE SET nombre = EXCLUDED.nombre
       RETURNING id`,
      [nombre, telefono]
    );
    await vencerPendientes(client); // un turno web impago y vencido no tiene que frenar la carga
    await client.query(
      `WITH x AS (SELECT ($5::date + $6::time) AT TIME ZONE $9 AS inicio)
       INSERT INTO turnos (cliente_id, profesional_id, servicio_id, inicio, fin, precio, notas, origen, local_id)
       SELECT $1, $2, $3, x.inicio, x.inicio + make_interval(mins => $4::int), $7, $8, 'admin',
              ${localDelHorario("$2", "x.inicio")}
         FROM x`,
      [cliente.id, d.profesionalId, d.servicioId, servicio.duracion_min, d.fecha, d.hora, servicio.precio, notas, ZONA_HORARIA]
    );
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK").catch(() => {});
    if ((e as { code?: string }).code === "23P01") {
      return { error: `Ese horario se pisa con otro turno de ${prof.nombre}. Elegí otro.` };
    }
    throw e;
  } finally {
    client.release();
  }

  revalidatePath("/admin");
  return {};
}

// "Enviar confirmación" de la agenda: el WhatsApp lo abre el link; acá queda anotado que se mandó, con el horario
// del turno (si después cambia de horario, la agenda deja de mostrarla como enviada)
export async function marcarConfirmacion(id: number): Promise<{ error?: string }> {
  const session = await getServerSession(authOptions);
  if (!session) return { error: "Tu sesión venció. Volvé a ingresar." };
  const soloUsuario = session.user.rol === "profesional" ? Number(session.user.id) : null;

  await query(
    `UPDATE turnos t
        SET confirmacion_enviada = t.inicio
       FROM profesionales p
      WHERE t.id = $1
        AND t.estado = 'confirmado'
        AND p.id = t.profesional_id
        AND ($2::int IS NULL OR p.usuario_id = $2)`,
    [id, soloUsuario]
  );

  revalidatePath("/admin");
  return {};
}
