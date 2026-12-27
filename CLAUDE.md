# Turnera

App de turnos online para negocios que atienden con turno (peluquerías, barberías, estética, masajes, uñas,
tatuajes, canchas). **Un solo código para todos los clientes**: cada negocio tiene su propia instalación en
Coolify, con su base de datos, su dominio y su marca. Lo propio de un rubro o de un cliente se agrega como algo
**configurable**, nunca copiando el proyecto.

Dueño del proyecto: Diego. Hablale siempre en castellano (Argentina), en lenguaje simple: no es un desarrollador
senior y prefiere explicaciones concretas, con los comandos exactos.

## Stack

- Next.js 15 (App Router, server actions), TypeScript, Tailwind v4.
- PostgreSQL 17 con `pg`, **sin ORM**: SQL a mano, siempre con parámetros (`$1`, `$2`), nunca concatenando valores.
- NextAuth v4 (credenciales, JWT de 30 días). Roles: `admin` (ve todo) y `profesional` (solo sus turnos).
- Mercado Pago: Checkout Pro + OAuth. El negocio vincula **su** cuenta desde el panel; la plata va directo a él.
- Deploy: Coolify en el VPS de Diego (DonWeb, 2 vCPU / 4 GB RAM). King Black
  (`turnera.66.97.37.3.sslip.io`) se despliega desde `prod-kingblack`; un push a `main` no publica nada en
  producción. Dominio disponible: `nexods.com.ar`.

## Comandos

```bash
docker compose up -d db                 # Postgres local en el puerto 5433, con schema.sql y seed.sql
npm run dev                             # http://localhost:3000 con King Black y su base
npm run db:mabyspa                      # arma (o rehace) la base de prueba turnera_mabyspa con seed-mabyspa.sql
npm run dev:mabyspa                     # la app con NEGOCIO=mabyspa y esa base
npx tsc --noEmit                        # tipos
npm run lint                            # eslint
node --env-file=.env.local scripts/crear-admin.mjs "Nombre" email clave
node scripts/validar-ficha.mjs ../turnera-clientes/<cliente>/ficha.json
node scripts/iconos-negocio.mjs <clave>  # íconos de las dos apps desde el logo y los colores del config
```

Antes de dar algo por terminado: `npx tsc --noEmit` y `npm run lint` sin errores, y el flujo probado en el
navegador (reservar como cliente y verlo en el panel).

## Dónde está cada cosa

- `app/reservar` reserva online · `app/turno/[token]` página del turno del cliente (seña, cancelación, cambio de
  horario) · `app/admin` panel · `app/api` disponibilidad, reservas y Mercado Pago.
- `negocios/<clave>/config.json` datos y marca de cada negocio, e imágenes en `public/negocios/<clave>/`. La
  instalación elige el suyo con la variable `NEGOCIO` (sin ella, `kingblack`), leída al arrancar.
  `lib/negocio.ts` lo lee y valida (solo servidor: a los componentes de cliente se les pasan los campos que usan)
  · `lib/zona-horaria.ts` la zona horaria fija · `lib/disponibilidad.ts` cálculo de horarios libres en SQL ·
  `lib/pagos.ts` cancelaciones y devoluciones · `lib/reprogramacion.ts` cambios de horario.
- `db/schema.sql` base completa para instalaciones nuevas · `db/migraciones/NNN-nombre.sql` cambios para bases que
  ya existen.
- `clientes/ficha.schema.json` y `clientes/ficha-plantilla.json`: el formato de la ficha de un negocio.
  **Las fichas, logos y materiales de cada cliente NO van en este repo** (es público): van en el repo privado
  `../turnera-clientes/<cliente>/`.
- `docs/` planes de trabajo. `.claude/skills/` skills del proyecto (demo personalizada, alta de cliente).

## Reglas de la base de datos

- Las migraciones **solo agregan** (columnas, tablas, índices) y se pueden correr dos veces sin romper nada
  (`IF NOT EXISTS`). Nunca borrar ni renombrar columnas que usa una instalación en producción.
- Cada columna nueva lleva un valor por defecto que deja a las instalaciones existentes funcionando igual que antes.
- Toda migración se refleja también en `db/schema.sql`.
- Orden al subir: **primero la migración** (en Coolify: base → Import Backup → archivo `.sql`, sin tildar
  "Replace objects that already exist"), **después el código**.
- Las reservas no se pueden pisar: lo garantiza la exclusion constraint de `turnos` (`btree_gist` + `tstzrange`,
  solo estados `pendiente` y `confirmado`). No la saques; si cambiás cómo se ocupan los horarios, respetala.
- Zona horaria: `America/Argentina/Buenos_Aires` en todo cálculo de fechas.

## Reglas del producto

- Textos para cualquier rubro: "cliente" (no "clienta"), "profesional" o "equipo", "el negocio" o su nombre.
  Nada de "barbería" ni "peluquero" en textos visibles.
- Nada fijo de un cliente en el código: nombre, colores, logo, horarios, seña y textos salen de la configuración.
- Pensado para el celular: probá siempre en 390 px de ancho, sin scroll horizontal.
- Secretos (contraseñas, tokens, `CLAVE_CIFRADO_TOKENS`, `NEXTAUTH_SECRET`, credenciales de Mercado Pago) solo
  como variables de entorno en Coolify. Nunca en el código, en un commit ni en un mensaje.
- Datos de clientes finales: guardar lo mínimo (nombre, celular, notas del turno). No pedir ni guardar datos de
  salud sin que Diego lo decida.

## Forma de trabajo

- Código, comentarios, commits y textos en castellano.
- Cambios chicos y probados, un commit por cosa. **No hagas `git push` sin que Diego lo pida.**
- Cada instalación en producción se despliega desde su propia rama (King Black: `prod-kingblack`). En `main` se
  programa; las ramas `prod-*` no se tocan salvo que Diego lo pida.
- Ningún cambio puede alterar lo que ve o hace una instalación existente sin que Diego lo pida. Si un cambio para
  un cliente afecta a otro, frená y preguntá antes de seguir.
- Cuando compiles, levantes la app o saques capturas, hacelo en una copia aparte del código (`git worktree` en una
  carpeta temporal) y en un puerto distinto de 3000, para no pisar el servidor y la carpeta `.next` de Diego. No
  rehagas bases de datos locales sin avisar.
- Si un cambio necesita migración, avisalo al final con el archivo y el paso de Coolify.
- Ante una decisión de producto (qué ve el cliente, qué se cobra, qué se guarda), preguntá antes de programar.
- El plan vigente está en `docs/plan-maby-spa.md`.
