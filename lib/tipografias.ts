import { Barlow, Barlow_Condensed, Cinzel, Cormorant_Garamond, DM_Sans, Inter, Jost, Montserrat, Playfair_Display } from "next/font/google";
import type { Negocio } from "@/lib/negocio";

// Juegos de tipografías que puede elegir un negocio en su config (campo "tipografias").
// next/font necesita declararlas todas al compilar; sin preload, el navegador baja solo las que se usan.
// (next/font pide las opciones escritas en cada una, sin variables)
const barlow = Barlow({ subsets: ["latin"], display: "swap", preload: false, weight: ["400", "500", "600", "700"] });
const barlowCondensed = Barlow_Condensed({ subsets: ["latin"], display: "swap", preload: false, weight: ["600", "700"] });
const jost = Jost({ subsets: ["latin"], display: "swap", preload: false });
const cormorant = Cormorant_Garamond({ subsets: ["latin"], display: "swap", preload: false, weight: ["500", "600", "700"] });
const cinzel = Cinzel({ subsets: ["latin"], display: "swap", preload: false, weight: ["500", "600"] });
const inter = Inter({ subsets: ["latin"], display: "swap", preload: false });
const montserrat = Montserrat({ subsets: ["latin"], display: "swap", preload: false });
const dmSans = DM_Sans({ subsets: ["latin"], display: "swap", preload: false });
const playfair = Playfair_Display({ subsets: ["latin"], display: "swap", preload: false });

type Fuente = typeof barlow;

// texto: el de todos los días · titulo: títulos · mayusculas: nombre del negocio y títulos de categoría en el
// estilo "spa", siempre en mayúsculas espaciadas
const JUEGOS: Record<Negocio["tipografias"], { texto: Fuente; titulo: Fuente; mayusculas: Fuente }> = {
  barlow: { texto: barlow, titulo: barlowCondensed, mayusculas: barlowCondensed },
  "jost-cormorant": { texto: jost, titulo: cormorant, mayusculas: cinzel },
  "inter-montserrat": { texto: inter, titulo: montserrat, mayusculas: montserrat },
  "dmsans-playfair": { texto: dmSans, titulo: playfair, mayusculas: playfair },
};

// Las variables que leen --font-sans, --font-titulo y --font-mayusculas de globals.css
export function tipografias(juego: Negocio["tipografias"]) {
  const { texto, titulo, mayusculas } = JUEGOS[juego];
  return {
    "--fuente-texto": texto.style.fontFamily,
    "--fuente-titulo": titulo.style.fontFamily,
    "--fuente-mayusculas": mayusculas.style.fontFamily,
  };
}
