import { NextRequest, NextResponse } from "next/server";
import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

// GET /api/profesionales?servicio=2 → profesionales activos que hacen ese servicio
// local=<id> (opcional): solo los que atienden en ese local algún día
export async function GET(req: NextRequest) {
  const servicio = Number(req.nextUrl.searchParams.get("servicio"));
  const local = req.nextUrl.searchParams.get("local") === null ? null : Number(req.nextUrl.searchParams.get("local"));
  if (!servicio || (local !== null && !(Number.isInteger(local) && local > 0))) {
    return NextResponse.json({ error: "Falta el servicio" }, { status: 400 });
  }
  try {
    const profesionales = await query(
      `SELECT p.id, p.nombre, p.color
         FROM profesionales p
         JOIN profesional_servicios ps ON ps.profesional_id = p.id
        WHERE ps.servicio_id = $1 AND p.activo
          AND ($2::int IS NULL OR EXISTS (SELECT 1 FROM horarios h WHERE h.profesional_id = p.id AND h.local_id = $2))
        ORDER BY p.nombre`,
      [servicio, local]
    );
    return NextResponse.json({ profesionales });
  } catch (err) {
    console.error(err);
    return NextResponse.json({ error: "No se pudieron cargar los profesionales" }, { status: 500 });
  }
}
