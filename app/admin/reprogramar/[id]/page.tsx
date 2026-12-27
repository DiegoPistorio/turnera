import Link from "next/link";
import { notFound } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { query } from "@/lib/db";
import { ZONA_HORARIA } from "@/lib/zona-horaria";
import { cuando } from "@/lib/reprogramacion";
import { nombresDeLocales } from "@/lib/locales-db";
import { ReprogramarForm, type ProfesionalOpcion } from "./ReprogramarForm";

const TZ = ZONA_HORARIA;

type Turno = {
  id: number;
  token: string;
  estado: string;
  inicio: Date;
  servicio_id: number;
  servicio: string;
  cliente: string;
  profesional_id: number;
  profesional: string;
  esperando: boolean;
};

// Cambiar el horario de un turno porque el profesional no puede atender
export default async function ReprogramarPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id)) notFound();

  const session = await getServerSession(authOptions);
  const soloUsuario = session?.user.rol === "profesional" ? Number(session.user.id) : null;

  const [t] = await query<Turno>(
    `SELECT t.id, t.token, t.estado, t.inicio, t.servicio_id, s.nombre AS servicio, c.nombre AS cliente,
            t.profesional_id, p.nombre AS profesional, t.reprogramacion = 'propuesta' AS esperando
       FROM turnos t
       JOIN servicios s     ON s.id = t.servicio_id
       JOIN clientes c      ON c.id = t.cliente_id
       JOIN profesionales p ON p.id = t.profesional_id
      WHERE t.id = $1 AND ($2::int IS NULL OR p.usuario_id = $2)`,
    [Number(id), soloUsuario]
  );
  if (!t) notFound();

  // Un profesional solo puede pasarse el turno a sí mismo; el admin, a cualquiera que haga el servicio
  const profesionales = await query<ProfesionalOpcion>(
    `SELECT p.id, p.nombre, p.color
       FROM profesionales p
       JOIN profesional_servicios ps ON ps.profesional_id = p.id AND ps.servicio_id = $1
      WHERE p.activo AND ($2::int IS NULL OR p.usuario_id = $2)
      ORDER BY p.nombre`,
    [t.servicio_id, soloUsuario]
  );

  const fecha = t.inicio.toLocaleDateString("en-CA", { timeZone: TZ });

  return (
    <main>
      <div className="flex items-center gap-1 px-5 pt-4">
        <Link
          href={`/admin?fecha=${fecha}`}
          aria-label="Volver a la agenda"
          className="-ml-3 grid size-10 place-items-center rounded-full text-3xl leading-none active:bg-acento-suave"
        >
          ‹
        </Link>
        <h1 className="text-[1.75rem] font-titulo font-bold tracking-tight">Cambiar horario</h1>
      </div>

      <div className="px-5 pt-2">
        <p className="text-lg">
          <strong>{t.cliente}</strong>, {t.servicio.toLowerCase()} con {t.profesional}
        </p>
        <p className="text-suave first-letter:uppercase">{cuando(t.inicio)}</p>
      </div>

      {t.estado !== "confirmado" ? (
        <p className="mx-5 mt-6 rounded-2xl border border-dashed border-borde px-5 py-8 text-center text-suave">
          Solo se puede cambiar el horario de un turno confirmado.
        </p>
      ) : profesionales.length === 0 ? (
        <p className="mx-5 mt-6 rounded-2xl border border-dashed border-borde px-5 py-8 text-center text-suave">
          No hay profesionales activos que hagan este servicio.
        </p>
      ) : (
        <ReprogramarForm
          turnoId={t.id}
          token={t.token}
          servicioId={t.servicio_id}
          profesionales={profesionales}
          profesionalInicial={profesionales.some((p) => p.id === t.profesional_id) ? t.profesional_id : profesionales[0].id}
          fechaInicial={fecha}
          esperando={t.esperando}
          locales={await nombresDeLocales()}
        />
      )}
    </main>
  );
}
