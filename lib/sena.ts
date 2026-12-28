import { query } from "@/lib/db";
import { negocio, type Negocio } from "@/lib/negocio";
import { cuentaVinculada } from "@/lib/mercadopago";

export type Sena = Negocio["sena"];

// La seña configurada: si el negocio no la deja editar desde el panel, sale siempre del config (como antes).
// Si la deja editar (config sena.editable), "activa" y "monto" salen de la base (tabla ajustes), que el panel
// guarda ahí; el config solo sirve como valor inicial al crear la instalación.
export async function obtenerSena(): Promise<Sena> {
  const { sena } = negocio();
  if (!sena.editable) return sena;

  const [fila] = await query<{ sena_activa: boolean; sena_monto: number }>(
    `SELECT sena_activa, sena_monto FROM ajustes WHERE id = 1`
  );
  return { ...sena, activa: fila?.sena_activa ?? false, monto: fila?.sena_monto ?? 0 };
}

// La seña tal cual se muestra y se cobra al reservar.
// Si el negocio la deja editar desde el panel (sena.editable, hoy solo Maby) y está activada pero no hay cuenta
// de Mercado Pago vinculada, se confirma el turno sin pedir nada, en vez de bloquear la reserva: con la seña
// editable, el negocio puede desactivarla él mismo, así que no hace falta frenar reservas por esto.
// Si no la deja editar (hoy King Black: la seña queda fija en el config, como siempre), esta función no cambia
// nada: "activa" sigue siendo la del config, y es `bloqueaReserva` quien decide si hay que frenar la reserva.
export async function senaEfectiva(): Promise<Sena> {
  const sena = await obtenerSena();
  if (!sena.editable || !sena.activa) return sena;
  return (await cuentaVinculada()) ? sena : { ...sena, activa: false };
}

// Para los negocios con la seña fija en el config (sena.editable=false): si está activada pero no hay cuenta de
// Mercado Pago vinculada, no hay forma de desactivarla desde el panel, así que no se toman reservas web (como
// siempre). Con sena.editable=true nunca bloquea: ver el comentario de senaEfectiva.
export async function bloqueaReserva(sena: Sena): Promise<boolean> {
  if (sena.editable || !sena.activa) return false;
  return !(await cuentaVinculada());
}
