import { query } from "@/lib/db";

// Nombre de cada local activo, para mostrar dónde cae un horario. null con uno o ningún local: no se muestra nada.
export async function nombresDeLocales(): Promise<Record<number, string> | null> {
  const locales = await query<{ id: number; nombre: string }>(`SELECT id, nombre FROM locales WHERE activo ORDER BY id`);
  return locales.length > 1 ? Object.fromEntries(locales.map((l) => [l.id, l.nombre])) : null;
}
