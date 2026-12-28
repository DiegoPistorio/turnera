import { Marca } from "@/components/Marca";
import { query } from "@/lib/db";
import { negocio } from "@/lib/negocio";
import { senaParaReservar } from "@/lib/sena";
import { Reserva, type LocalReserva } from "./Reserva";

// Los locales activos con días de atención, y qué días atiende ahí cada profesional activo
async function localesConDias(): Promise<LocalReserva[]> {
  const filas = await query<{ id: number; nombre: string; direccion: string; profesional_id: number; dias: number[] }>(
    `SELECT l.id, l.nombre, l.direccion, h.profesional_id, array_agg(DISTINCT h.dia_semana) AS dias
       FROM locales l
       JOIN horarios h      ON h.local_id = l.id
       JOIN profesionales p ON p.id = h.profesional_id AND p.activo
      WHERE l.activo
      GROUP BY l.id, h.profesional_id
      ORDER BY l.id`
  );
  const locales = new Map<number, LocalReserva>();
  for (const f of filas) {
    const l = locales.get(f.id) ?? { id: f.id, nombre: f.nombre, direccion: f.direccion, dias: [], porProfesional: {} };
    l.porProfesional[f.profesional_id] = f.dias;
    l.dias = [...new Set([...l.dias, ...f.dias])];
    locales.set(f.id, l);
  }
  return [...locales.values()];
}

export default async function ReservarPage() {
  const { diasVisibles, estilo, reserva, politica, whatsapp, instagram } = negocio();
  const sena = await senaParaReservar();

  // Con un solo profesional activo (y si el negocio lo pide), la reserva no pregunta "¿Con quién?"
  let profesionalUnico: { id: number; nombre: string; color: string } | null = null;
  if (reserva.saltarProfesionalUnico) {
    const activos = await query<{ id: number; nombre: string; color: string }>(
      `SELECT id, nombre, color FROM profesionales WHERE activo LIMIT 2`
    );
    if (activos.length === 1) profesionalUnico = activos[0];
  }
  // Con uno o ningún local, la reserva no pregunta dónde (y se ve como siempre)
  const locales = await localesConDias();

  return (
    <Reserva
      marca={<Marca />}
      diasVisibles={diasVisibles}
      estilo={estilo}
      sena={sena}
      profesionalUnico={profesionalUnico}
      locales={locales.length > 1 ? locales : null}
      categorias={reserva.categorias}
      comentario={reserva.comentario}
      politica={reserva.politica ? politica : null}
      consultas={reserva.consultas && (whatsapp || instagram) ? { whatsapp, instagram } : null}
    />
  );
}
