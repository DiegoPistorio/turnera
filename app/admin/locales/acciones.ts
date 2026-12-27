"use server";

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

export type DatosLocal = {
  id: number | null; // null = local nuevo
  nombre: string;
  direccion: string;
  activo: boolean;
};

async function soloAdmin() {
  const session = await getServerSession(authOptions);
  if (!session) return "Tu sesión venció. Volvé a ingresar.";
  if (session.user.rol === "profesional") return "Solo el administrador puede modificar los locales.";
  return null;
}

// Los locales no se borran (los turnos viejos los nombran): se desactivan. Para desactivar uno, antes hay que
// sacarlo de los horarios del equipo, así ningún día queda atendiendo en un local que el cliente no puede elegir.
export async function guardarLocal(d: DatosLocal): Promise<{ error?: string }> {
  const sinPermiso = await soloAdmin();
  if (sinPermiso) return { error: sinPermiso };

  const nombre = d.nombre.trim();
  const direccion = d.direccion.trim();
  if (nombre.length < 2) return { error: "Ingresá el nombre del local o el barrio." };
  if (nombre.length > 60 || direccion.length > 100) return { error: "El nombre o la dirección son demasiado largos." };

  if (d.id === null) {
    await query(`INSERT INTO locales (nombre, direccion, activo) VALUES ($1, $2, $3)`, [nombre, direccion, d.activo]);
  } else {
    if (!d.activo) {
      const usan = await query<{ nombre: string }>(
        `SELECT DISTINCT p.nombre FROM horarios h JOIN profesionales p ON p.id = h.profesional_id
          WHERE h.local_id = $1 ORDER BY p.nombre`,
        [d.id]
      );
      if (usan.length > 0) {
        return {
          error: `Antes de desactivarlo, sacalo de los horarios de ${usan.map((u) => u.nombre).join(", ")} (en Equipo).`,
        };
      }
    }
    await query(`UPDATE locales SET nombre = $2, direccion = $3, activo = $4 WHERE id = $1`, [
      d.id,
      nombre,
      direccion,
      d.activo,
    ]);
  }

  revalidatePath("/admin/locales");
  return {};
}
