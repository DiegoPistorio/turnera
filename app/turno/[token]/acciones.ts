"use server";

import { revalidatePath } from "next/cache";
import { query } from "@/lib/db";
import { negocio } from "@/lib/negocio";
import { cancelarTurno } from "@/lib/pagos";
import { aceptarPropuesta, elegirOtroHorario, rechazarPropuesta } from "@/lib/reprogramacion";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// El cliente cancela su turno desde "Mi turno". El token es la llave: quien tiene el link, tiene el turno.
// La seña no se devuelve, y solo se puede hasta unas horas antes (y si el negocio lo permite en su config).
export async function cancelarPorCliente(token: string): Promise<{ error?: string }> {
  if (!UUID.test(token)) return { error: "El turno no existe." };
  if (!negocio().cancelacion.desdeLaApp) return { error: `Para cancelar, escribile a ${negocio().nombre}.` };
  const [t] = await query<{ id: number; estado: string; reprogramacion: string | null }>(
    `SELECT id, estado, reprogramacion FROM turnos WHERE token = $1`,
    [token]
  );
  if (!t) return { error: "El turno no existe." };
  if (t.estado !== "confirmado") return { error: "Este turno ya no se puede cancelar." };
  // Con un cambio de horario sin responder, cancelar va por rechazarCambio (que devuelve la seña)
  if (t.reprogramacion === "propuesta") return { error: "Respondé primero el cambio de horario." };

  const h = negocio().cancelacion.horasAntes;
  const r = await cancelarTurno(t.id, "cliente", { horasAntes: h });
  if (r.error === "Ya pasó el plazo para cancelar.") {
    return { error: `Solo se puede cancelar hasta ${h} ${h === 1 ? "hora" : "horas"} antes. Escribile a ${negocio().nombre}.` };
  }

  revalidatePath(`/turno/${token}`);
  return { error: r.error };
}

// ---------- Respuesta a un cambio de horario propuesto por el negocio ----------

export async function aceptarCambio(token: string): Promise<{ error?: string }> {
  if (!UUID.test(token)) return { error: "El turno no existe." };
  const r = await aceptarPropuesta(token);
  revalidatePath(`/turno/${token}`);
  return r;
}

export async function elegirOtroCambio(token: string, profesionalId: number, inicio: string): Promise<{ error?: string }> {
  if (!UUID.test(token)) return { error: "El turno no existe." };
  if (!Number.isInteger(profesionalId) || profesionalId <= 0) return { error: "Elegí con quién." };
  const r = await elegirOtroHorario(token, profesionalId, inicio);
  revalidatePath(`/turno/${token}`);
  return r;
}

// No le sirve ningún horario: se cancela y se le devuelve la seña
export async function rechazarCambio(token: string): Promise<{ error?: string }> {
  if (!UUID.test(token)) return { error: "El turno no existe." };
  const r = await rechazarPropuesta(token);
  revalidatePath(`/turno/${token}`);
  // Si Mercado Pago no aceptó la devolución, el negocio la ve en el panel y la reintenta
  return { error: r.error };
}
