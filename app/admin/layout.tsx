import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { Marca } from "@/components/Marca";
import { appPanel } from "@/lib/apps";

export const generateMetadata = appPanel;

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  if (!session) redirect("/login");

  // Si al usuario lo desactivaron, pierde el acceso aunque tenga la sesión abierta
  const [usuario] = await query<{ activo: boolean }>(`SELECT activo FROM usuarios WHERE id = $1`, [
    Number(session.user.id),
  ]);
  if (!usuario?.activo) redirect("/login");

  return (
    <div className="mx-auto min-h-dvh max-w-2xl pb-10">
      <header
        className="sticky top-0 z-10 flex items-center justify-between border-b border-borde bg-fondo/95 px-5 pb-3 backdrop-blur"
        style={{ paddingTop: "max(0.75rem, env(safe-area-inset-top))" }}
      >
        <Marca />
        <Link
          href="/admin/mas"
          className="rounded-full px-3 py-1.5 text-sm font-semibold text-acento active:bg-acento-suave"
        >
          Más
        </Link>
      </header>
      {children}
    </div>
  );
}
