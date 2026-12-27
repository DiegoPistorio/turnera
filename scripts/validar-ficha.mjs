// Valida la ficha de un negocio antes de instalarlo.
// Uso: node scripts/validar-ficha.mjs ../turnera-clientes/<clave>/ficha.json
// Necesita: npm i -D ajv ajv-formats
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const ruta = process.argv[2];
if (!ruta) {
  console.error("Uso: node scripts/validar-ficha.mjs ../turnera-clientes/<clave>/ficha.json");
  process.exit(1);
}

const leer = (p) => JSON.parse(readFileSync(p, "utf8"));
const ficha = leer(ruta);
// El formato se busca donde indica el campo "$schema" de la ficha; si no está ahí (fichas del repo privado
// de clientes), se usa el de este repo.
const junto = join(dirname(ruta), ficha.$schema ?? "../ficha.schema.json");
const delRepo = join(dirname(fileURLToPath(import.meta.url)), "..", "clientes", "ficha.schema.json");
const schema = leer(existsSync(junto) ? junto : delRepo);

const errores = [];
const faltantes = [];

// 1. Formato: lo que dice ficha.schema.json
const ajv = new Ajv2020({ allErrors: true, strict: false });
addFormats(ajv);
if (!ajv.validate(schema, ficha)) {
  const MENSAJE = {
    required: (e) => `falta el campo "${e.params.missingProperty}"`,
    additionalProperties: (e) => `el campo "${e.params.additionalProperty}" no existe en el formato`,
    type: (e) => `tiene que ser ${e.params.type}`,
    pattern: () => "no tiene el formato esperado",
    format: (e) => `no es un ${e.params.format} válido`,
    enum: (e) => `tiene que ser uno de: ${e.params.allowedValues.join(", ")}`,
    multipleOf: (e) => `tiene que ser múltiplo de ${e.params.multipleOf}`,
    minimum: (e) => `tiene que ser al menos ${e.params.limit}`,
    maximum: (e) => `tiene que ser como máximo ${e.params.limit}`,
    minLength: () => "está vacío o es muy corto",
    minItems: () => "tiene que tener al menos un elemento",
    uniqueItems: () => "tiene valores repetidos",
    const: (e) => `tiene que ser "${e.params.allowedValue}"`,
  };
  for (const e of ajv.errors) {
    const texto = MENSAJE[e.keyword]?.(e) ?? e.message;
    errores.push(`Formato en ${e.instancePath || "la ficha"}: ${texto}`);
  }
}

// 2. Reglas entre campos que el formato no puede revisar
const { negocio = {}, horario = {}, sena = {}, servicios = [], equipo = [], administradores = [], pendientes = [] } = ficha;
const nombresServicios = new Set(servicios.map((s) => s.nombre));

if (horario.apertura && horario.cierre && horario.apertura >= horario.cierre) {
  errores.push("El horario de cierre tiene que ser posterior al de apertura.");
}
for (const p of equipo) {
  for (const s of p.servicios ?? []) {
    if (!nombresServicios.has(s)) errores.push(`${p.nombre} hace "${s}", pero ese servicio no está en la lista de servicios.`);
  }
  const fueraDeHorario = (p.dias ?? []).filter((d) => !(horario.dias ?? []).includes(d));
  if (fueraDeHorario.length) errores.push(`${p.nombre} trabaja días en que el local no abre (${fueraDeHorario.join(", ")}).`);
  if ((p.dias ?? []).length === 0) errores.push(`${p.nombre} no tiene días de trabajo.`);
}
for (const s of servicios) {
  if (!equipo.some((p) => (p.servicios ?? []).includes(s.nombre))) errores.push(`Nadie del equipo hace "${s.nombre}".`);
}
const repetidos = servicios.map((s) => s.nombre).filter((n, i, a) => a.indexOf(n) !== i);
if (repetidos.length) errores.push(`Servicios repetidos: ${[...new Set(repetidos)].join(", ")}.`);

// 3. Lo que tiene que estar completo para instalar
const exigir = (valor, texto) => { if (valor === null || valor === undefined || valor === "") faltantes.push(texto); };
exigir(negocio.titular, "Titular del negocio");
exigir(negocio.cuit, "CUIT");
exigir(negocio.direccion, "Dirección");
exigir(negocio.contacto?.whatsapp ?? negocio.contacto?.email, "Un contacto del negocio (WhatsApp o email)");
exigir(ficha.marca?.logo, "Logo");
if (ficha.marca?.logo && !existsSync(join(dirname(ruta), ficha.marca.logo))) faltantes.push(`El archivo del logo (${ficha.marca.logo}) no está en la carpeta`);
if (sena.activa) {
  exigir(sena.monto, "Monto de la seña");
  exigir(sena.devolucionSiCancelaCliente, "Si la seña se devuelve cuando cancela el cliente");
}
for (const s of servicios) {
  exigir(s.minutos, `Duración de "${s.nombre}"`);
  exigir(s.precio, `Precio de "${s.nombre}"`);
}
if (!administradores.some((a) => a.email)) faltantes.push("Email de al menos un administrador");
for (const p of pendientes) faltantes.push(`Pendiente: ${p}`);

// Resultado
console.log(`\nFicha de ${negocio.nombre || "(sin nombre)"}\n`);
if (errores.length) {
  console.log("Errores a corregir:");
  errores.forEach((e) => console.log(`  ✗ ${e}`));
}
if (faltantes.length) {
  console.log(`${errores.length ? "\n" : ""}Falta para poder instalar:`);
  faltantes.forEach((f) => console.log(`  · ${f}`));
}
if (!errores.length && !faltantes.length) console.log("✓ Lista para instalar.");
console.log("");
process.exit(errores.length || faltantes.length ? 1 : 0);
