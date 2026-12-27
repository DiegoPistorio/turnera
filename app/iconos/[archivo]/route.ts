import { readFile } from "node:fs/promises";
import path from "node:path";
import { IMAGENES, negocio } from "@/lib/negocio";

// /iconos/<archivo>: el logo y los íconos de las apps instalables del negocio de esta instalación.
// Así los manifiestos y los accesos ya instalados usan siempre la misma dirección, sea cual sea el negocio.
export async function GET(_req: Request, { params }: { params: Promise<{ archivo: string }> }) {
  const { archivo } = await params;
  if (!(IMAGENES as readonly string[]).includes(archivo)) {
    return new Response("No existe", { status: 404 });
  }
  const datos = await readFile(path.join(process.cwd(), "public", "negocios", negocio().clave, archivo));
  return new Response(new Uint8Array(datos), {
    headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
  });
}
