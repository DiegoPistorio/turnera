import { negocio } from "@/lib/negocio";

// Manifiesto de una de las dos apps instalables, armado con el config del negocio
export function manifiesto(app: "cliente" | "panel") {
  const n = negocio();
  const datos = {
    cliente: {
      id: "/reservar",
      name: `${n.nombre} - Turnos`,
      description: `Reservá tu turno en ${n.nombre}`,
      start_url: "/reservar",
      scope: "/reservar",
    },
    panel: {
      id: "/admin",
      name: `${n.nombre} - Panel`,
      description: `Agenda y gestión de turnos de ${n.nombre}`,
      start_url: "/admin",
      scope: "/",
    },
  }[app];

  return Response.json(
    {
      ...datos,
      short_name: n.nombreApp[app],
      display: "standalone",
      background_color: n.colores.fondo,
      theme_color: n.colores.fondo,
      icons: [192, 512].map((t) => ({
        src: `/iconos/icon-${app}-${t}.png`,
        sizes: `${t}x${t}`,
        type: "image/png",
        purpose: "any",
      })),
    },
    { headers: { "Content-Type": "application/manifest+json" } }
  );
}
