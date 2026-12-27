// Textos de los locales, para el servidor y el navegador (sin acceso a la base)

export type Local = { id: number; nombre: string; direccion: string };

// "Villa Ballester, Marengo 4400", o solo el nombre si todavía no tiene dirección
export const textoLocal = (l: { nombre: string; direccion: string }) =>
  l.direccion ? `${l.nombre}, ${l.direccion}` : l.nombre;

const DIAS_PLURAL = ["domingos", "lunes", "martes", "miércoles", "jueves", "viernes", "sábados"];

// [1, 3, 5] → "lunes, miércoles y viernes" (de lunes a domingo)
export function listaDias(dias: number[]) {
  const nombres = [1, 2, 3, 4, 5, 6, 0].filter((d) => dias.includes(d)).map((d) => DIAS_PLURAL[d]);
  return nombres.length > 1 ? `${nombres.slice(0, -1).join(", ")} y ${nombres.at(-1)}` : (nombres[0] ?? "");
}
