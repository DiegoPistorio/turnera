"use server";

import { revalidatePath } from "next/cache";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";

const MARGENES = [0, 10, 15, 30]; // los mismos que admite la base (ajustes.margen_min)

export async function guardarMargen(minutos: number): Promise<{ error?: string }> {
  const session = await getServerSession(authOptions);
  if (!session) return { error: "Tu sesión venció. Volvé a ingresar." };
  if (session.user.rol === "profesional") return { error: "Solo el administrador puede cambiar este ajuste." };
  if (!MARGENES.includes(minutos)) return { error: "Elegí una de las opciones." };

  await query(
    `INSERT INTO ajustes (id, margen_min) VALUES (1, $1)
     ON CONFLICT (id) DO UPDATE SET margen_min = EXCLUDED.margen_min`,
    [minutos]
  );
  revalidatePath("/admin/tiempo-entre-turnos");
  return {};
}
