import type { Metadata, Viewport } from "next";
import { negocio } from "@/lib/negocio";
import { tipografias } from "@/lib/tipografias";
import "./globals.css";

// Los datos del negocio se leen al arrancar (variable NEGOCIO), no al compilar: ninguna página se arma de antemano
export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  const { nombre, nombreApp } = negocio();
  return {
    title: `Turnos | ${nombre}`,
    description: `Reservá tu turno en ${nombre}`,
    icons: { icon: "/iconos/icon-cliente-512.png" },
    appleWebApp: {
      capable: true,
      title: nombreApp.cliente,
      statusBarStyle: "black",
    },
  };
}

export function generateViewport(): Viewport {
  return {
    width: "device-width",
    initialScale: 1,
    viewportFit: "cover",
    themeColor: negocio().colores.fondo,
  };
}

// Un fondo claro u oscuro decide cómo se ven el calendario, el reloj y el scroll nativos
function esOscuro(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  const { colores, tipografias: juego, estilo: estiloVisual } = negocio();
  const estilo = {
    "--negocio-fondo": colores.fondo,
    "--negocio-superficie": colores.superficie,
    "--negocio-texto": colores.texto,
    "--negocio-texto-suave": colores.textoSuave,
    "--negocio-borde": colores.borde,
    "--negocio-acento": colores.acento,
    "--negocio-acento-suave": colores.acentoSuave,
    "--negocio-acento-claro": colores.acentoClaro,
    "--negocio-sobre-acento": colores.sobreAcento,
    ...tipografias(juego),
    colorScheme: esOscuro(colores.fondo) ? "dark" : "light",
  } as React.CSSProperties;

  return (
    <html lang="es" data-estilo={estiloVisual} style={estilo}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
