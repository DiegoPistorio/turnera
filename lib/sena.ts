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

// La seña tal cual se cobra al reservar: si está activada pero no hay cuenta de Mercado Pago vinculada
// (todavía no se vinculó, o se desvinculó), el turno se confirma sin pedir nada en vez de bloquear la reserva.
export async function senaParaReservar(): Promise<Sena> {
  const sena = await obtenerSena();
  if (sena.activa && !(await cuentaVinculada())) return { ...sena, activa: false };
  return sena;
}
