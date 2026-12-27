import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { listaDias } from "@/lib/locales";

type FilaLocal = { id: number; nombre: string; direccion: string; activo: boolean; dias: number[] };

export default async function LocalesPage() {
  const session = await getServerSession(authOptions);
  if (session?.user.rol === "profesional") redirect("/admin");

  const locales = await query<FilaLocal>(
    `SELECT l.id, l.nombre, l.direccion, l.activo,
            COALESCE(array_agg(DISTINCT h.dia_semana) FILTER (WHERE h.dia_semana IS NOT NULL), '{}') AS dias
       FROM locales l
       LEFT JOIN horarios h ON h.local_id = l.id
      GROUP BY l.id
      ORDER BY l.activo DESC, l.id`
  );

  return (
    <main className="pb-28">
      <div className="flex items-center gap-1 px-5 pt-4">
        <Link
          href="/admin/mas"
          aria-label="Volver"
          className="-ml-3 grid size-10 place-items-center rounded-full text-3xl leading-none active:bg-acento-suave"
        >
          ‹
        </Link>
        <h1 className="font-titulo text-[1.75rem] font-bold tracking-tight">Locales</h1>
      </div>
      <p className="px-5 pt-1 text-sm text-suave">
        Con dos o más locales, el cliente elige dónde atenderse antes del día. Qué días se atiende en cada uno se
        elige en Equipo, en el horario de cada profesional.
      </p>

      {locales.length === 0 ? (
        <p className="mx-5 mt-6 rounded-2xl border border-dashed border-borde px-5 py-10 text-center text-suave">
          No hay locales cargados: la reserva no pregunta dónde. Agregalos si atienden en más de un lugar.
        </p>
      ) : (
        <ul className="mt-5 divide-y divide-borde border-y border-borde bg-superficie">
          {locales.map((l) => (
            <li key={l.id}>
              <Link
                href={`/admin/locales/${l.id}`}
                className={`flex items-center gap-4 px-5 py-4 active:bg-acento-suave ${l.activo ? "" : "opacity-55"}`}
              >
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-lg font-semibold">
                    <span className="truncate">{l.nombre}</span>
                    {!l.activo && (
                      <span className="shrink-0 rounded-full bg-borde px-2 py-0.5 text-xs font-semibold text-suave">
                        Inactivo
                      </span>
                    )}
                  </p>
                  <p className="truncate text-sm text-suave">{l.direccion || "Sin dirección"}</p>
                  <p className="truncate text-sm text-suave">
                    {l.dias.length > 0 ? `Atiende los ${listaDias(l.dias)}` : "Sin días de atención"}
                  </p>
                </div>
                <span className="text-2xl text-suave">›</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div
        className="fixed inset-x-0 bottom-0 border-t border-borde bg-fondo/95 px-5 pt-3 backdrop-blur"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <Link
          href="/admin/locales/nuevo"
          className="mx-auto flex h-14 max-w-2xl items-center justify-center rounded-2xl bg-acento text-lg font-semibold text-sobre-acento active:scale-[0.98]"
        >
          + Agregar local
        </Link>
      </div>
    </main>
  );
}
