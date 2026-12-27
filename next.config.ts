import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // "Peluqueros" pasó a llamarse "Equipo": los links y accesos guardados siguen funcionando
  async redirects() {
    return [
      { source: "/admin/peluqueros", destination: "/admin/equipo", permanent: true },
      { source: "/admin/peluqueros/:id", destination: "/admin/equipo/:id", permanent: true },
    ];
  },
};

export default nextConfig;
