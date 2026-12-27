import { Marca } from "@/components/Marca";
import { query } from "@/lib/db";
import { negocio } from "@/lib/negocio";
import { Reserva } from "./Reserva";

export default async function ReservarPage() {
  const { diasVisibles, estilo, sena, reserva, politica, whatsapp, instagram } = negocio();

  // Con un solo profesional activo (y si el negocio lo pide), la reserva no pregunta "¿Con quién?"
  let profesionalUnico: { id: number; nombre: string; color: string } | null = null;
  if (reserva.saltarProfesionalUnico) {
    const activos = await query<{ id: number; nombre: string; color: string }>(
      `SELECT id, nombre, color FROM profesionales WHERE activo LIMIT 2`
    );
    if (activos.length === 1) profesionalUnico = activos[0];
  }

  return (
    <Reserva
      marca={<Marca />}
      diasVisibles={diasVisibles}
      estilo={estilo}
      sena={sena}
      profesionalUnico={profesionalUnico}
      categorias={reserva.categorias}
      comentario={reserva.comentario}
      politica={reserva.politica ? politica : null}
      consultas={reserva.consultas && (whatsapp || instagram) ? { whatsapp, instagram } : null}
    />
  );
}
