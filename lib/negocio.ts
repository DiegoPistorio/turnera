import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

// Datos del negocio de esta instalación. Cada instalación elige el suyo con la variable de entorno NEGOCIO
// (kingblack, mabyspa, ...), que se lee al arrancar: la misma imagen de Docker sirve para todos los clientes.
//   negocios/<clave>/config.json   → datos y marca
//   public/negocios/<clave>/       → logo e íconos de las dos apps instalables
// Solo para el servidor: a los componentes de cliente se les pasan los campos que usan.

export const ESTILOS = ["barberia", "salon", "estudio", "spa"] as const;
export const TIPOGRAFIAS = ["barlow", "jost-cormorant", "inter-montserrat", "dmsans-playfair"] as const;
export const IMAGENES = [
  "logo.png",
  "icon-cliente-192.png",
  "icon-cliente-512.png",
  "apple-icon-cliente.png",
  "icon-panel-192.png",
  "icon-panel-512.png",
  "apple-icon-panel.png",
] as const;

export type Negocio = {
  clave: string; // sale de la variable NEGOCIO, no del archivo
  nombre: string;
  bajada: string; // debajo del nombre en el encabezado del estilo "spa" (ej. "ESTÉTICA & BIENESTAR"); puede ir vacía
  // Nombres cortos de las dos apps instalables (se ven debajo del ícono: hasta unos 12 caracteres)
  nombreApp: { cliente: string; panel: string };
  // Estilo visual base. "barberia" suma detalles propios del rubro, como las franjas del poste en la reserva.
  // "spa" es el diseño de la demo de Maby: encabezado con bajada, degradés del acento y tarjetas con borde.
  estilo: (typeof ESTILOS)[number];
  colores: {
    fondo: string;
    superficie: string;
    texto: string;
    textoSuave: string;
    borde: string;
    acento: string;
    acentoSuave: string; // fondo de resúmenes y botones apretados: el acento muy oscurecido
    acentoClaro: string; // el acento más luminoso: precios, nombre y degradés del estilo "spa"
    sobreAcento: string; // texto encima del acento
  };
  tipografias: (typeof TIPOGRAFIAS)[number];
  diasVisibles: number; // cuántos días hacia adelante se puede reservar
  // Seña por Mercado Pago al reservar desde la web (los turnos cargados en el panel no la piden).
  // Sin seña, el turno web queda confirmado al reservar.
  sena: {
    // Si editable es true, "activa" y "monto" son solo el valor inicial: el panel (Servicios y precios) los
    // guarda en la base (tabla ajustes) y desde ahí se leen. Si es false, salen siempre de acá (como siempre).
    editable: boolean;
    activa: boolean;
    monto: number;
    minutosParaPagar: number; // si no se paga en este plazo, el turno vence y libera el horario
  };
  cancelacion: {
    desdeLaApp: boolean; // si no, la pantalla del turno muestra la política y el cliente le escribe al negocio
    horasAntes: number; // hasta cuántas horas antes se puede cancelar (la seña no se devuelve)
  };
  politica: string; // texto de cancelación para el cliente
  // Funciones de la reserva que cada negocio prende o apaga, con cualquier estilo
  reserva: {
    saltarProfesionalUnico: boolean; // con un solo profesional activo no pregunta "¿Con quién?": "Te atiende <nombre>."
    categorias: boolean; // agrupa los servicios por categoría (y el panel deja cargarla)
    comentario: boolean; // "Comentario para <profesional> (opcional)" en el último paso
    politica: boolean; // muestra el texto de política en el último paso
    consultas: boolean; // botones de WhatsApp e Instagram al final de los servicios (los que estén cargados)
    intervaloMinutos: number; // cada cuánto ofrece horarios la reserva del cliente (el panel, siempre cada 15)
  };
  // Funciones de la confirmación del turno que cada negocio prende o apaga
  confirmacion: {
    // Turno confirmado: "Descargar comprobante" (imagen con la marca), "Escribile a <profesional>" (si hay
    // WhatsApp) y "Sacar otro turno", con la política debajo
    comprobante: boolean;
    // Agenda del panel: "Enviar confirmación" por WhatsApp (queda marcada) y "Recordar" en los turnos de mañana
    whatsappPanel: boolean;
  };
  whatsapp: string; // vacío si todavía no se cargó
  instagram: string;
  // Cuando el negocio propone otro horario, el cliente tiene este plazo para responder (y siempre
  // hasta `horasMinimas` antes del horario propuesto). Si no responde, se cancela y se devuelve la seña.
  reprogramacion: {
    horasParaResponder: number;
    horasMinimas: number; // el horario propuesto tiene que estar al menos a estas horas, para que llegue a responder
  };
};

const COLOR = /^#[0-9a-f]{6}$/i;
const INTERVALOS = [5, 10, 15, 20, 30, 60]; // dividen la hora en partes iguales

// Revisa el config campo por campo y junta todos los errores, así se corrigen de una vez
function validar(datos: unknown): string[] {
  const errores: string[] = [];
  const d = (datos ?? {}) as Record<string, unknown>;
  const obj = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

  const texto = (o: Record<string, unknown> | null, campo: string, nombre: string, vacio = false) => {
    const v = o?.[campo];
    if (typeof v !== "string" || (!vacio && v.trim() === "")) errores.push(`${nombre}: tiene que ser un texto${vacio ? "" : " no vacío"}.`);
  };
  const numero = (o: Record<string, unknown> | null, campo: string, nombre: string, min: number) => {
    const v = o?.[campo];
    if (typeof v !== "number" || !Number.isInteger(v) || v < min) errores.push(`${nombre}: tiene que ser un número entero desde ${min}.`);
  };
  const siNo = (o: Record<string, unknown> | null, campo: string, nombre: string) => {
    if (typeof o?.[campo] !== "boolean") errores.push(`${nombre}: tiene que ser true o false.`);
  };
  const grupo = (campo: string) => {
    const o = obj(d[campo]);
    if (!o) errores.push(`${campo}: falta el grupo.`);
    return o;
  };

  texto(d, "nombre", "nombre");
  texto(d, "bajada", "bajada", true);
  const apps = grupo("nombreApp");
  if (apps) {
    texto(apps, "cliente", "nombreApp.cliente");
    texto(apps, "panel", "nombreApp.panel");
  }
  if (!ESTILOS.includes(d.estilo as Negocio["estilo"])) errores.push(`estilo: tiene que ser ${ESTILOS.join(", ")}.`);

  const colores = grupo("colores");
  if (colores) {
    for (const c of ["fondo", "superficie", "texto", "textoSuave", "borde", "acento", "acentoSuave", "acentoClaro", "sobreAcento"]) {
      if (typeof colores[c] !== "string" || !COLOR.test(colores[c] as string)) {
        errores.push(`colores.${c}: tiene que ser un color como #1a2b3c.`);
      }
    }
  }
  if (!TIPOGRAFIAS.includes(d.tipografias as Negocio["tipografias"])) {
    errores.push(`tipografias: tiene que ser ${TIPOGRAFIAS.join(", ")}.`);
  }
  numero(d, "diasVisibles", "diasVisibles", 1);

  const sena = grupo("sena");
  if (sena) {
    siNo(sena, "editable", "sena.editable");
    siNo(sena, "activa", "sena.activa");
    numero(sena, "monto", "sena.monto", sena.activa === true ? 1 : 0);
    numero(sena, "minutosParaPagar", "sena.minutosParaPagar", 5);
  }
  const cancelacion = grupo("cancelacion");
  if (cancelacion) {
    siNo(cancelacion, "desdeLaApp", "cancelacion.desdeLaApp");
    numero(cancelacion, "horasAntes", "cancelacion.horasAntes", 0);
  }
  texto(d, "politica", "politica");
  const reserva = grupo("reserva");
  if (reserva) {
    for (const c of ["saltarProfesionalUnico", "categorias", "comentario", "politica", "consultas"]) siNo(reserva, c, `reserva.${c}`);
    if (!INTERVALOS.includes(reserva.intervaloMinutos as number)) {
      errores.push(`reserva.intervaloMinutos: tiene que ser ${INTERVALOS.join(", ")}.`);
    }
  }
  const confirmacion = grupo("confirmacion");
  if (confirmacion) for (const c of ["comprobante", "whatsappPanel"]) siNo(confirmacion, c, `confirmacion.${c}`);
  texto(d, "whatsapp", "whatsapp", true);
  texto(d, "instagram", "instagram", true);
  const reprogramacion = grupo("reprogramacion");
  if (reprogramacion) {
    numero(reprogramacion, "horasParaResponder", "reprogramacion.horasParaResponder", 1);
    numero(reprogramacion, "horasMinimas", "reprogramacion.horasMinimas", 0);
  }

  return errores;
}

function cargar(): Negocio {
  const clave = process.env.NEGOCIO?.trim() || "kingblack";
  const fallar = (detalle: string) => {
    throw new Error(`No se puede arrancar con NEGOCIO=${clave}: ${detalle}`);
  };

  if (!/^[a-z0-9-]+$/.test(clave)) fallar("la clave va en minúsculas, sin espacios ni acentos (ej. mabyspa).");
  const archivo = path.join(process.cwd(), "negocios", clave, "config.json");
  if (!existsSync(archivo)) fallar(`no existe negocios/${clave}/config.json.`);

  let datos: unknown;
  try {
    datos = JSON.parse(readFileSync(archivo, "utf8"));
  } catch (e) {
    fallar(`negocios/${clave}/config.json no es un JSON válido (${(e as Error).message}).`);
  }

  const errores = validar(datos);
  const faltantes = IMAGENES.filter((f) => !existsSync(path.join(process.cwd(), "public", "negocios", clave, f)));
  if (faltantes.length > 0) errores.push(`faltan imágenes en public/negocios/${clave}/: ${faltantes.join(", ")}.`);
  if (errores.length > 0) fallar(`hay que corregir negocios/${clave}/config.json:\n  - ${errores.join("\n  - ")}`);

  return { ...(datos as Omit<Negocio, "clave">), clave };
}

let cache: Negocio | null = null;

// Se lee una sola vez por proceso. instrumentation.ts lo llama al arrancar para fallar enseguida si está mal.
export function negocio(): Negocio {
  cache ??= cargar();
  return cache;
}

// Ruta pública de una imagen del negocio (logo o ícono)
export function imagen(archivo: (typeof IMAGENES)[number]) {
  return `/negocios/${negocio().clave}/${archivo}`;
}
