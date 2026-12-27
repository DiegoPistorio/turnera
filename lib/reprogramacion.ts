import { query } from "@/lib/db";
import { negocio } from "@/lib/negocio";
import { ZONA_HORARIA } from "@/lib/zona-horaria";
import { localDelHorario, obtenerDisponibilidad } from "@/lib/disponibilidad";
import { cancelarTurno } from "@/lib/pagos";

// Reprogramar un turno cuando el profesional no puede atender.
//
// 1. El negocio propone otro horario: el turno se mueve en el acto (así nadie más lo toma) y queda
//    con reprogramacion = 'propuesta' hasta que el cliente responda.
// 2. El cliente, desde su link, acepta, elige otro horario libre o cancela. Si cancela, se le devuelve
//    la seña: el cambio no fue culpa suya.
// 3. Si no responde a tiempo, el turno se cancela solo y también se devuelve la seña.

const TZ = ZONA_HORARIA;
const HORARIO_OCUPADO = "23P01"; // la exclusion constraint: ese horario lo tomó otro turno

type Resultado = { error?: string };

// Cancela (con devolución) los cambios de horario que nadie respondió a tiempo.
// Igual que vencerPendientes: se corre al abrir la agenda, el link del turno y los horarios libres.
export async function vencerPropuestas() {
  const vencidas = await query<{ id: number }>(
    `SELECT id FROM turnos
      WHERE reprogramacion = 'propuesta' AND estado = 'confirmado' AND propuesta_vence_en < now()`
  );
  for (const { id } of vencidas) {
    // cancelarTurno vuelve a revisar con el turno bloqueado: si el cliente justo aceptó, no hace nada
    await cancelarTurno(id, "barberia", { propuesta: "vencida" });
  }
}

// El horario elegido tiene que ser uno de los libres de ese profesional (sin contar el propio turno).
// El panel ofrece horarios cada 15 minutos; el cliente, con el intervalo de la reserva y el tiempo entre turnos.
async function horarioLibre(profesionalId: number, servicioId: number, token: string, inicio: Date, paraCliente = false) {
  const fecha = inicio.toLocaleDateString("en-CA", { timeZone: TZ });
  const libres = await obtenerDisponibilidad(profesionalId, servicioId, fecha, { excluirTurno: token, paraCliente });
  return libres.some((s) => s.inicio === inicio.toISOString());
}

// El profesional tiene que estar activo y hacer el servicio del turno
async function profesionalValido(profesionalId: number, servicioId: number) {
  const [p] = await query<{ nombre: string; usuario_id: number | null }>(
    `SELECT p.nombre, p.usuario_id
       FROM profesionales p
       JOIN profesional_servicios ps ON ps.profesional_id = p.id AND ps.servicio_id = $2
      WHERE p.id = $1 AND p.activo`,
    [profesionalId, servicioId]
  );
  return p ?? null;
}

function leerInicio(inicioISO: string) {
  const inicio = new Date(inicioISO);
  return Number.isNaN(inicio.getTime()) ? null : inicio;
}

// ---------- 1. El negocio propone ----------

export type Propuesta = {
  token: string;
  cliente: string;
  telefono: string;
  sena: number; // seña cobrada; 0 si no tiene
};

// `soloUsuario`: si lo propone un profesional, solo sobre sus turnos y para atenderlo él mismo.
// Se puede volver a proponer mientras el cliente no respondió: se guarda siempre el horario original.
export async function proponerReprogramacion(
  turnoId: number,
  profesionalId: number,
  inicioISO: string,
  soloUsuario: number | null
): Promise<Resultado & { propuesta?: Propuesta }> {
  const inicio = leerInicio(inicioISO);
  if (!inicio) return { error: "Elegí el día y el horario nuevos." };

  const [t] = await query<{
    token: string;
    servicio_id: number;
    estado: string;
    profesional_id: number;
    inicio: Date;
    cliente: string;
    telefono: string;
    sena: string;
  }>(
    `SELECT t.token, t.servicio_id, t.estado, t.profesional_id, t.inicio, c.nombre AS cliente, c.telefono,
            COALESCE((SELECT sum(g.monto) FROM pagos g
                       WHERE g.turno_id = t.id AND g.estado = 'approved' AND g.reembolso_estado IS NULL), 0) AS sena
       FROM turnos t
       JOIN clientes c      ON c.id = t.cliente_id
       JOIN profesionales p ON p.id = t.profesional_id
      WHERE t.id = $1 AND ($2::int IS NULL OR p.usuario_id = $2)`,
    [turnoId, soloUsuario]
  );
  if (!t) return { error: "El turno no existe." };
  if (t.estado !== "confirmado") return { error: "Solo se puede cambiar el horario de un turno confirmado." };
  if (t.profesional_id === profesionalId && t.inicio.getTime() === inicio.getTime()) {
    return { error: "Elegí un horario distinto al actual." };
  }

  const prof = await profesionalValido(profesionalId, t.servicio_id);
  if (!prof) return { error: "Ese profesional no hace este servicio." };
  if (soloUsuario !== null && prof.usuario_id !== soloUsuario) {
    return { error: "Solo podés pasar el turno a un horario tuyo." };
  }
  if (!(await horarioLibre(profesionalId, t.servicio_id, t.token, inicio))) {
    return { error: "Ese horario ya no está libre. Elegí otro." };
  }

  try {
    // El plazo para responder: horasParaResponder desde ahora, pero nunca más tarde que
    // horasMinimas antes del horario nuevo (el negocio tiene que saber a tiempo si viene)
    const filas = await query<{ id: number }>(
      `UPDATE turnos t
          SET inicio = $2::timestamptz,
              fin = $2::timestamptz + (t.fin - t.inicio),
              profesional_id = $3,
              local_id = ${localDelHorario("$3", "$2")},
              inicio_anterior = CASE WHEN t.reprogramacion = 'propuesta' THEN t.inicio_anterior ELSE t.inicio END,
              profesional_anterior_id = CASE WHEN t.reprogramacion = 'propuesta' THEN t.profesional_anterior_id
                                             ELSE t.profesional_id END,
              reprogramacion = 'propuesta',
              propuesta_vence_en = least(now() + make_interval(hours => $4::int), $2::timestamptz - make_interval(hours => $5::int)),
              reprogramado_en = now()
        WHERE t.id = $1 AND t.estado = 'confirmado'
          AND $2::timestamptz - make_interval(hours => $5::int) > now() + interval '15 minutes'
        RETURNING t.id`,
      [
        turnoId,
        inicio,
        profesionalId,
        negocio().reprogramacion.horasParaResponder,
        negocio().reprogramacion.horasMinimas,
      ]
    );
    if (filas.length === 0) {
      const h = negocio().reprogramacion.horasMinimas;
      return { error: `El horario nuevo tiene que ser al menos ${h} ${h === 1 ? "hora" : "horas"} más adelante, para que el cliente llegue a responder.` };
    }
  } catch (e) {
    if ((e as { code?: string }).code === HORARIO_OCUPADO) return { error: "Ese horario se acaba de ocupar. Elegí otro." };
    throw e;
  }

  return { propuesta: { token: t.token, cliente: t.cliente, telefono: t.telefono, sena: Number(t.sena) } };
}

// El aviso para mandarle al cliente por WhatsApp, con el link donde responde.
// La app no manda mensajes sola: el profesional lo envía desde su celular.
export async function mensajePropuesta(token: string, urlTurno: string): Promise<string | null> {
  const [t] = await query<{
    cliente: string;
    servicio: string;
    profesional: string;
    anterior: string | null;
    cambia_profesional: boolean;
    inicio: Date;
    inicio_anterior: Date;
    vence: Date;
    sena: string;
  }>(
    `SELECT c.nombre AS cliente, s.nombre AS servicio, p.nombre AS profesional, pa.nombre AS anterior,
            t.profesional_id IS DISTINCT FROM t.profesional_anterior_id AS cambia_profesional,
            t.inicio, t.inicio_anterior, t.propuesta_vence_en AS vence,
            COALESCE((SELECT sum(g.monto) FROM pagos g
                       WHERE g.turno_id = t.id AND g.estado = 'approved' AND g.reembolso_estado IS NULL), 0) AS sena
       FROM turnos t
       JOIN clientes c       ON c.id = t.cliente_id
       JOIN servicios s      ON s.id = t.servicio_id
       JOIN profesionales p  ON p.id = t.profesional_id
       LEFT JOIN profesionales pa ON pa.id = t.profesional_anterior_id
      WHERE t.token = $1 AND t.estado = 'confirmado' AND t.reprogramacion = 'propuesta'`,
    [token]
  );
  if (!t) return null;

  const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
  const sena = Number(t.sena);
  const quien = t.anterior ?? negocio().nombre;
  const nuevo = `${cuando(t.inicio)}${t.cambia_profesional ? ` con ${t.profesional}` : ""}`;
  return [
    `Hola ${t.cliente.split(" ")[0]}! Te escribo de ${negocio().nombre}.`,
    `${quien} no va a poder atenderte el ${cuando(t.inicio_anterior)}. Te proponemos pasar tu turno de ${t.servicio.toLowerCase()} al ${nuevo}.`,
    `Entrá acá para aceptarlo, elegir otro horario o cancelarlo${sena > 0 ? ` (en ese caso te devolvemos la seña de ${pesos.format(sena)})` : ""}: ${urlTurno}`,
    `Por favor respondé antes del ${cuando(t.vence)}.`,
  ].join("\n\n");
}

// "martes 23/12 a las 15:00 hs"
export function cuando(d: Date) {
  const parte = (o: Intl.DateTimeFormatOptions) => d.toLocaleString("es-AR", { ...o, timeZone: TZ });
  const hora = parte({ hour: "2-digit", minute: "2-digit", hour12: false });
  return `${parte({ weekday: "long" })} ${parte({ day: "numeric" })}/${parte({ month: "numeric" })} a las ${hora} hs`;
}

// ---------- 2. El cliente responde ----------

export async function aceptarPropuesta(token: string): Promise<Resultado> {
  const filas = await query(
    `UPDATE turnos SET reprogramacion = 'aceptada', propuesta_vence_en = NULL
      WHERE token = $1 AND estado = 'confirmado' AND reprogramacion = 'propuesta' AND propuesta_vence_en >= now()
      RETURNING id`,
    [token]
  );
  return filas.length ? {} : { error: "Este cambio de horario ya no está esperando respuesta." };
}

export async function elegirOtroHorario(token: string, profesionalId: number, inicioISO: string): Promise<Resultado> {
  const inicio = leerInicio(inicioISO);
  if (!inicio) return { error: "Elegí el día y el horario." };

  const [t] = await query<{ id: number; servicio_id: number }>(
    `SELECT id, servicio_id FROM turnos
      WHERE token = $1 AND estado = 'confirmado' AND reprogramacion = 'propuesta' AND propuesta_vence_en >= now()`,
    [token]
  );
  if (!t) return { error: "Este cambio de horario ya no está esperando respuesta." };
  if (!(await profesionalValido(profesionalId, t.servicio_id))) return { error: "Elegí otro profesional." };
  if (!(await horarioLibre(profesionalId, t.servicio_id, token, inicio, true))) {
    return { error: "Ese horario ya no está libre. Elegí otro." };
  }

  try {
    // Se vuelve a exigir que siga esperando respuesta: si justo venció, no se mueve
    const filas = await query(
      `UPDATE turnos t
          SET inicio = $2::timestamptz, fin = $2::timestamptz + (t.fin - t.inicio), profesional_id = $3,
              local_id = ${localDelHorario("$3", "$2")}, reprogramacion = 'aceptada', propuesta_vence_en = NULL
        WHERE t.id = $1 AND t.estado = 'confirmado' AND t.reprogramacion = 'propuesta' AND t.propuesta_vence_en >= now()
        RETURNING t.id`,
      [t.id, inicio, profesionalId]
    );
    if (!filas.length) return { error: "Este cambio de horario ya no está esperando respuesta." };
  } catch (e) {
    if ((e as { code?: string }).code === HORARIO_OCUPADO) return { error: "Ese horario se acaba de ocupar. Elegí otro." };
    throw e;
  }
  return {};
}

// El cliente no puede con ninguno de los horarios: se cancela y se le devuelve la seña
export async function rechazarPropuesta(token: string): Promise<Resultado & { devolucionFallida?: boolean }> {
  const [t] = await query<{ id: number }>(`SELECT id FROM turnos WHERE token = $1`, [token]);
  if (!t) return { error: "El turno no existe." };
  return cancelarTurno(t.id, "barberia", { propuesta: "vigente" });
}
