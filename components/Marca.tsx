import Image from "next/image";
import { imagen, negocio } from "@/lib/negocio";

// Logo + nombre del negocio. "grande" se usa en el login.
// Es de servidor: a una pantalla de cliente se le pasa ya armado (ver app/reservar).
export function Marca({ grande = false }: { grande?: boolean }) {
  const { nombre } = negocio();
  const logo = imagen("logo.png");
  if (grande) {
    return <Image src={logo} alt={nombre} width={112} height={112} priority className="size-28" />;
  }
  return (
    <span className="flex items-center gap-2.5">
      <Image src={logo} alt="" width={32} height={32} className="size-8" />
      <span className="font-titulo text-lg font-bold leading-none">{nombre}</span>
    </span>
  );
}
