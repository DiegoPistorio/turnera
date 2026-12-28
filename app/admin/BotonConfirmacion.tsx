"use client";

import { useTransition } from "react";
import { marcarConfirmacion } from "./acciones";

// Abre WhatsApp con la confirmación armada y anota el turno como "confirmación enviada"
export function BotonConfirmacion({ id, link, enviada }: { id: number; link: string; enviada: boolean }) {
  const [pendiente, iniciar] = useTransition();

  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() =>
        iniciar(async () => {
          const r = await marcarConfirmacion(id);
          if (r.error) alert(r.error);
        })
      }
      aria-disabled={pendiente}
      className="flex h-10 items-center rounded-xl bg-acento px-4 text-sm font-semibold text-sobre-acento"
    >
      {enviada ? "Reenviar confirmación" : "Enviar confirmación"}
    </a>
  );
}
