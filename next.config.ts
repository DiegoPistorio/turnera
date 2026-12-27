import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "Peluqueros" pasó a llamarse "Equipo": los links y accesos guardados siguen funcionando
  async redirects() {
    return [
      { source: "/admin/peluqueros", destination: "/admin/equipo", permanent: true },
      { source: "/admin/peluqueros/:id", destination: "/admin/equipo/:id", permanent: true },
    ];
  },
  // El logo y los íconos estaban sueltos en public/: las apps ya instaladas los siguen encontrando
  async rewrites() {
    return [
      {
        source: "/:archivo(logo|icon-cliente-192|icon-cliente-512|apple-icon-cliente|icon-panel-192|icon-panel-512|apple-icon-panel).png",
        destination: "/iconos/:archivo.png",
      },
    ];
  },
};

export default nextConfig;
