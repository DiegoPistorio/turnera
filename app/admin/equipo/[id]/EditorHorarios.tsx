"use client";

import type { DiaHorario, Franja, Semana } from "../acciones";

// Horario semanal de un profesional: para cada día, si atiende, en qué local (con más de uno) y uno o dos
// horarios ("+ Agregar un corte" para almorzar). En el estilo "spa", con el diseño de la demo de Maby.

const DIAS = [
  { n: 1, nombre: "Lunes" },
  { n: 2, nombre: "Martes" },
  { n: 3, nombre: "Miércoles" },
  { n: 4, nombre: "Jueves" },
  { n: 5, nombre: "Viernes" },
  { n: 6, nombre: "Sábado" },
  { n: 0, nombre: "Domingo" },
];
const PRIMERA = 6 * 60; // las horas que se ofrecen: de 6:00 a 23:30, cada media hora
const ULTIMA = 23 * 60 + 30;
const NUEVA: Franja = { desde: "10:00", hasta: "19:00" };

const aMin = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const aHora = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

// Las horas entre `min` y `max` cada media hora, más la elegida si no cae justo (ej. un horario viejo a las 9:15)
function opciones(elegida: string, min: number, max: number) {
  const horas: string[] = [];
  for (let m = min; m <= max; m += 30) horas.push(aHora(m));
  if (!horas.includes(elegida)) horas.push(elegida);
  return horas.sort();
}

export function EditorHorarios({
  semana,
  onChange,
  locales,
  spa,
}: {
  semana: Semana;
  onChange: (s: Semana) => void;
  locales: { id: number; nombre: string }[]; // los activos: con más de uno, cada día elige el suyo
  spa: boolean;
}) {
  const conLocales = locales.length > 1;

  function cambiarDia(n: number, dia: DiaHorario | null) {
    onChange(semana.map((d, i) => (i === n ? dia : d)));
  }

  // Un día que empieza a atender copia los horarios del primero que ya atiende (o de 10 a 19)
  function elegirLocal(n: number, valor: string) {
    const actual = semana[n];
    if (valor === "no") return cambiarDia(n, null);
    const local = conLocales ? Number(valor) : null;
    const modelo = DIAS.map((d) => semana[d.n]).find((d) => d);
    cambiarDia(n, { local, franjas: actual?.franjas ?? modelo?.franjas.map((f) => ({ ...f })) ?? [{ ...NUEVA }] });
  }

  function cambiarHora(n: number, i: number, campo: keyof Franja, valor: string) {
    const dia = semana[n]!;
    const franjas = dia.franjas.map((f) => ({ ...f }));
    franjas[i][campo] = valor;
    if (campo === "desde" && aMin(franjas[i].hasta) <= aMin(valor)) franjas[i].hasta = aHora(aMin(valor) + 30);
    // Que cada horario empiece después del anterior
    for (let j = 1; j < franjas.length; j++) {
      if (aMin(franjas[j].desde) <= aMin(franjas[j - 1].hasta)) franjas[j].desde = aHora(aMin(franjas[j - 1].hasta) + 30);
      if (aMin(franjas[j].hasta) <= aMin(franjas[j].desde)) franjas[j].hasta = aHora(Math.min(aMin(franjas[j].desde) + 30, ULTIMA));
    }
    cambiarDia(n, { ...dia, franjas });
  }

  // Parte el horario en dos dejando una hora libre en el medio (cerca de las 13)
  function agregarCorte(n: number) {
    const dia = semana[n]!;
    const desde = aMin(dia.franjas[0].desde);
    const hasta = aMin(dia.franjas[0].hasta);
    const corte = Math.min(Math.max(desde + 60, 13 * 60), hasta - 90);
    cambiarDia(n, {
      ...dia,
      franjas: [
        { desde: aHora(desde), hasta: aHora(corte) },
        { desde: aHora(corte + 60), hasta: aHora(hasta) },
      ],
    });
  }

  // Quitar el corte une ese horario con el anterior
  function quitarCorte(n: number, i: number) {
    const dia = semana[n]!;
    const franjas = dia.franjas.filter((_, j) => j !== i).map((f) => ({ ...f }));
    franjas[i - 1].hasta = dia.franjas[i].hasta;
    cambiarDia(n, { ...dia, franjas });
  }

  const select = spa
    ? "h-10 rounded-[10px] border border-borde bg-superficie px-2 text-[15px] tabular-nums"
    : "h-11 rounded-xl border border-borde bg-superficie px-2.5 text-base tabular-nums";

  return (
    <div className={`overflow-hidden border border-borde ${spa ? "mt-3 rounded-2xl" : "mt-2 rounded-2xl bg-superficie"}`}>
      {DIAS.map(({ n, nombre }) => {
        const dia = semana[n];
        const valor = !dia ? "no" : conLocales ? (dia.local === null ? "elegir" : String(dia.local)) : "si";
        return (
          <div
            key={n}
            className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-borde last:border-b-0 ${
              spa ? "px-3.5 py-[11px] text-[15px]" : "px-4 py-3"
            }`}
          >
            <span className={`flex-[1_0_90px] ${spa ? "font-medium" : "font-semibold"} ${dia ? "" : "text-suave"}`}>
              {nombre}
            </span>
            <select
              value={valor}
              onChange={(e) => elegirLocal(n, e.target.value)}
              aria-label={conLocales ? `Local del ${nombre.toLowerCase()}` : `¿Atiende el ${nombre.toLowerCase()}?`}
              className={select}
            >
              <option value="no">No atiende</option>
              {conLocales ? (
                <>
                  {valor === "elegir" && (
                    <option value="elegir" disabled>
                      Elegí el local
                    </option>
                  )}
                  {locales.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.nombre}
                    </option>
                  ))}
                </>
              ) : (
                <option value="si">Atiende</option>
              )}
            </select>

            {dia?.franjas.map((f, i) => {
              const min = i > 0 ? aMin(dia.franjas[i - 1].hasta) + 30 : PRIMERA;
              const max = i < dia.franjas.length - 1 ? aMin(dia.franjas[i + 1].desde) - 30 : ULTIMA;
              return (
                <span key={i} className="flex flex-[1_0_100%] items-center justify-end gap-1.5 text-suave">
                  {i > 0 && "y de "}
                  <select
                    value={f.desde}
                    onChange={(e) => cambiarHora(n, i, "desde", e.target.value)}
                    aria-label={`${nombre}: desde`}
                    className={select}
                  >
                    {opciones(f.desde, min, max - 30).map((h) => (
                      <option key={h}>{h}</option>
                    ))}
                  </select>
                  a
                  <select
                    value={f.hasta}
                    onChange={(e) => cambiarHora(n, i, "hasta", e.target.value)}
                    aria-label={`${nombre}: hasta`}
                    className={select}
                  >
                    {opciones(f.hasta, aMin(f.desde) + 30, max).map((h) => (
                      <option key={h}>{h}</option>
                    ))}
                  </select>
                  {i > 0 && (
                    <button
                      type="button"
                      onClick={() => quitarCorte(n, i)}
                      aria-label={`${nombre}: quitar el corte`}
                      className={`ml-1 grid size-9 shrink-0 place-items-center border border-borde text-suave ${
                        spa ? "rounded-[10px]" : "rounded-xl"
                      }`}
                    >
                      ✕
                    </button>
                  )}
                </span>
              );
            })}

            {dia && dia.franjas.length === 1 && aMin(dia.franjas[0].hasta) - aMin(dia.franjas[0].desde) >= 120 && (
              <button
                type="button"
                onClick={() => agregarCorte(n)}
                className={`flex-[1_0_100%] text-right text-sm ${spa ? "text-acento-claro" : "font-semibold text-acento"}`}
              >
                + Agregar un corte
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
