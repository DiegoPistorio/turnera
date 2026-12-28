"use client";

import { useEffect, useState } from "react";

export type FilaComprobante = { etiqueta: string; valor: string; detalle?: string };

type Props = {
  nombre: string; // del negocio
  bajada: string;
  logo: string;
  logoRedondo: boolean; // estilo "spa": el logo va en un círculo, como en el encabezado
  filas: FilaComprobante[];
  pie: string[]; // política y WhatsApp del negocio, al final de la imagen
  archivo: string; // nombre del .png que se guarda
  clase: string; // estilo del botón
};

const W = 1080;
const MARGEN = 110; // de los costados del texto

// "Descargar comprobante": arma una imagen del turno con la marca del negocio y la guarda en el celular.
// La imagen se dibuja apenas abre la página, así al tocar el botón el menú de compartir sale en el acto
// (Safari no lo abre si entre el toque y el compartir hay que esperar algo).
export function Comprobante({ nombre, bajada, logo, logoRedondo, filas, pie, archivo, clase }: Props) {
  const [imagen, setImagen] = useState<File | null>(null);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vigente = true;
    dibujar({ nombre, bajada, logo, logoRedondo, filas, pie })
      .then((blob) => vigente && setImagen(new File([blob], archivo, { type: "image/png" })))
      .catch((e) => {
        console.error("No se pudo armar el comprobante:", e);
        if (vigente) setFallo(true);
      });
    return () => {
      vigente = false;
    };
    // Los datos del turno no cambian mientras la página está abierta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (fallo) return null;

  return (
    <button type="button" disabled={!imagen} onClick={() => imagen && guardar(imagen)} className={clase}>
      {imagen ? "Descargar comprobante" : "Preparando comprobante…"}
    </button>
  );
}

// En iPhone, el menú de compartir tiene "Guardar imagen" (va a Fotos); una descarga iría a Archivos.
// En Android y en la computadora, la descarga directa la deja en el celular o en Descargas.
async function guardar(imagen: File) {
  const tactil = window.matchMedia("(pointer: coarse)").matches;
  const android = /android/i.test(navigator.userAgent);
  if (tactil && !android && navigator.canShare?.({ files: [imagen] })) {
    try {
      await navigator.share({ files: [imagen] });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return; // cerró el menú sin elegir nada
    }
  }
  const url = URL.createObjectURL(imagen);
  const a = document.createElement("a");
  a.href = url;
  a.download = imagen.name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function cargarImagen(src: string) {
  return new Promise<HTMLImageElement | null>((listo) => {
    const img = new Image();
    img.onload = () => listo(img);
    img.onerror = () => listo(null); // sin logo, el comprobante sale igual
    img.src = src;
  });
}

// Corta un texto en renglones que entren en `ancho`
function renglones(x: CanvasRenderingContext2D, texto: string, ancho: number) {
  const lineas: string[] = [];
  let actual = "";
  for (const palabra of texto.split(/\s+/)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (actual && x.measureText(prueba).width > ancho) {
      lineas.push(actual);
      actual = palabra;
    } else actual = prueba;
  }
  if (actual) lineas.push(actual);
  return lineas;
}

// Achica un texto con "…" hasta que entre en `ancho`
function recortar(x: CanvasRenderingContext2D, texto: string, ancho: number) {
  if (x.measureText(texto).width <= ancho) return texto;
  let t = texto;
  while (t.length > 1 && x.measureText(`${t}…`).width > ancho) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

// Mayúsculas espaciadas, centradas en `cx` (letterSpacing del canvas todavía no anda en todos los Safari)
function espaciado(x: CanvasRenderingContext2D, texto: string, cx: number, y: number, espacio: number) {
  const letras = [...texto];
  const ancho = letras.reduce((s, l) => s + x.measureText(l).width, 0) + espacio * (letras.length - 1);
  let px = cx - ancho / 2;
  x.textAlign = "left";
  for (const l of letras) {
    x.fillText(l, px, y);
    px += x.measureText(l).width + espacio;
  }
  return ancho;
}

async function dibujar({ nombre, bajada, logo, logoRedondo, filas, pie }: Omit<Props, "archivo" | "clase">) {
  // Colores y tipografías del negocio: las variables que carga app/layout.tsx desde el config
  const css = getComputedStyle(document.documentElement);
  const v = (n: string) => css.getPropertyValue(n).trim();
  const C = {
    fondo: v("--negocio-fondo"),
    superficie: v("--negocio-superficie"),
    texto: v("--negocio-texto"),
    suave: v("--negocio-texto-suave"),
    borde: v("--negocio-borde"),
    acento: v("--negocio-acento"),
    claro: v("--negocio-acento-claro"),
  };
  const F = {
    texto: `${v("--fuente-texto")}, system-ui, sans-serif`,
    titulo: `${v("--fuente-titulo")}, serif`,
    mayus: `${v("--fuente-mayusculas")}, serif`,
  };
  const fuentes = {
    nombre: (px: number) => `600 ${px}px ${F.mayus}`,
    bajada: `500 24px ${F.mayus}`,
    titulo: `600 66px ${F.titulo}`,
    etiqueta: `400 32px ${F.texto}`,
    valor: `500 34px ${F.texto}`,
    detalle: `400 28px ${F.texto}`,
    pie: `400 27px ${F.texto}`,
  };

  // El canvas no espera las tipografías: si no están bajadas, dibuja con la de reserva y no se corrige después.
  // Se pide solo la del negocio: la de reserva que suma next/font ("… Fallback") apunta a una fuente del sistema
  // (Arial, Times) que en Android no existe, y con ella en la lista la carga falla entera.
  const soloLaPrimera = (f: string) => f.replace(/,.*$/, "");
  const [img] = await Promise.all([
    cargarImagen(logo),
    Promise.allSettled(
      [fuentes.nombre(54), fuentes.bajada, fuentes.titulo, fuentes.etiqueta, fuentes.valor, fuentes.detalle, fuentes.pie].map(
        (f) => document.fonts.load(soloLaPrimera(f), "ÁÉÍÓÚÑáéíóúñ0123456789$")
      )
    ),
  ]);

  // Alto: lo justo para las filas y el pie, sin bajar de 4:5 (el formato de una foto de Instagram)
  const medir = document.createElement("canvas").getContext("2d")!;
  medir.font = fuentes.pie;
  const lineasPie = pie.flatMap((p) => renglones(medir, p, W - 2 * MARGEN));
  const altoFilas = filas.reduce((s, f) => s + (f.detalle ? 120 : 82), 0);
  const H = Math.max(1350, 700 + altoFilas + 60 + lineasPie.length * 40 + 110);

  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const x = c.getContext("2d")!;
  x.textBaseline = "alphabetic";

  const fondo = x.createLinearGradient(0, 0, 0, H);
  fondo.addColorStop(0, C.superficie);
  fondo.addColorStop(1, C.fondo);
  x.fillStyle = fondo;
  x.fillRect(0, 0, W, H);
  x.globalAlpha = 0.55;
  x.strokeStyle = C.acento;
  x.lineWidth = 3;
  x.strokeRect(40, 40, W - 80, H - 80);
  x.globalAlpha = 1;

  // Logo, centrado arriba y sin deformar
  const L = 250;
  const ly = 100;
  if (img) {
    x.save();
    if (logoRedondo) {
      x.beginPath();
      x.arc(W / 2, ly + L / 2, L / 2, 0, Math.PI * 2);
      x.clip();
    }
    const escala = logoRedondo ? Math.max(L / img.width, L / img.height) : Math.min(L / img.width, L / img.height);
    const [iw, ih] = [img.width * escala, img.height * escala];
    x.drawImage(img, W / 2 - iw / 2, ly + L / 2 - ih / 2, iw, ih);
    x.restore();
    if (logoRedondo) {
      x.globalAlpha = 0.35;
      x.strokeStyle = C.acento;
      x.lineWidth = 3;
      x.beginPath();
      x.arc(W / 2, ly + L / 2, L / 2, 0, Math.PI * 2);
      x.stroke();
      x.globalAlpha = 1;
    }
  }

  // Nombre en mayúsculas espaciadas: se achica si es largo
  x.fillStyle = C.claro;
  let px = 54;
  const nombreMayus = nombre.toUpperCase();
  for (; px > 30; px -= 2) {
    x.font = fuentes.nombre(px);
    const ancho = [...nombreMayus].reduce((s, l) => s + x.measureText(l).width, 0) + px * 0.12 * (nombreMayus.length - 1);
    if (ancho <= W - 2 * MARGEN) break;
  }
  x.font = fuentes.nombre(px);
  espaciado(x, nombreMayus, W / 2, 430, px * 0.12);
  if (bajada) {
    x.fillStyle = C.suave;
    x.font = fuentes.bajada;
    espaciado(x, bajada.toUpperCase(), W / 2, 474, 24 * 0.2);
  }

  x.textAlign = "center";
  x.fillStyle = C.texto;
  x.font = fuentes.titulo;
  x.fillText("Turno confirmado", W / 2, 596);

  // Filas: etiqueta a la izquierda, valor a la derecha y, si hay, un detalle debajo (la dirección del local)
  let y = 700;
  for (const f of filas) {
    x.textAlign = "left";
    x.fillStyle = C.suave;
    x.font = fuentes.etiqueta;
    x.fillText(f.etiqueta, MARGEN, y);
    const libre = W - 2 * MARGEN - x.measureText(f.etiqueta).width - 40;
    x.textAlign = "right";
    x.fillStyle = C.texto;
    x.font = fuentes.valor;
    x.fillText(recortar(x, f.valor, libre), W - MARGEN, y);
    if (f.detalle) {
      y += 42;
      x.fillStyle = C.suave;
      x.font = fuentes.detalle;
      x.fillText(recortar(x, f.detalle, libre), W - MARGEN, y);
    }
    y += 82;
    x.strokeStyle = C.borde;
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(MARGEN, y - 50);
    x.lineTo(W - MARGEN, y - 50);
    x.stroke();
  }

  // Pie: la política y el WhatsApp, abajo de todo
  x.textAlign = "center";
  x.fillStyle = C.suave;
  x.font = fuentes.pie;
  lineasPie.forEach((l, i) => x.fillText(l, W / 2, H - 110 - (lineasPie.length - 1 - i) * 40));

  return new Promise<Blob>((listo, fallar) =>
    c.toBlob((b) => (b ? listo(b) : fallar(new Error("El navegador no generó la imagen"))), "image/png")
  );
}
