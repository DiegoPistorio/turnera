"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { guardarSena } from "./acciones";

const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

function aNumero(texto: string) {
  return Math.max(0, Math.round(Number(texto.replace(/\./g, "").replace(",", ".")) || 0));
}

export function SenaPanel({
  activaInicial,
  montoInicial,
  puedeActivar, // hay una cuenta de Mercado Pago vinculada
}: {
  activaInicial: boolean;
  montoInicial: number;
  puedeActivar: boolean;
}) {
  const [activa, setActiva] = useState(activaInicial);
  const [monto, setMonto] = useState(String(montoInicial));
  const [error, setError] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const ultimoGuardado = useRef({ activa: activaInicial, monto: montoInicial });

  function guardar(nuevaActiva: boolean, montoTexto: string) {
    const montoNum = aNumero(montoTexto);
    setActiva(nuevaActiva);
    setError(null);
    setGuardado(false);
    iniciar(async () => {
      const r = await guardarSena({ activa: nuevaActiva, monto: montoNum });
      if (r.error) {
        setActiva(ultimoGuardado.current.activa);
        setMonto(String(ultimoGuardado.current.monto));
        setError(r.error);
        return;
      }
      ultimoGuardado.current = { activa: nuevaActiva, monto: montoNum };
      setGuardado(true);
    });
  }

  return (
    <div className="mx-5 mt-8 rounded-2xl border border-borde bg-superficie p-5">
      <h2 className="text-lg font-semibold">Seña</h2>
      <p className="mt-1 text-sm text-suave">
        Se cobra con Mercado Pago al reservar y va directo a tu cuenta. Si la desactivás, el turno se confirma sin
        pagar nada.
      </p>

      {!activa && !puedeActivar && (
        <p className="mt-3 rounded-xl bg-peligro-suave px-4 py-3 text-sm font-medium text-peligro">
          Para cobrar seña, primero{" "}
          <Link href="/admin/mercadopago" className="underline underline-offset-2">
            vinculá tu Mercado Pago
          </Link>
          .
        </p>
      )}

      <label className="mt-4 flex items-center justify-between gap-4">
        <span className="font-medium">Pedir seña</span>
        <input
          type="checkbox"
          checked={activa}
          disabled={pendiente || (!activa && !puedeActivar)}
          onChange={(e) => guardar(e.target.checked, monto)}
          className="size-6 shrink-0 accent-[var(--color-acento)] disabled:opacity-40"
        />
      </label>

      {activa && (
        <label className="mt-4 block">
          <span className="text-sm font-medium">Monto de la seña</span>
          <div className="relative mt-1.5">
            <span className="pointer-events-none absolute left-4 top-1/2 mt-[3px] -translate-y-1/2 text-lg text-suave">
              $
            </span>
            <input
              value={monto}
              onChange={(e) => setMonto(e.target.value.replace(/[^\d.,]/g, ""))}
              onBlur={() => guardar(activa, monto)}
              disabled={pendiente}
              inputMode="numeric"
              aria-label="Monto de la seña"
              className="h-13 w-full rounded-xl border border-borde bg-fondo pl-9 text-lg tabular-nums outline-none focus:border-acento focus:ring-2 focus:ring-acento/20"
            />
          </div>
        </label>
      )}

      <p role="status" className="mt-3 min-h-5 text-sm text-suave">
        {pendiente ? "Guardando…" : guardado ? "Guardado." : ""}
      </p>
      {error && (
        <p role="alert" className="mt-1 rounded-xl bg-peligro-suave px-4 py-3 text-sm font-medium text-peligro">
          {error}
        </p>
      )}

      <p className="mt-4 text-sm text-suave">
        Lo que ve el cliente al reservar:{" "}
        {activa
          ? `paga una seña de ${pesos.format(aNumero(monto))} con Mercado Pago para confirmar el turno.`
          : "el turno queda confirmado al reservar, sin pagar nada."}
      </p>
    </div>
  );
}
