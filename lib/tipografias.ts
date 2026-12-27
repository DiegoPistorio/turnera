import { Barlow, Barlow_Condensed, Cormorant_Garamond, DM_Sans, Inter, Jost, Montserrat, Playfair_Display } from "next/font/google";
import type { Negocio } from "@/lib/negocio";

// Juegos de tipografías que puede elegir un negocio en su config (campo "tipografias").
// next/font necesita declararlas todas al compilar; sin preload, el navegador baja solo las que se usan.
// (next/font pide las opciones escritas en cada una, sin variables)
const barlow = Barlow({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "500", "600", "700"] });
const barlowCondensed = Barlow_Condensed({ subsets: ["latin"], display: "swap", preload: false, weight: ["600", "700"] });
const jost = Jost({ subsets: ["latin"], display: "swap", preload: false });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], display: "swap", preload: false, weight: ["500", "600", "700"] });
const inter = Inter({ subsets: ["latin"], display: "swap", preload: false });
const montserrat = Montserrat({ subsets: ["latin"], display: "swap", preload: false });
const dmSans = DM_Sans({ subsets: ["latin"], display: "swap", preload: false });
const playfair = Playfair_Display({ subsets: ["latin"], display: "swap", preload: false });

type Fuente = typeof barlow;

// texto: el de todos los días · titulo: títulos y nombre del negocio
const JUEGOS: Record<Negocio["tipografias"], { texto: Fuente; titulo: Fuente }> = {
  barlow: { texto: barlow, titulo: barlowCondensed },
  "jost-cormorant": { texto: jost, titulo: cormorant },
  "inter-montserrat": { texto: inter, titulo: montserrat },
  "dmsans-playfair": { texto: dmSans, titulo: playfair },
};

// Las variables que leen --font-sans y --font-titulo de globals.css
export function tipografias(juego: Negocio["tipografias"]) {
  const { texto, titulo } = JUEGOS[juego];
  return { "--fuente-texto": texto.style.fontFamily, "--fuente-titulo": titulo.style.fontFamily };
}
