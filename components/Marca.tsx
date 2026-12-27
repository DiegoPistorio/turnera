import Image from "next/image";
import { imagen, negocio } from "@/lib/negocio";

// Logo + nombre del negocio. "grande" se usa en el login.
// Es de servidor: a una pantalla de cliente se le pasa ya armado (ver app/reservar).
export function Marca({ grande = false }: { grande?: boolean }) {
  const { nombre, bajada, estilo } = negocio();
  const logo = imagen("logo.png");
  if (grande) {
    return <Image src={logo} alt={nombre} width={112} height={112} priority className="size-28" />;
  }
  if (estilo === "spa") {
    // Logo redondo con borde fino, nombre en mayúsculas espaciadas y la bajada debajo
    return (
      <span className="flex items-center gap-3">
        <Image src={logo} alt="" width={42} height={42} className="size-[42px] rounded-full ring-1 ring-acento/35" />
        <span className="flex flex-col leading-[1.15]">
          <span className="font-mayusculas text-[17px] font-semibold uppercase tracking-[0.12em] text-acento-claro">
            {nombre}
          </span>
          {bajada && (
            <span className="font-mayusculas text-[10px] uppercase tracking-[0.2em] text-suave">{bajada}</span>
          )}
        </span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2.5">
      <Image src={logo} alt="" width={32} height={32} className="size-8" />
      <span className="font-titulo text-lg font-bold leading-none">{nombre}</span>
    </span>
  );
}
