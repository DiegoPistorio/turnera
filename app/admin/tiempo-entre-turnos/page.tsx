import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { ElegirMargen } from "./ElegirMargen";

export default async function TiempoEntreTurnosPage() {
  const session = await getServerSession(authOptions);
  if (session?.user.rol === "profesional") redirect("/admin");

  const [ajustes] = await query<{ margen_min: number }>(`SELECT margen_min FROM ajustes WHERE id = 1`);

  return (
    <main className="pb-16">
      <div className="flex items-center gap-1 px-5 pt-4">
        <Link
          href="/admin/mas"
          aria-label="Volver"
          className="-ml-3 grid size-10 place-items-center rounded-full text-3xl leading-none active:bg-acento-suave"
        >
          ‹
        </Link>
        <h1 className="font-titulo text-[1.75rem] font-bold tracking-tight">Tiempo entre turnos</h1>
      </div>
      <p className="px-5 pt-1 text-sm text-suave">
        Para preparar el lugar o trasladarte. La reserva online deja este tiempo libre antes y después de cada turno.
        Desde el panel podés cargar turnos pegados igual.
      </p>
      <ElegirMargen actual={ajustes?.margen_min ?? 0} />
    </main>
  );
}
