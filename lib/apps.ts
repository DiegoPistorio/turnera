import type { Metadata } from "next";
import { negocio } from "@/lib/negocio";

// Las dos apps instalables: cada pantalla declara a cuál pertenece.
// Manifiestos e íconos los sirven rutas que leen el config del negocio (app/manifest-*, app/iconos).
export function appCliente(): Metadata {
  return {
    manifest: "/manifest-cliente.webmanifest",
    icons: { icon: "/iconos/icon-cliente-512.png", apple: "/iconos/apple-icon-cliente.png" },
    appleWebApp: { capable: true, title: negocio().nombreApp.cliente, statusBarStyle: "black" },
  };
}

export function appPanel(): Metadata {
  return {
    manifest: "/manifest-panel.webmanifest",
    icons: { icon: "/iconos/icon-cliente-512.png", apple: "/iconos/apple-icon-panel.png" },
    appleWebApp: { capable: true, title: negocio().nombreApp.panel, statusBarStyle: "black" },
  };
}
