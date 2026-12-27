import type { Metadata, Viewport } from "next";
import { Barlow, Barlow_Condensed } from "next/font/google";
import { negocio } from "@/lib/negocio";
import "./globals.css";

const barlow = Barlow({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-barlow",
});

const barlowCondensed = Barlow_Condensed({
  subsets: ["latin"],
  weight: ["600", "700"],
  variable: "--font-barlow-condensed",
});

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

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#000000",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${barlow.variable} ${barlowCondensed.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
