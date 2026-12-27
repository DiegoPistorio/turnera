"use client";

import { useEffect, useState, useTransition } from "react";
import { ZONA_HORARIA } from "@/lib/zona-horaria";
import { aceptarCambio, elegirOtroCambio, rechazarCambio } from "./acciones";

type Profesional = { id: number; nombre: string; color: string };
type Slot = { inicio: string; hora: string; local: number | null };

const TZ = ZONA_HORARIA;

function proximosDias(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.now() + i * 86_400_000);
    return {
      iso: d.toLocaleDateString("en-CA", { timeZone: TZ }),
      etiqueta:
        i === 0
          ? "Hoy"
          : i === 1
            ? "Mañana"
            : d.toLocaleDateString("es-AR", { weekday: "short", timeZone: TZ }).replace(".", ""),
      numero: d.toLocaleDateString("es-AR", { day: "numeric", timeZone: TZ }),
    };
  });
}

const principal =
  "flex h-14 w-full items-center justify-center rounded-2xl bg-acento text-lg font-semibold text-sobre-acento disabled:opacity-50";
const secundario =
  "flex h-14 w-full items-center justify-center rounded-2xl border border-borde bg-superficie text-lg font-semibold disabled:opacity-50";

// Botones de "Mi turno" cuando el negocio propuso otro horario
export function RespuestaCambio({
  token,
  servicioId,
  profesionalId,
  sena,
  diasVisibles,
  locales,
}: {
  token: string;
  servicioId: number;
  profesionalId: number; // el del horario propuesto: arranca elegido
  sena: string | null; // monto formateado si hay seña cobrada
  diasVisibles: number;
  locales: Record<number, string> | null; // con más de un local, se muestra en cuál cae el horario
}) {
  const [modo, setModo] = useState<"botones" | "otro" | "cancelar">("botones");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function hacer(accion: () => Promise<{ error?: string }>) {
    setError(null);
    iniciar(async () => {
      const r = await accion();
      if (r.error) setError(r.error);
    });
  }

  const aviso = error && (
    <p role="alert" className="rounded-xl bg-peligro-suave px-4 py-3 text-sm font-medium text-peligro">
      {error}
    </p>
  );

  if (modo === "otro") {
    return (
      <OtroHorario
        token={token}
        servicioId={servicioId}
        profesionalInicial={profesionalId}
        diasVisibles={diasVisibles}
        locales={locales}
        pendiente={pendiente}
        aviso={aviso}
        onConfirmar={(prof, slot) => hacer(() => elegirOtroCambio(token, prof, slot.inicio))}
        onVolver={() => {
          setError(null);
          setModo("botones");
        }}
      />
    );
  }

  if (modo === "cancelar") {
    return (
      <div className="space-y-3 rounded-2xl border border-peligro/40 bg-peligro-suave p-4">
        <p className="font-semibold">¿Cancelar el turno?</p>
        <p className="text-sm text-suave">
          {sena
            ? `Te devolvemos la seña de ${sena} por Mercado Pago. Según cómo pagaste, puede tardar unos días en verse.`
            : "El turno se cancela y no tenés que pagar nada."}
        </p>
        {aviso}
        <div className="flex gap-2">
          <button
            disabled={pendiente}
            onClick={() => hacer(() => rechazarCambio(token))}
            className="h-12 flex-1 rounded-xl bg-peligro font-semibold text-white disabled:opacity-50"
          >
            {pendiente ? "Cancelando…" : "Sí, cancelar"}
          </button>
          <button
            disabled={pendiente}
            onClick={() => setModo("botones")}
            className="h-12 flex-1 rounded-xl border border-borde bg-superficie font-semibold"
          >
            No
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {aviso}
      <button disabled={pendiente} onClick={() => hacer(() => aceptarCambio(token))} className={principal}>
        {pendiente ? "Guardando…" : "Acepto el nuevo horario"}
      </button>
      <button disabled={pendiente} onClick={() => setModo("otro")} className={secundario}>
        Prefiero otro horario
      </button>
      <button
        disabled={pendiente}
        onClick={() => setModo("cancelar")}
        className="flex h-14 w-full items-center justify-center rounded-2xl text-lg font-semibold text-peligro"
      >
        Cancelar el turno
      </button>
    </div>
  );
}

function OtroHorario({
  token,
  servicioId,
  profesionalInicial,
  diasVisibles,
  locales,
  pendiente,
  aviso,
  onConfirmar,
  onVolver,
}: {
  token: string;
  servicioId: number;
  profesionalInicial: number;
  diasVisibles: number;
  locales: Record<number, string> | null;
  pendiente: boolean;
  aviso: React.ReactNode;
  onConfirmar: (profesionalId: number, slot: Slot) => void;
  onVolver: () => void;
}) {
  const [dias] = useState(() => proximosDias(diasVisibles));
  const [profesionales, setProfesionales] = useState<Profesional[] | null>(null);
  const [profesionalId, setProfesionalId] = useState(profesionalInicial);
  const [fecha, setFecha] = useState(dias[0].iso);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [slot, setSlot] = useState<Slot | null>(null);

  useEffect(() => {
    fetch(`/api/profesionales?servicio=${servicioId}`)
      .then((r) => r.json())
      .then((d) => {
        const lista: Profesional[] = d.profesionales ?? [];
        setProfesionales(lista);
        // Si el del horario propuesto ya no está, arranca con el primero
        if (lista.length && !lista.some((p) => p.id === profesionalInicial)) setProfesionalId(lista[0].id);
      })
      .catch(() => setProfesionales([]));
  }, [servicioId, profesionalInicial]);

  useEffect(() => {
    let cancelado = false;
    setSlots(null);
    setSlot(null);
    fetch(`/api/disponibilidad?profesional=${profesionalId}&servicio=${servicioId}&fecha=${fecha}&turno=${token}&para=reserva`)
      .then((r) => r.json())
      .then((d) => !cancelado && setSlots(d.slots ?? []))
      .catch(() => !cancelado && setSlots([]));
    return () => {
      cancelado = true;
    };
  }, [profesionalId, servicioId, fecha, token]);

  const chip = (activo: boolean) =>
    `rounded-xl border px-4 py-2.5 font-semibold ${
      activo ? "border-acento bg-acento text-sobre-acento" : "border-borde bg-superficie"
    }`;

  return (
    <div className="space-y-6">
      {profesionales && profesionales.length > 1 && (
        <section>
          <h2 className="text-lg font-semibold">¿Con quién?</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {profesionales.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={profesionalId === p.id}
                onClick={() => setProfesionalId(p.id)}
                className={chip(profesionalId === p.id)}
              >
                {p.nombre}
              </button>
            ))}
          </div>
        </section>
      )}

      <section>
        <h2 className="text-lg font-semibold">¿Qué día?</h2>
        <div className="sin-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
          {dias.map((d) => (
            <button
              key={d.iso}
              type="button"
              aria-pressed={fecha === d.iso}
              onClick={() => setFecha(d.iso)}
              className={`flex w-16 shrink-0 flex-col items-center rounded-xl border py-2 ${
                fecha === d.iso ? "border-acento bg-acento text-sobre-acento" : "border-borde bg-superficie"
              }`}
            >
              <span className="text-xs capitalize">{d.etiqueta}</span>
              <span className="text-xl font-bold tabular-nums">{d.numero}</span>
            </button>
          ))}
        </div>
      </section>

      <section>
        <h2 className="text-lg font-semibold">¿A qué hora?</h2>
        {slots === null ? (
          <p className="mt-3 text-sm text-suave">Buscando horarios…</p>
        ) : slots.length === 0 ? (
          <p className="mt-3 text-sm text-suave">No hay horarios libres ese día. Probá con otro.</p>
        ) : (
          <div className="mt-3 grid grid-cols-4 gap-2">
            {locales && slots[0].local !== null && locales[slots[0].local] && (
              <p className="col-span-4 text-sm text-suave">En {locales[slots[0].local]}</p>
            )}
            {slots.map((s) => (
              <button
                key={s.inicio}
                type="button"
                aria-pressed={slot?.inicio === s.inicio}
                onClick={() => setSlot(s)}
                className={`h-11 rounded-xl border font-semibold tabular-nums ${
                  slot?.inicio === s.inicio ? "border-acento bg-acento text-sobre-acento" : "border-borde bg-superficie"
                }`}
              >
                {s.hora}
              </button>
            ))}
          </div>
        )}
      </section>

      <div className="space-y-3">
        {aviso}
        <button
          disabled={pendiente || !slot}
          onClick={() => slot && onConfirmar(profesionalId, slot)}
          className={principal}
        >
          {pendiente ? "Guardando…" : slot ? `Confirmar las ${slot.hora}` : "Elegí un horario"}
        </button>
        <button disabled={pendiente} onClick={onVolver} className={secundario}>
          Volver
        </button>
      </div>
    </div>
  );
}
