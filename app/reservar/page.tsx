import { Marca } from "@/components/Marca";
import { negocio } from "@/lib/negocio";
import { Reserva } from "./Reserva";

export default function ReservarPage() {
  const { diasVisibles, estilo, sena } = negocio();
  return <Reserva marca={<Marca />} diasVisibles={diasVisibles} estilo={estilo} sena={sena} />;
}
