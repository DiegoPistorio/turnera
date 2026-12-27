"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { guardarLocal, type DatosLocal } from "../acciones";

const campo =
  "mt-1.5 h-13 w-full rounded-xl border border-borde bg-superficie px-4 text-lg outline-none placeholder:text-suave/50 focus:border-acento focus:ring-2 focus:ring-acento/20";

export function LocalForm({ inicial }: { inicial: DatosLocal }) {
  const router = useRouter();
  const [nombre, setNombre] = useState(inicial.nombre);
  const [direccion, setDireccion] = useState(inicial.direccion);
  const [activo, setActivo] = useState(inicial.activo);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar() {
    setError(null);
    iniciar(async () => {
      const r = await guardarLocal({ id: inicial.id, nombre, direccion, activo });
      if (r.error) {
        setError(r.error);
        return;
      }
      router.push("/admin/locales");
      router.refresh();
    });
  }

  return (
    <div className="space-y-7 px-5 pb-40 pt-4">
      <label className="block">
        <span className="text-sm font-medium">Barrio o nombre</span>
        <span className="ml-2 text-sm text-suave">lo ve el cliente</span>
        <input
          value={nombre}
          onChange={(e) => setNombre(e.target.value)}
          maxLength={60}
          placeholder="Ej: Villa Ballester"
          className={campo}
        />
      </label>

      <label className="block">
        <span className="text-sm font-medium">Dirección</span>
        <span className="ml-2 text-sm text-suave">opcional</span>
        <input
          value={direccion}
          onChange={(e) => setDireccion(e.target.value)}
          maxLength={100}
          placeholder="Calle y número"
          className={campo}
        />
      </label>

      <label className="flex items-center justify-between gap-4 rounded-2xl border border-borde bg-superficie px-4 py-3">
        <span>
          <span className="block font-semibold">Activo</span>
          <span className="text-sm text-suave">Si lo desactivás, deja de aparecer para reservar.</span>
        </span>
        <input
          type="checkbox"
          checked={activo}
          onChange={(e) => setActivo(e.target.checked)}
          className="size-6 shrink-0 accent-[var(--color-acento)]"
        />
      </label>

      <div
        className="fixed inset-x-0 bottom-0 border-t border-borde bg-fondo/95 px-5 pt-3 backdrop-blur"
        style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
      >
        <div className="mx-auto max-w-2xl">
          {error && (
            <p role="alert" className="mb-3 rounded-xl bg-peligro-suave px-4 py-3 text-sm font-medium text-peligro">
              {error}
            </p>
          )}
          <button
            onClick={guardar}
            disabled={pendiente}
            className="h-14 w-full rounded-2xl bg-acento text-lg font-semibold text-sobre-acento transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {pendiente ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </div>
  );
}
