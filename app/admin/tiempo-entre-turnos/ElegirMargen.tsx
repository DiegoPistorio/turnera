"use client";

import { useState, useTransition } from "react";
import { guardarMargen } from "./acciones";

const MARGENES = [0, 10, 15, 30];

export function ElegirMargen({ actual }: { actual: number }) {
  const [elegido, setElegido] = useState(actual);
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [pendiente, iniciar] = useTransition();

  function elegir(minutos: number) {
    const anterior = elegido;
    setElegido(minutos);
    setError(null);
    setGuardado(false);
    iniciar(async () => {
      const r = await guardarMargen(minutos);
      if (r.error) {
        setElegido(anterior);
        setError(r.error);
      } else setGuardado(true);
    });
  }

  return (
    <div className="px-5 pt-5">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tiempo entre turnos">
        {MARGENES.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => elegir(m)}
            disabled={pendiente}
            aria-pressed={elegido === m}
            className={`h-13 rounded-xl border text-lg font-semibold ${
              elegido === m ? "border-acento bg-acento text-sobre-acento" : "border-borde bg-superficie"
            }`}
          >
            {m === 0 ? "Sin pausa" : `${m} min`}
          </button>
        ))}
      </div>
      <p role="status" className="mt-3 min-h-5 text-sm text-suave">
        {pendiente ? "Guardando…" : guardado ? "Guardado." : ""}
      </p>
      {error && (
        <p role="alert" className="mt-1 rounded-xl bg-peligro-suave px-4 py-3 text-sm font-medium text-peligro">
          {error}
        </p>
      )}
    </div>
  );
}
