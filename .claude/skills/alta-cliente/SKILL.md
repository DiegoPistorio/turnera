---
name: alta-cliente
description: Da de alta un negocio nuevo en la turnera, desde los datos que mandó (WhatsApp, audios transcritos, fotos de precios) hasta su instalación en Coolify. Usar cuando un negocio confirma que quiere usar la turnera.
---

# Alta de un cliente nuevo

El procedimiento completo, con tiempos y el mensaje para pedir datos, está en el documento "Alta de un cliente
nuevo" (https://claude.ai/artifact/TCWCHxhRj4CUfTGGLZ8NTJ). Esta skill es la parte que se hace desde acá.

Los datos de cada cliente viven en el repo **privado** `../turnera-clientes/<clave>/`, nunca en este repo:
- `ficha.json` (formato: `clientes/ficha.schema.json` de este repo)
- `materiales/` (lo que mandó el negocio: logo original, fotos de la lista de precios, etc.)
- `demo/` (la demo personalizada, si se hizo)

## 1. Ficha

1. Copiá `clientes/ficha-plantilla.json` a `../turnera-clientes/<clave>/ficha.json`. La `clave` va en
   minúsculas, sin espacios ni acentos (ej. `mabyspa`).
2. Completala con lo que mandó el negocio. No inventes nada: lo que no esté claro va a `pendientes`, como una
   pregunta concreta para Diego.
3. Validala:
   ```bash
   node scripts/validar-ficha.mjs ../turnera-clientes/<clave>/ficha.json
   ```
4. Mostrale a Diego la lista de lo que falta, redactada como mensaje de WhatsApp para el negocio.

No se instala nada hasta que el validador diga "Lista para instalar".

## 2. Configuración del negocio

Con la ficha lista, creá la configuración de la instalación (ver etapa A de `docs/plan-maby-spa.md`):
`negocios/<clave>/config.json` y `public/negocios/<clave>/` con el logo y los íconos de las dos apps instalables
(cliente y panel, 192 y 512 px, más el de Apple de 180 px). Solo datos de marca: nombre, colores, tipografía,
textos. Nada personal.

- Copiá `negocios/mabyspa/config.json` como base. Los campos y sus valores posibles están en `lib/negocio.ts`.
- Poné el logo (cuadrado, ideal 512 px o más) en `public/negocios/<clave>/logo.png` y armá los íconos con
  `node scripts/iconos-negocio.mjs <clave>`.
- Probalo con `NEGOCIO=<clave> npm run dev`: si falta algo, la app no arranca y dice qué corregir.

## 3. Instalación en Coolify (la hace Diego; vos le das los pasos)

Dale a Diego la lista, con los valores ya completos:
1. Base PostgreSQL 17 nueva en el proyecto del cliente, con backup diario `0 4 * * *`.
2. App nueva desde el repo `DiegoPistorio/turnera`, rama `main`.
3. Variables de entorno: `DATABASE_URL` (la interna de la base), `NEXTAUTH_URL` (el dominio, sin `/` final),
   `NEXTAUTH_SECRET` y `CLAVE_CIFRADO_TOKENS` (nuevas, con `openssl rand -base64 32`, generadas por Diego y que no
   aparezcan en capturas), `NEGOCIO=<clave>`, `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_WEBHOOK_SECRET`
   (las mismas de la app de Mercado Pago de Diego), `MP_MODO_PRUEBA=false`.
4. Dominio con HTTPS.
5. Cargar `db/schema.sql` por Import Backup y después todas las migraciones de `db/migraciones/`, en orden.
6. Crear el admin del negocio con `scripts/crear-admin.mjs`.
7. Si cobra seña: agregar la URL de regreso `https://<dominio>/api/mercadopago/oauth/callback` en la app de
   Mercado Pago de Diego, y que el dueño vincule su cuenta desde el panel.

Nunca le pidas a Diego que te pegue contraseñas, tokens o claves: se cargan directamente en Coolify.

## 4. Carga de datos y pruebas

1. Cargar servicios, equipo, locales y horarios de la ficha (desde el panel o con un script de carga si ya existe).
2. Prueba completa: reservar como cliente desde el celular, verla en el panel, cancelarla, cargar un turno
   manual, bloquear un día. Si hay seña, un pago real chico que después se devuelve.
3. Avisarle a Diego qué quedó probado y qué no.
