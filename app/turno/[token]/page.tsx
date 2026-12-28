import Link from "next/link";
import { notFound } from "next/navigation";
import { query } from "@/lib/db";
import { imagen, negocio } from "@/lib/negocio";
import { ZONA_HORARIA } from "@/lib/zona-horaria";
import { textoLocal } from "@/lib/locales";
import { nombresDeLocales } from "@/lib/locales-db";
import { Marca } from "@/components/Marca";
import { linkWhatsApp } from "@/lib/telefono";
import { reconciliarTurno } from "@/lib/pagos";
import { Actualizar } from "./Actualizar";
import { BotonCancelar } from "./BotonCancelar";
import { RespuestaCambio } from "./RespuestaCambio";
import { Comprobante, type FilaComprobante } from "./Comprobante";
import { cuando as cuandoCorto, vencerPropuestas } from "@/lib/reprogramacion";

export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TZ = ZONA_HORARIA;
const pesos = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });

type Turno = {
  estado: string;
  inicio: Date;
  vence_en: Date | null;
  precio: string;
  sena: string;
  sena_pagada: boolean;
  cancelado_por: "cliente" | "barberia" | null;
  devolucion: "pendiente" | "hecho" | "error" | null;
  puede_cancelar: boolean;
  servicio: string;
  profesional: string;
  cliente: string;
  servicio_id: number;
  profesional_id: number;
  reprogramacion: "propuesta" | "aceptada" | null;
  inicio_anterior: Date | null;
  profesional_anterior: string | null;
  propuesta_vence_en: Date | null;
  local: { nombre: string; direccion: string } | null; // solo si el negocio tiene más de un local activo
};

// Un pendiente con el plazo cumplido se muestra como vencido aunque todavía no se haya marcado
async function buscarTurno(token: string) {
  const [t] = await query<Turno>(
    `SELECT CASE WHEN t.estado = 'pendiente' AND t.vence_en < now() THEN 'vencido' ELSE t.estado::text END AS estado,
            t.inicio, t.vence_en, t.precio, t.sena, t.cancelado_por,
            EXISTS (SELECT 1 FROM pagos g
                     WHERE g.turno_id = t.id AND g.estado = 'approved' AND g.reembolso_estado IS NULL) AS sena_pagada,
            (SELECT CASE WHEN bool_or(g.reembolso_estado = 'hecho') THEN 'hecho'
                         WHEN bool_or(g.reembolso_estado IN ('pendiente', 'error')) THEN 'pendiente' END
               FROM pagos g WHERE g.turno_id = t.id) AS devolucion,
            t.inicio - now() >= make_interval(hours => $2::int) AS puede_cancelar,
            s.nombre AS servicio, p.nombre AS profesional, c.nombre AS cliente, t.servicio_id, t.profesional_id,
            t.reprogramacion, t.inicio_anterior, pa.nombre AS profesional_anterior, t.propuesta_vence_en,
            CASE WHEN l.id IS NOT NULL AND (SELECT count(*) FROM locales WHERE activo) > 1
                 THEN json_build_object('nombre', l.nombre, 'direccion', l.direccion) END AS local
       FROM turnos t
       JOIN servicios s     ON s.id = t.servicio_id
       JOIN profesionales p ON p.id = t.profesional_id
       JOIN clientes c      ON c.id = t.cliente_id
       LEFT JOIN profesionales pa ON pa.id = t.profesional_anterior_id
       LEFT JOIN locales l  ON l.id = t.local_id
      WHERE t.token = $1`,
    [token, negocio().cancelacion.horasAntes]
  );
  return t;
}

const hora = (d: Date) =>
  d.toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: TZ });
const fechaLarga = (d: Date) =>
  d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", timeZone: TZ });
// "Lunes 28/12, 10:00 hs", para el comprobante
const fechaCorta = (d: Date) => {
  const dia = d.toLocaleDateString("es-AR", { weekday: "long", timeZone: TZ });
  const fecha = d.toLocaleDateString("es-AR", { day: "numeric", month: "numeric", timeZone: TZ });
  return `${dia[0].toUpperCase()}${dia.slice(1)} ${fecha}, ${hora(d)} hs`;
};

// /turno/<token>: el "Mi turno" del cliente, sin login. Mercado Pago vuelve acá después del pago.
export default async function TurnoPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ status?: string; collection_status?: string; payment_id?: string; error?: string }>;
}) {
  const { token } = await params;
  if (!UUID.test(token)) notFound();
  const sp = await searchParams;
  const estadoPago = sp.collection_status ?? sp.status; // lo agrega Mercado Pago al volver

  // Un cambio de horario que no se respondió a tiempo se cancela (y se devuelve la seña) antes de mostrarlo
  try {
    await vencerPropuestas();
  } catch (e) {
    console.error("No se pudieron vencer los cambios de horario:", e);
  }

  let t = await buscarTurno(token);
  if (!t) notFound();

  // Si todavía figura sin pagar, le preguntamos a Mercado Pago por si el webhook no llegó o se demora
  if (t.estado === "pendiente" || (t.estado === "vencido" && sp.payment_id)) {
    try {
      await reconciliarTurno(token, sp.payment_id);
      t = (await buscarTurno(token)) ?? t;
    } catch (e) {
      console.error("No se pudo consultar el pago en Mercado Pago:", e);
    }
  }

  const saldo = Math.max(Number(t.precio) - Number(t.sena), 0);
  const cuando = `${fechaLarga(t.inicio)} a las ${hora(t.inicio)} hs`;
  const spa = negocio().estilo === "spa";
  // Como en la reserva: con un solo profesional activo (y si el negocio lo pide) no se dice quién atiende
  const profesionalUnico =
    negocio().reserva.saltarProfesionalUnico &&
    (await query<{ n: number }>(`SELECT count(*)::int AS n FROM profesionales WHERE activo`))[0].n === 1;

  // Estilo "spa": la tarjeta de la demo de Maby, con filas cortas que entran en un renglón
  const detalle = spa ? (
    <dl className="mt-6 grid grid-cols-[auto_1fr] gap-x-3.5 gap-y-1.5 rounded-[18px] border border-borde bg-superficie p-4">
      <dt className="text-suave">Servicio</dt>
      <dd className="text-right font-medium">{t.servicio}</dd>
      {!profesionalUnico && (
        <>
          <dt className="text-suave">Te atiende</dt>
          <dd className="text-right font-medium">{t.profesional}</dd>
        </>
      )}
      <dt className="text-suave">Cuándo</dt>
      <dd className="text-right font-medium first-letter:uppercase">
        {fechaLarga(t.inicio)}, {hora(t.inicio)} hs
      </dd>
      {t.local && (
        <>
          <dt className="text-suave">Dónde</dt>
          <dd className="text-right font-medium">
            {t.local.nombre}
            {t.local.direccion && <small className="block text-sm font-normal text-suave">{t.local.direccion}</small>}
          </dd>
        </>
      )}
      {t.sena_pagada ? (
        <>
          <dt className="text-suave">Seña pagada</dt>
          <dd className="text-right font-medium tabular-nums">{pesos.format(Number(t.sena))}</dd>
          <dt className="text-suave">Resto a pagar</dt>
          <dd className="text-right font-medium tabular-nums">{pesos.format(saldo)}</dd>
        </>
      ) : t.estado === "pendiente" && Number(t.sena) > 0 ? (
        <>
          <dt className="text-suave">Precio</dt>
          <dd className="text-right font-medium tabular-nums">{pesos.format(Number(t.precio))}</dd>
          <dt className="text-suave">Seña para reservar</dt>
          <dd className="text-right font-medium tabular-nums">{pesos.format(Number(t.sena))}</dd>
        </>
      ) : (
        <>
          <dt className="text-suave">{t.estado === "confirmado" ? "A pagar el día del turno" : "Precio"}</dt>
          <dd className="text-right font-medium tabular-nums">{pesos.format(Number(t.precio))}</dd>
        </>
      )}
    </dl>
  ) : (
    <dl className="mt-8 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-y border-borde py-4">
      <dt className="text-suave">Servicio</dt>
      <dd className="text-right font-semibold">{t.servicio}</dd>
      <dt className="text-suave">Te atiende</dt>
      <dd className="text-right font-semibold">{t.profesional}</dd>
      {t.local && (
        <>
          <dt className="text-suave">Dónde</dt>
          <dd className="text-right font-semibold">{textoLocal(t.local)}</dd>
        </>
      )}
      <dt className="text-suave">Cuándo</dt>
      <dd className="text-right font-semibold first-letter:uppercase">{cuando}</dd>
      <dt className="text-suave">Precio</dt>
      <dd className="text-right font-semibold tabular-nums">{pesos.format(Number(t.precio))}</dd>
      {Number(t.sena) > 0 && (
        <>
          <dt className="text-suave">Seña</dt>
          <dd className="text-right font-semibold tabular-nums">{pesos.format(Number(t.sena))}</dd>
          <dt className="text-suave">Resto a pagar el día del turno</dt>
          <dd className="text-right font-semibold tabular-nums">{pesos.format(saldo)}</dd>
        </>
      )}
    </dl>
  );

  let contenido: React.ReactNode;

  if (t.estado === "pendiente") {
    const verificando = estadoPago === "approved";
    contenido = (
      <>
        {/* Sigue consultando hasta que el webhook confirme el pago o venza el plazo */}
        <Actualizar cadaSegundos={verificando ? 3 : 10} />
        <Icono>…</Icono>
        <h1 className="mt-6 text-4xl font-titulo font-bold tracking-tight">
          {verificando ? "Confirmando tu pago" : "Falta pagar la seña"}
        </h1>
        <p className="mt-3 text-lg leading-relaxed text-suave">
          {verificando ? (
            "Mercado Pago nos está avisando del pago. Esto tarda unos segundos; no cierres esta página."
          ) : (
            <>
              Tu horario está reservado hasta las{" "}
              <strong className="text-texto">{t.vence_en ? hora(t.vence_en) : ""} hs</strong>. Si no se paga la seña
              antes, se libera.
            </>
          )}
        </p>
        {(estadoPago === "rejected" || sp.error === "pago") && (
          <p role="alert" className="mt-4 rounded-xl bg-peligro-suave px-4 py-3 text-sm font-medium text-peligro">
            {sp.error === "pago"
              ? "No pudimos abrir Mercado Pago. Probá de nuevo."
              : "El pago no se aprobó. Podés intentarlo de nuevo con otro medio."}
          </p>
        )}
        {detalle}
        {!verificando && (
          <div className="mt-auto space-y-3 pt-10">
            <a
              href={`/turno/${token}/pagar`}
              className="flex h-14 items-center justify-center rounded-2xl bg-acento text-lg font-semibold text-sobre-acento"
            >
              Pagar seña {pesos.format(Number(t.sena))}
            </a>
          </div>
        )}
      </>
    );
  } else if (t.estado === "confirmado" && t.reprogramacion === "propuesta" && t.inicio_anterior) {
    const quien = t.profesional_anterior ?? negocio().nombre;
    contenido = (
      <>
        <Icono>!</Icono>
        <h1 className="mt-6 text-4xl font-titulo font-bold tracking-tight">Cambiamos tu turno</h1>
        <p className="mt-3 text-lg leading-relaxed text-suave">
          {quien} no va a poder atenderte el{" "}
          <span className="text-texto line-through">{cuandoCorto(t.inicio_anterior)}</span>. Te proponemos este horario:
        </p>
        {detalle}
        {t.propuesta_vence_en && (
          <p className="mt-4 text-sm text-suave">
            Respondé antes del <strong className="text-texto">{cuandoCorto(t.propuesta_vence_en)}</strong>. Si no
            respondés, el turno se cancela
            {t.sena_pagada ? " y te devolvemos la seña" : ""}.
          </p>
        )}
        <div className="mt-auto pt-10">
          <RespuestaCambio
            token={token}
            servicioId={t.servicio_id}
            profesionalId={t.profesional_id}
            sena={t.sena_pagada ? pesos.format(Number(t.sena)) : null}
            diasVisibles={negocio().diasVisibles}
            locales={await nombresDeLocales()}
          />
        </div>
      </>
    );
  } else if (t.estado === "confirmado" && negocio().confirmacion.comprobante) {
    // Como la demo de Maby: el cliente se guarda el comprobante como imagen y le escribe al negocio por WhatsApp
    const { nombre, bajada, whatsapp, politica, clave } = negocio();
    const filas: FilaComprobante[] = [
      { etiqueta: "Servicio", valor: t.servicio },
      ...(profesionalUnico ? [] : [{ etiqueta: "Te atiende", valor: t.profesional }]),
      { etiqueta: "Cuándo", valor: fechaCorta(t.inicio) },
      ...(t.local ? [{ etiqueta: "Dónde", valor: t.local.nombre, detalle: t.local.direccion || undefined }] : []),
      { etiqueta: "Nombre", valor: t.cliente },
      { etiqueta: "Precio", valor: pesos.format(Number(t.precio)) },
      ...(t.sena_pagada
        ? [
            { etiqueta: "Seña pagada", valor: pesos.format(Number(t.sena)) },
            { etiqueta: "Resto a pagar", valor: pesos.format(saldo) },
          ]
        : []),
    ];
    const boton = "flex min-h-14 w-full items-center justify-center rounded-2xl text-lg font-semibold";
    const mensaje = `Hola ${t.profesional}! Te escribo por mi turno de ${t.servicio.toLowerCase()} del ${cuando}.`;
    contenido = (
      <>
        <Icono>✓</Icono>
        <h1 className="mt-6 text-4xl font-titulo font-bold tracking-tight">Turno confirmado</h1>
        <p className="mt-3 text-lg leading-relaxed text-suave">
          Te esperamos el <strong className="text-texto">{cuando}</strong>
          {t.local && ` en ${t.local.nombre}`}.
        </p>
        {detalle}
        {t.reprogramacion === "aceptada" && (
          <p className="mt-4 text-sm text-suave">Este turno tuvo un cambio de horario: el que vale es el de arriba.</p>
        )}
        <p className="mt-4 text-sm text-suave">Descargá el comprobante para tener tu turno a mano.</p>
        <div className="mt-auto space-y-2 pt-10">
          <Comprobante
            nombre={nombre}
            bajada={bajada}
            logo={imagen("logo.png")}
            logoRedondo={spa}
            filas={filas}
            pie={[politica, ...(whatsapp ? [`WhatsApp ${whatsapp}`] : [])]}
            archivo={`turno-${clave}-${t.inicio.toLocaleDateString("en-CA", { timeZone: TZ })}.png`}
            clase={`${boton} text-sobre-acento transition-transform active:scale-[0.98] disabled:opacity-60 ${
              spa ? "degrade-acento" : "bg-acento"
            }`}
          />
          {whatsapp && (
            <a
              href={linkWhatsApp(whatsapp, mensaje)}
              target="_blank"
              rel="noopener noreferrer"
              className={`${boton} border border-borde ${spa ? "bg-fondo" : "bg-superficie"}`}
            >
              Escribile a {t.profesional}
            </a>
          )}
          <OtroTurno />
          {negocio().cancelacion.desdeLaApp && t.puede_cancelar ? (
            <BotonCancelar token={token} sena={t.sena_pagada ? pesos.format(Number(t.sena)) : null} />
          ) : (
            <p className="pt-2 text-center text-sm text-suave">{politica}</p>
          )}
        </div>
      </>
    );
  } else if (t.estado === "confirmado") {
    const texto = `Turno en ${negocio().nombre}: ${t.servicio} con ${t.profesional}, el ${cuando}.`;
    contenido = (
      <>
        <Icono>✓</Icono>
        <h1 className="mt-6 text-4xl font-titulo font-bold tracking-tight">Turno confirmado</h1>
        <p className="mt-3 text-lg leading-relaxed text-suave">
          Te esperamos el <strong className="text-texto">{cuando}</strong>.
        </p>
        {detalle}
        {t.reprogramacion === "aceptada" && (
          <p className="mt-4 text-sm text-suave">Este turno tuvo un cambio de horario: el que vale es el de arriba.</p>
        )}
        <p className="mt-4 text-sm text-suave">Guardá esta página: es tu comprobante del turno.</p>
        <div className="mt-auto space-y-3 pt-10">
          <a
            href={`https://wa.me/?text=${encodeURIComponent(texto)}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-14 items-center justify-center rounded-2xl bg-acento text-lg font-semibold text-sobre-acento"
          >
            Compartir por WhatsApp
          </a>
          <OtroTurno />
          {!negocio().cancelacion.desdeLaApp ? (
            // Este negocio no cancela desde la app: el cliente le escribe
            <p className="text-center text-sm text-suave">{negocio().politica}</p>
          ) : t.puede_cancelar ? (
            <BotonCancelar token={token} sena={t.sena_pagada ? pesos.format(Number(t.sena)) : null} />
          ) : (
            <p className="text-center text-sm text-suave">
              Para cancelar con menos de {negocio().cancelacion.horasAntes} hs de anticipación, escribile a{" "}
              {negocio().nombre}.
            </p>
          )}
        </div>
      </>
    );
  } else {
    const titulo: Record<string, [string, string]> = {
      vencido: ["Se venció el plazo", `No se pagó la seña a tiempo y el horario se liberó. Podés sacar un turno nuevo.`],
      cancelado: ["Turno cancelado", textoCancelado(t)],
      completado: ["¡Gracias por venir!", "Este turno ya fue atendido."],
      ausente: ["Turno no asistido", "Este turno quedó registrado como ausente."],
    };
    const [h, p] = titulo[t.estado] ?? ["Turno", ""];
    contenido = (
      <>
        <Icono>{t.estado === "completado" ? "✓" : "×"}</Icono>
        <h1 className="mt-6 text-4xl font-titulo font-bold tracking-tight">{h}</h1>
        <p className="mt-3 text-lg leading-relaxed text-suave">{p}</p>
        {detalle}
        <div className="mt-auto space-y-3 pt-10">
          <OtroTurno principal />
        </div>
      </>
    );
  }

  return (
    <main
      className="mx-auto flex min-h-dvh max-w-md flex-col px-5"
      style={{
        paddingTop: "max(1rem, env(safe-area-inset-top))",
        paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
      }}
    >
      <div className={spa ? "-mx-5 mb-8 flex items-center border-b border-borde px-5 pb-3" : "mb-8 flex h-10 items-center"}>
        <Marca />
      </div>
      {contenido}
    </main>
  );
}

function textoCancelado(t: Turno) {
  const sena = pesos.format(Number(t.sena));
  // Cambio de horario que se rechazó o no se respondió a tiempo
  if (t.reprogramacion === "propuesta") {
    const base = "El turno se canceló porque no se pudo reprogramar.";
    if (t.devolucion === "hecho") return `${base} Te devolvimos la seña de ${sena}; según el medio de pago, puede tardar unos días en verse.`;
    if (t.devolucion === "pendiente") return `${base} Te estamos devolviendo la seña de ${sena}.`;
    return base;
  }
  if (t.devolucion === "hecho") {
    return `${negocio().nombre} canceló el turno y te devolvió la seña de ${sena}. Según el medio de pago, puede tardar unos días en verse.`;
  }
  if (t.devolucion === "pendiente") return `${negocio().nombre} canceló el turno. Te estamos devolviendo la seña de ${sena}.`;
  if (t.cancelado_por === "cliente") {
    return t.sena_pagada ? `Cancelaste este turno. La seña de ${sena} no se devuelve.` : "Cancelaste este turno.";
  }
  return "Este turno fue cancelado.";
}

function Icono({ children }: { children: React.ReactNode }) {
  const fondo = negocio().estilo === "spa" ? "degrade-acento" : "bg-acento";
  return (
    <div className={`grid size-16 place-items-center rounded-full ${fondo} text-3xl text-sobre-acento`}>{children}</div>
  );
}

function OtroTurno({ principal = false }: { principal?: boolean }) {
  return (
    <Link
      href="/reservar"
      className={`flex h-14 items-center justify-center rounded-2xl text-lg font-semibold ${
        principal
          ? "bg-acento text-sobre-acento"
          : `border border-borde ${negocio().estilo === "spa" ? "bg-fondo" : "bg-superficie"}`
      }`}
    >
      Sacar otro turno
    </Link>
  );
}
