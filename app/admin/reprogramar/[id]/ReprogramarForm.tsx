"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { proponerCambio } from "../../acciones";

export type ProfesionalOpcion = { id: number; nombre: string; color: string };
type Slot = { inicio: string; hora: string; local: number | null };

const campo =
  "mt-3 h-13 w-full rounded-xl border border-borde bg-superficie px-4 text-lg outline-none focus:border-acento focus:ring-2 focus:ring-acento/20";

export function ReprogramarForm({
  turnoId,
  token,
  servicioId,
  profesionales,
  profesionalInicial,
  fechaInicial,
  esperando,
  locales,
}: {
  turnoId: number;
  token: string;
  servicioId: number;
  profesionales: ProfesionalOpcion[];
  profesionalInicial: number;
  fechaInicial: string;
  esperando: boolean; // ya tiene un cambio sin responder: se reemplaza por el nuevo
  locales: Record<number, string> | null; // con más de un local, se muestra en cuál cae el horario
}) {
  const [profesionalId, setProfesionalId] = useState(profesionalInicial);
  const [fecha, setFecha] = useState(fechaInicial);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [elegido, setElegido] = useState<Slot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [whatsapp, setWhatsapp] = useState<string | null>(null);
  const [guardando, iniciar] = useTransition();

  useEffect(() => {
    let cancelado = false;
    setSlots(null);
    fetch(`/api/disponibilidad?profesional=${profesionalId}&servicio=${servicioId}&fecha=${fecha}&turno=${token}`)
      .then((r) => r.json())
      .then((d) => !cancelado && setSlots(d.slots ?? []))
      .catch(() => !cancelado && setSlots([]));
    return () => {
      cancelado = true;
    };
  }, [profesionalId, servicioId, fecha, token]);

  function proponer() {
    setError(null);
    if (!elegido) {
      setError("Elegí el horario nuevo.");
      return;
    }
    iniciar(async () => {
      const r = await proponerCambio(turnoId, profesionalId, elegido.inicio);
      if (r.error) setError(r.error);
      else setWhatsapp(r.whatsapp ?? null);
    });
  }

  // Listo: falta que el profesional le avise al cliente
  if (whatsapp) {
    return (
      <div className="space-y-4 px-5 pt-8">
        <div className="rounded-2xl border border-acento/40 bg-acento-suave p-4">
          <p className="font-semibold">Horario reservado para el cliente</p>
          <p className="mt-1 text-sm text-suave">
            Ahora avisale por WhatsApp. En el mensaje va su link para aceptar el cambio, elegir otro horario o cancelar.
            Si no responde a tiempo, el turno se cancela y se le devuelve la seña.
          </p>
        </div>
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="flex h-14 items-center justify-center rounded-2xl bg-acento text-lg font-semibold text-sobre-acento"
        >
          Avisar por WhatsApp
        </a>
        <Link
          href={`/admin?fecha=${fecha}`}
          className="flex h-14 items-center justify-center rounded-2xl border border-borde bg-superficie text-lg font-semibold"
        >
          Volver a la agenda
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-8 px-5 pb-36 pt-6">
      {esperando && (
        <p className="rounded-xl bg-amber-400/15 px-4 py-3 text-sm text-amber-300">
          Este turno ya tiene un cambio de horario esperando respuesta. Si elegís otro, reemplaza al anterior y tenés que
          volver a avisarle.
        </p>
      )}

      {profesionales.length > 1 && (
        <section>
          <h2 className="text-lg font-semibold">¿Quién lo atiende?</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {profesionales.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={profesionalId === p.id}
                onClick={() => {
                  setProfesionalId(p.id);
                  setElegido(null);
                }}
                className={`rounded-xl border px-4 py-2.5 font-semibold ${
                  profesionalId === p.id ? "border-acento bg-acento text-sobre-acento" : "border-borde bg-superficie"
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="size-3 rounded-full" style={{ backgroundColor: p.color }} />
                  {p.nombre}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="text-lg font-semibold">Día y horario nuevos</h2>
        <input
          type="date"
          value={fecha}
          onChange={(e) => {
            setFecha(e.target.value);
            setElegido(null);
          }}
          className={campo}
        />
        {slots === null ? (
          <p className="mt-4 text-sm text-suave">Buscando horarios…</p>
        ) : slots.length === 0 ? (
          <p className="mt-4 text-sm text-suave">No hay horarios libres ese día. Probá con otro.</p>
        ) : (
          <div className="mt-4 grid grid-cols-4 gap-2">
            {locales && slots[0].local !== null && locales[slots[0].local] && (
              <p className="col-span-4 text-sm text-suave">En {locales[slots[0].local]}</p>
            )}
            {slots.map((s) => (
              <button
                key={s.inicio}
                type="button"
                onClick={() => setElegido(s)}
                aria-pressed={elegido?.inicio === s.inicio}
                className={`h-11 rounded-xl border font-semibold tabular-nums ${
                  elegido?.inicio === s.inicio ? "border-acento bg-acento text-sobre-acento" : "border-borde bg-superficie"
                }`}
              >
                {s.hora}
              </button>
            ))}
          </div>
        )}
      </section>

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
            onClick={proponer}
            disabled={guardando}
            className="h-14 w-full rounded-2xl bg-acento text-lg font-semibold text-sobre-acento transition-transform active:scale-[0.98] disabled:opacity-60"
          >
            {guardando ? "Guardando…" : elegido ? `Proponer las ${elegido.hora}` : "Proponer horario"}
          </button>
        </div>
      </div>
    </div>
  );
}
