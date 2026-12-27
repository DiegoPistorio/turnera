import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { LocalForm } from "./LocalForm";

export default async function EditarLocalPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getServerSession(authOptions);
  if (session?.user.rol === "profesional") redirect("/admin");

  const { id } = await params;
  let inicial = { id: null as number | null, nombre: "", direccion: "", activo: true };
  if (id !== "nuevo") {
    const num = Number(id);
    if (!Number.isInteger(num)) notFound();
    const [l] = await query<{ id: number; nombre: string; direccion: string; activo: boolean }>(
      `SELECT id, nombre, direccion, activo FROM locales WHERE id = $1`,
      [num]
    );
    if (!l) notFound();
    inicial = l;
  }

  return (
    <main>
      <div className="flex items-center gap-1 px-5 pt-4">
        <Link
          href="/admin/locales"
          aria-label="Volver a los locales"
          className="-ml-3 grid size-10 place-items-center rounded-full text-3xl leading-none active:bg-acento-suave"
        >
          ‹
        </Link>
        <h1 className="font-titulo text-[1.75rem] font-bold tracking-tight">
          {inicial.id === null ? "Nuevo local" : inicial.nombre}
        </h1>
      </div>
      <LocalForm inicial={inicial} />
    </main>
  );
}
