"use client";

import { useEffect, useState } from "react";
import { ZONA_HORARIA } from "@/lib/zona-horaria";
import type { Negocio } from "@/lib/negocio";
import { listaDias, textoLocal, type Local } from "@/lib/locales";

type Servicio = {
  id: number;
  nombre: string;
  descripcion: string | null;
  duracion_min: number;
  precio: string;
  categoria: string | null;
};
type Profesional = { id: number; nombre: string; color: string };
type Slot = { inicio: string; hora: string };
// dias: los días de la semana que se atiende ahí (0 = domingo); porProfesional: los de cada uno
export type LocalReserva = Local & { dias: number[]; porProfesional: Record<number, number[]> };

const TZ = ZONA_HORARIA;
const pesos = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});
// Los pasos se numeran así; el de los locales (4) va después del servicio, cuando hay más de un local
const TITULOS = ["¿Qué servicio querés?", "¿Con quién?", "¿Cuándo?", "Último paso", "¿En qué local?"];
const CUALQUIERA: Profesional = { id: 0, nombre: "El primero disponible", color: "" };

function proximosDias(n: number) {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.now() + i * 86_400_000);
    const etiqueta =
      i === 0
        ? "Hoy"
        : i === 1
          ? "Mañana"
          : d.toLocaleDateString("es-AR", { weekday: "short", timeZone: TZ }).replace(".", "");
    return {
      iso: d.toLocaleDateString("en-CA", { timeZone: TZ }),
      etiqueta,
      numero: d.toLocaleDateString("es-AR", { day: "numeric", timeZone: TZ }),
    };
  });
}

const diaSemana = (iso: string) => new Date(`${iso}T12:00:00-03:00`).getUTCDay();

function fechaLarga(iso: string) {
  return new Date(`${iso}T12:00:00-03:00`).toLocaleDateString("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: TZ,
  });
}

// Con categorías, la lista se agrupa en el orden en que aparecen; los servicios sin categoría van al final
function agrupar(servicios: Servicio[], usarCategorias: boolean) {
  if (!usarCategorias || !servicios.some((s) => s.categoria)) return [{ titulo: null, lista: servicios }];
  const grupos = new Map<string, Servicio[]>();
  for (const s of servicios) {
    const c = s.categoria?.trim() || "Otros";
    grupos.set(c, [...(grupos.get(c) ?? []), s]);
  }
  const otros = grupos.get("Otros");
  grupos.delete("Otros");
  if (otros) grupos.set("Otros", otros);
  return [...grupos].map(([titulo, lista]) => ({ titulo, lista }));
}

// "11 5889 3505" → "5491158893505" para wa.me
function numeroWhatsapp(n: string) {
  const d = n.replace(/\D/g, "");
  return d.startsWith("54") ? d : `549${d.slice(-10)}`;
}

// Los datos del negocio llegan del servidor (page.tsx): este componente corre en el navegador.
// El estilo "spa" es el diseño de la demo de Maby; los demás estilos se ven como siempre.
export function Reserva({
  marca,
  diasVisibles,
  estilo,
  sena,
  profesionalUnico,
  locales,
  categorias,
  comentario: pedirComentario,
  politica,
  consultas,
}: {
  marca: React.ReactNode;
  diasVisibles: number;
  estilo: Negocio["estilo"];
  sena: Negocio["sena"];
  profesionalUnico: Profesional | null; // si está, no se pregunta "¿Con quién?"
  locales: LocalReserva[] | null; // con dos o más, se pregunta "¿En qué local?"; null = no se pregunta
  categorias: boolean;
  comentario: boolean;
  politica: string | null; // texto para el último paso, o null si no se muestra
  consultas: { whatsapp: string; instagram: string } | null;
}) {
  const spa = estilo === "spa";
  // Pasos que se muestran: con el de los locales si hay más de uno, sin el de "¿Con quién?" si hay un solo profesional
  const pasos = [0, ...(locales ? [4] : []), ...(profesionalUnico ? [] : [1]), 2, 3];
  const siguiente = (p: number) => pasos[pasos.indexOf(p) + 1];

  const [paso, setPaso] = useState(0);
  const [dias] = useState(() => proximosDias(diasVisibles));

  const [servicios, setServicios] = useState<Servicio[] | null>(null);
  const [profesionales, setProfesionales] = useState<Profesional[] | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);

  const [servicio, setServicio] = useState<Servicio | null>(null);
  const [profesional, setProfesional] = useState<Profesional | null>(null);
  const [local, setLocal] = useState<LocalReserva | null>(null);
  const [fecha, setFecha] = useState(dias[0].iso);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [nota, setNota] = useState("");

  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/servicios")
      .then((r) => r.json())
      .then((d) => setServicios(d.servicios ?? []))
      .catch(() => setServicios([]));
  }, []);

  useEffect(() => {
    if (!servicio || profesionalUnico) return;
    setProfesionales(null);
    fetch(`/api/profesionales?servicio=${servicio.id}${local ? `&local=${local.id}` : ""}`)
      .then((r) => r.json())
      .then((d) => setProfesionales(d.profesionales ?? []))
      .catch(() => setProfesionales([]));
  }, [servicio, profesionalUnico, local]);

  useEffect(() => {
    if (!servicio || !profesional || paso !== 2) return;
    let cancelado = false;
    setSlots(null);
    fetch(
      `/api/disponibilidad?profesional=${profesional.id}&servicio=${servicio.id}&fecha=${fecha}&para=reserva${
        local ? `&local=${local.id}` : ""
      }`
    )
      .then((r) => r.json())
      .then((d) => !cancelado && setSlots(d.slots ?? []))
      .catch(() => !cancelado && setSlots([]));
    return () => {
      cancelado = true;
    };
  }, [servicio, profesional, local, fecha, paso]);

  // Con un local elegido, solo se pueden elegir los días que se atiende ahí (los de ese profesional, si se eligió uno)
  const diasDelLocal = (l: LocalReserva | null, p: Profesional | null) =>
    !l ? null : p && p.id !== 0 ? (l.porProfesional[p.id] ?? []) : l.dias;
  const diasHabilitados = diasDelLocal(local, profesional);
  const habilitado = (iso: string) => !diasHabilitados || diasHabilitados.includes(diaSemana(iso));

  // Al llegar a "¿Cuándo?" con un local, arranca en el primer día que se atiende ahí
  function irAlCalendario(l: LocalReserva | null, p: Profesional | null) {
    const permitidos = diasDelLocal(l, p);
    if (permitidos && !permitidos.includes(diaSemana(fecha))) {
      setFecha(dias.find((d) => permitidos.includes(diaSemana(d.iso)))?.iso ?? fecha);
    }
    setPaso(2);
  }

  function volver() {
    setError(null);
    if (paso === 3) setSlot(null);
    setPaso(pasos[pasos.indexOf(paso) - 1]);
  }

  async function confirmar() {
    if (!servicio || !profesional || !slot) return;
    setError(null);
    if (nombre.trim().length < 2) return setError("Ingresá tu nombre.");
    if (telefono.replace(/\D/g, "").length < 8) {
      return setError("Ingresá tu celular con característica, por ejemplo 11 2345 6789.");
    }

    setEnviando(true);
    try {
      const r = await fetch("/api/turnos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          servicioId: servicio.id,
          profesionalId: profesional.id,
          inicio: slot.inicio,
          nombre,
          telefono,
          ...(pedirComentario && { comentario: nota }),
          ...(local && { localId: local.id }),
        }),
      });
      const d = await r.json();
      if (r.ok) {
        // El turno quedó guardado: a pagar la seña (Mercado Pago lo devuelve a /turno/<token>),
        // o directo a /turno/<token> si no hay seña. El botón queda deshabilitado hasta que cambie la página.
        window.location.assign(d.url);
        return;
      }
      if (r.status === 409) {
        setSlot(null);
        setPaso(2);
      }
      setError(d.error ?? "No se pudo reservar el turno. Probá de nuevo.");
    } catch {
      setError("No hay conexión. Revisá tu internet y probá de nuevo.");
    }
    setEnviando(false);
  }

  const manana = slots?.filter((s) => s.hora < "13:00") ?? [];
  const tarde = slots?.filter((s) => s.hora >= "13:00") ?? [];
  const actual = pasos.indexOf(paso);
  const subtitulo = paso === 0 && profesionalUnico ? `Te atiende ${profesionalUnico.nombre}.` : null;
  const conQuien = profesional?.id === 0 ? "quien esté libre" : profesional?.nombre;

  const textoBoton = sena.activa
    ? enviando
      ? "Yendo a Mercado Pago…"
      : `Pagar seña ${spa ? "de " : ""}${pesos.format(sena.monto)}`
    : enviando
      ? "Reservando…"
      : "Confirmar turno";

  const tituloGrupo = spa
    ? "px-5 pb-2 pt-[18px] font-mayusculas text-xs uppercase tracking-[0.18em] text-acento"
    : "px-5 pb-2 pt-6 text-sm font-semibold uppercase tracking-wide text-suave";
  const campo = spa
    ? "mt-1.5 h-[52px] w-full rounded-[14px] border border-borde bg-superficie px-3.5 text-[17px] outline-none placeholder:text-suave/50 focus:border-acento focus:ring-2 focus:ring-acento/20"
    : "mt-1.5 h-13 w-full rounded-xl border border-borde bg-superficie px-4 text-lg outline-none placeholder:text-suave/50 focus:border-acento focus:ring-2 focus:ring-acento/20";

  return (
    <main className="mx-auto min-h-dvh max-w-md pb-36">
      {spa ? (
        <>
          <header
            className="sticky top-0 z-10 flex items-center gap-3 border-b border-borde bg-fondo/95 px-5 pb-3 backdrop-blur"
            style={{ paddingTop: "max(0.875rem, env(safe-area-inset-top))" }}
          >
            {paso > 0 && (
              <button
                onClick={volver}
                aria-label="Volver"
                className="-ml-3 grid size-11 shrink-0 place-items-center rounded-full text-3xl leading-none text-acento-claro active:bg-superficie"
              >
                ‹
              </button>
            )}
            {marca}
          </header>
          <div className="px-5 pb-1.5 pt-[22px]">
            <h1 className="font-titulo text-4xl font-semibold leading-[1.05] tracking-[-0.2px]">{TITULOS[paso]}</h1>
            {subtitulo && <p className="mt-1.5 text-[15px] text-suave">{subtitulo}</p>}
          </div>
          <div
            className="flex gap-1.5 px-5 pb-[18px] pt-3.5"
            role="progressbar"
            aria-valuenow={actual + 1}
            aria-valuemin={1}
            aria-valuemax={pasos.length}
          >
            {pasos.map((p, i) => (
              <span key={p} className={`h-1 flex-1 rounded ${i <= actual ? "degrade-pasos" : "bg-borde"}`} />
            ))}
          </div>
        </>
      ) : (
        <header
          className="sticky top-0 z-10 bg-fondo/95 px-5 pb-4 backdrop-blur"
          style={{ paddingTop: "max(1rem, env(safe-area-inset-top))" }}
        >
          <div className="flex h-10 items-center gap-2">
            {paso > 0 && (
              <button
                onClick={volver}
                aria-label="Volver"
                className="-ml-3 grid size-10 place-items-center rounded-full text-3xl leading-none active:bg-acento-suave"
              >
                ‹
              </button>
            )}
            {marca}
          </div>
          <h1 className="mt-1 text-[2rem] font-titulo font-bold leading-tight tracking-tight">{TITULOS[paso]}</h1>
          {subtitulo && <p className="mt-1 text-suave">{subtitulo}</p>}
          <div
            className="mt-4 flex gap-1.5"
            role="progressbar"
            aria-valuenow={actual + 1}
            aria-valuemin={1}
            aria-valuemax={pasos.length}
          >
            {pasos.map((p, i) => (
              <span
                key={TITULOS[p]}
                className={`h-1.5 flex-1 rounded-full ${i <= actual ? (estilo === "barberia" ? "poste" : "bg-acento") : "bg-borde"}`}
              />
            ))}
          </div>
        </header>
      )}

      {error && paso === 2 && <Aviso texto={error} />}

      {/* Paso 1: servicio */}
      {paso === 0 &&
        (servicios === null ? (
          <Cargando />
        ) : servicios.length === 0 ? (
          <Vacio texto="Todavía no hay servicios para reservar." />
        ) : (
          agrupar(servicios, categorias).map((g) => (
            <section key={g.titulo ?? ""}>
              {g.titulo && <h2 className={tituloGrupo}>{g.titulo}</h2>}
              <ul
                className={
                  spa
                    ? "border-t border-borde"
                    : "divide-y divide-borde border-y border-borde bg-superficie"
                }
              >
                {g.lista.map((s) => (
                  <li key={s.id} className={spa ? "border-b border-borde" : undefined}>
                    <button
                      onClick={() => {
                        setServicio(s);
                        setProfesional(profesionalUnico);
                        setSlot(null);
                        if (siguiente(0) === 2) irAlCalendario(local, profesionalUnico);
                        else setPaso(siguiente(0));
                      }}
                      className={
                        spa
                          ? "flex min-h-16 w-full items-center gap-3.5 px-5 py-4 text-left active:bg-superficie"
                          : "flex w-full items-center gap-4 px-5 py-4 text-left active:bg-acento-suave"
                      }
                    >
                      {spa ? (
                        <>
                          <span className="flex-1">
                            <span className="block text-[17px] font-medium">{s.nombre}</span>
                            <span className="block text-sm text-suave">
                              {s.duracion_min} min{s.descripcion ? ` · ${s.descripcion}` : ""}
                            </span>
                          </span>
                          <span className="whitespace-nowrap font-semibold tabular-nums text-acento-claro">
                            {pesos.format(Number(s.precio))}
                          </span>
                        </>
                      ) : (
                        <>
                          <div className="flex-1">
                            <p className="text-lg font-semibold">{s.nombre}</p>
                            <p className="text-sm text-suave">
                              {s.duracion_min} min{s.descripcion ? `, ${s.descripcion.toLowerCase()}` : ""}
                            </p>
                          </div>
                          <span className="text-lg font-semibold tabular-nums">{pesos.format(Number(s.precio))}</span>
                        </>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        ))}

      {/* Consultas: WhatsApp e Instagram del negocio, al final de la lista de servicios */}
      {paso === 0 && consultas && servicios !== null && (
        <section>
          <h2 className={tituloGrupo}>Consultas</h2>
          <div className="flex flex-wrap gap-2 px-5 pt-1.5">
            {consultas.whatsapp && (
              <a
                href={`https://wa.me/${numeroWhatsapp(consultas.whatsapp)}?text=${encodeURIComponent(
                  `Hola${profesionalUnico ? ` ${profesionalUnico.nombre}` : ""}! Te escribo por un turno.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[46px] flex-[1_1_140px] items-center justify-center gap-2 rounded-[14px] border border-borde text-[15px] font-medium active:bg-superficie"
              >
                <IconoWhatsapp />
                WhatsApp
              </a>
            )}
            {consultas.instagram && (
              <a
                href={`https://instagram.com/${consultas.instagram.replace(/^@/, "")}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[46px] flex-[1_1_140px] items-center justify-center gap-2 rounded-[14px] border border-borde text-[15px] font-medium active:bg-superficie"
              >
                <IconoInstagram />
                Instagram
              </a>
            )}
          </div>
        </section>
      )}

      {/* Paso: local (solo con dos o más locales) */}
      {paso === 4 && locales && (
        <ul className={spa ? "border-t border-borde" : "divide-y divide-borde border-y border-borde bg-superficie"}>
          {locales.map((l, i) => {
            const diasLocal = diasDelLocal(l, profesionalUnico) ?? [];
            return (
              <li key={l.id} className={spa ? "border-b border-borde" : undefined}>
                <button
                  onClick={() => {
                    setLocal(l);
                    setSlot(null);
                    setError(null);
                    if (siguiente(4) === 2) irAlCalendario(l, profesional);
                    else setPaso(siguiente(4));
                  }}
                  disabled={diasLocal.length === 0}
                  className={
                    spa
                      ? "flex min-h-16 w-full items-center gap-3.5 px-5 py-4 text-left active:bg-superficie disabled:opacity-45"
                      : "flex w-full items-center gap-4 px-5 py-4 text-left active:bg-acento-suave disabled:opacity-45"
                  }
                >
                  <span
                    className={
                      spa
                        ? "grid size-[46px] shrink-0 place-items-center rounded-full border border-acento/50 font-mayusculas text-[15px] text-acento"
                        : "grid size-12 shrink-0 place-items-center rounded-full border-2 border-acento text-xl font-bold text-acento"
                    }
                  >
                    {i + 1}
                  </span>
                  <span>
                    <span className={spa ? "block text-[17px] font-medium" : "block text-lg font-semibold"}>
                      {textoLocal(l)}
                    </span>
                    <span className="block text-sm text-suave">
                      {diasLocal.length > 0 ? `Atiende los ${listaDias(diasLocal)}` : "Por ahora no tiene días de atención"}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* Paso 2: profesional */}
      {paso === 1 &&
        (profesionales === null ? (
          <Cargando />
        ) : profesionales.length === 0 ? (
          <Vacio texto="Nadie hace este servicio por ahora. Elegí otro." />
        ) : (
          <ul className={spa ? "border-t border-borde" : "divide-y divide-borde border-y border-borde bg-superficie"}>
            {[CUALQUIERA, ...profesionales].map((p) => (
              <li key={p.id} className={spa ? "border-b border-borde" : undefined}>
                <button
                  onClick={() => {
                    setProfesional(p);
                    setSlot(null);
                    setError(null);
                    irAlCalendario(local, p);
                  }}
                  className={
                    spa
                      ? "flex min-h-16 w-full items-center gap-3.5 px-5 py-4 text-left active:bg-superficie"
                      : "flex w-full items-center gap-4 px-5 py-4 text-left active:bg-acento-suave"
                  }
                >
                  {spa ? (
                    <span className="grid size-[46px] shrink-0 place-items-center rounded-full border border-acento/50 font-mayusculas text-[15px] text-acento">
                      {p.id === 0 ? "?" : p.nombre[0]}
                    </span>
                  ) : p.id === 0 ? (
                    <span className="grid size-12 place-items-center rounded-full border-2 border-dashed border-acento text-xl text-acento">
                      ?
                    </span>
                  ) : (
                    <span
                      className="grid size-12 place-items-center rounded-full text-xl font-bold text-white"
                      style={{ backgroundColor: p.color }}
                    >
                      {p.nombre[0]}
                    </span>
                  )}
                  <div>
                    <p className={spa ? "text-[17px] font-medium" : "text-lg font-semibold"}>{p.nombre}</p>
                    {p.id === 0 && <p className="text-sm text-suave">Te mostramos todos los horarios libres</p>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        ))}

      {/* Paso 3: día y horario */}
      {paso === 2 && (
        <section>
          <div className={`sin-scrollbar flex snap-x gap-2 overflow-x-auto px-5 ${spa ? "pb-1.5" : "pb-1"}`}>
            {dias.map((d) => {
              const activo = d.iso === fecha;
              return (
                <button
                  key={d.iso}
                  onClick={() => {
                    setFecha(d.iso);
                    setError(null);
                  }}
                  aria-pressed={activo}
                  disabled={!habilitado(d.iso)}
                  className={
                    spa
                      ? `flex w-[62px] shrink-0 snap-start flex-col items-center rounded-2xl border py-2 transition-colors disabled:opacity-30 ${
                          activo ? "border-acento bg-acento text-sobre-acento" : "border-borde bg-fondo"
                        }`
                      : `flex w-16 shrink-0 snap-start flex-col items-center rounded-2xl border py-2.5 transition-colors disabled:opacity-30 ${
                          activo ? "border-acento bg-acento text-sobre-acento" : "border-borde bg-superficie"
                        }`
                  }
                >
                  <span
                    className={
                      spa ? `text-[13px] first-letter:uppercase ${activo ? "" : "text-suave"}` : "text-xs first-letter:uppercase"
                    }
                  >
                    {d.etiqueta}
                  </span>
                  <span className={spa ? "text-xl font-medium tabular-nums" : "text-xl font-bold tabular-nums"}>
                    {d.numero}
                  </span>
                </button>
              );
            })}
          </div>

          {local && diasHabilitados && (
            <p className={spa ? "px-5 pt-3.5 text-[15px] text-suave" : "mt-5 px-5 text-sm text-suave"}>
              En {local.nombre} atiende{profesional && profesional.id !== 0 && !profesionalUnico ? ` ${profesional.nombre}` : ""} los{" "}
              {listaDias(diasHabilitados)}.
            </p>
          )}
          {spa ? (
            <p className={`px-5 text-[15px] text-suave first-letter:uppercase ${local ? "pt-1.5" : "pt-3.5"}`}>
              {fechaLarga(fecha)} · {servicio?.nombre}
              {profesionalUnico ? "" : ` · con ${conQuien}`}
            </p>
          ) : (
            <p className={`px-5 text-sm text-suave first-letter:uppercase ${local ? "mt-1" : "mt-5"}`}>
              {fechaLarga(fecha)}, {servicio?.nombre.toLowerCase()}
              {profesionalUnico ? "" : <> con {conQuien}</>}
            </p>
          )}

          {slots === null ? (
            <Cargando />
          ) : slots.length === 0 ? (
            <Vacio texto="No hay horarios libres este día. Probá con otro." />
          ) : (
            <div className={spa ? "space-y-4 px-5 pt-4" : "mt-4 space-y-6 px-5"}>
              {[
                { titulo: "Mañana", lista: manana },
                { titulo: "Tarde", lista: tarde },
              ]
                .filter((g) => g.lista.length > 0)
                .map((g) => (
                  <div key={g.titulo}>
                    <h2 className={spa ? "mb-2 text-sm font-medium text-suave" : "mb-2 text-sm font-semibold text-suave"}>
                      {g.titulo}
                    </h2>
                    <div className={spa ? "grid grid-cols-4 gap-2" : "grid grid-cols-3 gap-2"}>
                      {g.lista.map((s) => (
                        <button
                          key={s.inicio}
                          onClick={() => {
                            setSlot(s);
                            setError(null);
                            setPaso(3);
                          }}
                          className={
                            spa
                              ? "min-h-[46px] rounded-xl border border-borde bg-fondo font-medium tabular-nums active:border-acento active:bg-acento active:text-sobre-acento"
                              : "h-12 rounded-xl border border-borde bg-superficie text-lg font-semibold tabular-nums active:border-acento active:bg-acento active:text-sobre-acento"
                          }
                        >
                          {s.hora}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
            </div>
          )}
        </section>
      )}

      {/* Paso 4: datos */}
      {paso === 3 && servicio && profesional && slot && (
        <section className="px-5">
          {spa ? (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1.5 rounded-[18px] border border-borde bg-superficie p-4">
              <dt className="text-suave">Servicio</dt>
              <dd className="text-right font-medium">{servicio.nombre}</dd>
              {!profesionalUnico && (
                <>
                  <dt className="text-suave">Con</dt>
                  <dd className="text-right font-medium">
                    {profesional.id === 0 ? "Quien esté libre" : profesional.nombre}
                  </dd>
                </>
              )}
              {local && (
                <>
                  <dt className="text-suave">Dónde</dt>
                  <dd className="text-right font-medium">{textoLocal(local)}</dd>
                </>
              )}
              <dt className="text-suave">Cuándo</dt>
              <dd className="text-right font-medium first-letter:uppercase">
                {fechaLarga(fecha)}, {slot.hora} hs
              </dd>
              <dt className="text-suave">Precio</dt>
              <dd className="text-right font-medium tabular-nums">{pesos.format(Number(servicio.precio))}</dd>
              {sena.activa && (
                // Fila a todo el ancho, así no ensancha la columna de los títulos
                <div className="col-span-2 mt-1.5 flex justify-between gap-3 border-t border-borde pt-2.5 font-semibold text-acento-claro">
                  <dt>Seña para reservar</dt>
                  <dd className="tabular-nums">{pesos.format(sena.monto)}</dd>
                </div>
              )}
            </dl>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-2xl bg-acento-suave p-4">
              <dt className="text-suave">Servicio</dt>
              <dd className="text-right font-semibold">{servicio.nombre}</dd>
              {!profesionalUnico && (
                <>
                  <dt className="text-suave">Con</dt>
                  <dd className="text-right font-semibold">
                    {profesional.id === 0 ? "Quien esté libre" : profesional.nombre}
                  </dd>
                </>
              )}
              {local && (
                <>
                  <dt className="text-suave">Dónde</dt>
                  <dd className="text-right font-semibold">{textoLocal(local)}</dd>
                </>
              )}
              <dt className="text-suave">Cuándo</dt>
              <dd className="text-right font-semibold first-letter:uppercase">
                {fechaLarga(fecha)}, {slot.hora} hs
              </dd>
              <dt className="text-suave">Precio</dt>
              <dd className="text-right font-semibold tabular-nums">{pesos.format(Number(servicio.precio))}</dd>
              {sena.activa && (
                <>
                  <dt className="mt-2 border-t border-acento/20 pt-2 font-semibold">Seña ahora</dt>
                  <dd className="mt-2 border-t border-acento/20 pt-2 text-right font-semibold tabular-nums text-acento">
                    {pesos.format(sena.monto)}
                  </dd>
                  <dt className="text-suave">Resto a pagar el día del turno</dt>
                  <dd className="text-right font-semibold tabular-nums">
                    {pesos.format(Math.max(Number(servicio.precio) - sena.monto, 0))}
                  </dd>
                </>
              )}
            </dl>
          )}
          {sena.activa && (
            <p className="mt-3 text-sm leading-relaxed text-suave">
              {spa
                ? `Tenés ${sena.minutosParaPagar} minutos para pagar la seña con Mercado Pago; si no, el horario se libera.`
                : `Para confirmar el turno pagás una seña con Mercado Pago. Tenés ${sena.minutosParaPagar} minutos; si no, el horario se libera. Si cancelás, la seña no se devuelve.`}
            </p>
          )}

          <label className={spa ? "mt-4 block" : "mt-6 block"}>
            <span className="text-sm font-medium">Nombre y apellido</span>
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              autoComplete="name"
              placeholder={spa ? "Ej: Laura Gómez" : undefined}
              className={campo}
            />
          </label>
          <label className="mt-4 block">
            <span className="text-sm font-medium">Celular</span>
            <input
              value={telefono}
              onChange={(e) => setTelefono(e.target.value)}
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              placeholder="11 2345 6789"
              className={campo}
            />
          </label>
          {!spa && <p className="mt-2 text-sm text-suave">Lo usamos solo para avisarte sobre tu turno.</p>}

          {pedirComentario && (
            <label className="mt-4 block">
              <span className="text-sm font-medium">
                {profesional.id === 0 ? "Comentario" : `Comentario para ${profesional.nombre}`} (opcional)
              </span>
              <textarea
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                maxLength={300}
                placeholder="Ej: es mi primera vez"
                className={`${
                  spa ? "rounded-[14px] px-3.5 text-base" : "rounded-xl px-4 text-lg"
                } mt-1.5 block min-h-[84px] w-full resize-y border border-borde bg-superficie py-3 outline-none placeholder:text-suave/50 focus:border-acento focus:ring-2 focus:ring-acento/20`}
              />
            </label>
          )}

          {politica && (
            <p className="mt-3.5 rounded-xl border border-borde px-3.5 py-3 text-sm text-suave">{politica}</p>
          )}

          {error && <Aviso texto={error} className="mx-0 mt-4" />}

          <div
            className={
              spa
                ? "fixed inset-x-0 bottom-0 border-t border-borde bg-fondo px-5 pt-3"
                : "fixed inset-x-0 bottom-0 border-t border-borde bg-fondo/95 px-5 pt-3 backdrop-blur"
            }
            style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
          >
            <button
              onClick={confirmar}
              disabled={enviando}
              className={
                spa
                  ? "degrade-acento mx-auto block min-h-[54px] w-full max-w-md rounded-2xl text-[17px] font-semibold text-sobre-acento transition-transform active:scale-[0.98] disabled:opacity-60"
                  : "mx-auto block h-14 w-full max-w-md rounded-2xl bg-acento text-lg font-semibold text-sobre-acento transition-transform active:scale-[0.98] disabled:opacity-60"
              }
            >
              {textoBoton}
            </button>
          </div>
        </section>
      )}
    </main>
  );
}

function Cargando() {
  return <p className="px-5 py-10 text-center text-suave">Cargando…</p>;
}

function Vacio({ texto }: { texto: string }) {
  return <p className="mx-5 mt-4 rounded-2xl border border-dashed border-borde px-5 py-10 text-center text-suave">{texto}</p>;
}

function Aviso({ texto, className = "mx-5 mb-4" }: { texto: string; className?: string }) {
  return (
    <p role="alert" className={`${className} rounded-xl bg-peligro-suave px-4 py-3 text-sm font-medium text-peligro`}>
      {texto}
    </p>
  );
}

function IconoWhatsapp() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px] shrink-0">
      <path
        fill="currentColor"
        d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.8-1.4.1-.2 0-.3 0-.5l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.2-.3-.2-.5-.3Z"
      />
    </svg>
  );
}

function IconoInstagram() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-[18px] shrink-0">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Z"
      />
      <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" />
    </svg>
  );
}
