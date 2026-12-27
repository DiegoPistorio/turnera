import { NextRequest, NextResponse } from "next/server";
import { obtenerDisponibilidad, obtenerDisponibilidadCualquiera, vencerPendientes } from "@/lib/disponibilidad";
import { vencerPropuestas } from "@/lib/reprogramacion";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// GET /api/disponibilidad?profesional=1&servicio=2&fecha=2026-10-01
// profesional=0 significa "el primero disponible"
// turno=<token> (opcional): al reprogramar, el horario actual de ese turno no cuenta como ocupado
// para=reserva (opcional): el cliente (reserva y elegir otro horario), con el intervalo del config y el tiempo entre
// turnos; si no, cada 15 minutos y sin margen (panel)
// local=<id> (opcional): solo las franjas de ese local (la reserva, después de "¿En qué local?")
export async function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const profesional = Number(p.get("profesional"));
  const servicio = Number(p.get("servicio"));
  const fecha = p.get("fecha") ?? "";
  const turno = p.get("turno");
  const paraCliente = p.get("para") === "reserva";
  const local = p.get("local") === null ? null : Number(p.get("local"));

  if (
    !Number.isInteger(profesional) ||
    profesional < 0 ||
    !servicio ||
    !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
    (turno !== null && !UUID.test(turno)) ||
    (local !== null && !(Number.isInteger(local) && local > 0))
  ) {
    return NextResponse.json({ error: "Parámetros inválidos" }, { status: 400 });
  }

  try {
    await vencerPendientes();
    await vencerPropuestas();
    const opciones = { excluirTurno: turno, paraCliente, local };
    const slots =
      profesional === 0
        ? await obtenerDisponibilidadCualquiera(servicio, fecha, opciones)
        : await obtenerDisponibilidad(profesional, servicio, fecha, opciones);
    return NextResponse.json({ slots });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "Error al calcular disponibilidad" }, { status: 500 });
  }
}
