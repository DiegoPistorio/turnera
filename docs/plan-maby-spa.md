# Plan: Turnera para Maby Spa

Primer cliente después de King Black. Mabe atiende sola, hace masajes y estética, y trabaja en **dos locales**
según el día. Hoy toma todos los turnos por WhatsApp. No se le cobra: la idea es un cliente fijo que dé
experiencia y recomendaciones. Demo de referencia: https://claude.ai/artifact/DpvztFKptSvZ9VTqxuPiLo

Estimación: 25 a 40 horas. Prometer "mediados de enero" y después 1 o 2 semanas de marcha blanca.

## Decisiones de Diego (no cambiarlas sin preguntar)

- Textos con "cliente", no "clienta".
- Sin cuentas de clientes ni "Mis turnos". El cliente guarda el comprobante como imagen.
- Sin cancelar desde la app: el cliente le escribe a Mabe por WhatsApp. Texto: "Podés cancelar hasta 24 hs antes.
  La seña no se devuelve si cancelás."
- Seña fija y simbólica de $5.000 (opcional: puede arrancar sin seña).
- Panel: carga manual de turnos, "Enviar confirmación" por WhatsApp, horarios con corte, tiempo entre turnos.
- Los locales se muestran como "Barrio, dirección" (ej. "Villa Ballester, Marengo 4400") y abajo los días.
- El resumen del mes es un extra: va al final si sobra tiempo.

## Antes de empezar

- [x] Etapa 1 (textos neutros) y entorno de trabajo subidos (27/12).
- [x] VPS agrandado a 2 vCPU, 4 GB de RAM y 45 GB de disco (27/12).
- [ ] Datos de Mabe (ficha): direcciones de los dos locales, qué días está en cada uno, horarios y corte para
      almorzar, servicios con duración y precio, logo original, WhatsApp e Instagram, si quiere seña.
      Las etapas A y B no dependen de estos datos: se prueban con los provisorios de la demo.

## Etapas

Cada etapa es un pedido para Claude Code. Copiar el texto del pedido tal cual. Una rama por etapa
(`etapa-a`, `etapa-b`, ...), commits chicos, sin push: Diego revisa y sube. No empezar una etapa hasta que la
anterior esté mezclada en `main`.

### A. Marca y datos del negocio por instalación (8 a 12 h)

> Hoy los datos de King Black están fijos en `lib/config.ts`, `app/globals.css`, `app/layout.tsx`,
> `lib/apps.ts`, `components/Marca.tsx` y en los íconos y manifiestos de `public/`. Quiero que cada instalación
> elija su negocio con la variable de entorno `NEGOCIO` (`kingblack`, `mabyspa`, ...), leída **al arrancar, no
> al compilar**, para que una sola imagen de Docker sirva para todos los clientes.
>
> - Config en `negocios/<clave>/config.json` e imágenes en `public/negocios/<clave>/` (logo, íconos 192 y 512 y
>   apple-icon de las dos apps).
> - Un solo módulo de servidor (por ejemplo `lib/negocio.ts`) lee y valida el config. Sin `NEGOCIO`, usa
>   `kingblack`. Si `NEGOCIO` apunta a una clave que no existe o al config le falta un campo, la app tiene que
>   fallar al arrancar con un mensaje claro, no caer en King Black sin avisar.
> - Los componentes de cliente (`app/reservar/page.tsx`, `app/admin/cierres/CierreForm.tsx`,
>   `app/turno/[token]/RespuestaCambio.tsx`) no pueden importar el config: pasales desde el servidor solo los
>   campos que usan.
> - Campos: nombre; nombres cortos de las dos apps; estilo (`barberia`, `salon`, `estudio`); colores (fondo,
>   superficie, texto, texto suave, borde, acento, texto sobre acento); juego de tipografías elegido entre 3 o 4
>   que cargue `next/font` (se declaran todas, el config elige cuál usar); días visibles; seña (activa, monto,
>   minutos para pagar); cancelación (si se puede cancelar desde la app y hasta cuántas horas antes); texto de
>   política; WhatsApp e Instagram del negocio; horas para responder una reprogramación. La zona horaria queda
>   fija en Argentina como constante, no va en el config.
> - Si la seña no está activa, el turno web queda confirmado al reservar, sin pasar por Mercado Pago.
> - Si no se puede cancelar desde la app, la pantalla del turno no muestra el botón de cancelar y muestra el
>   texto de política.
> - Colores como variables CSS inyectadas desde el layout. Manifiestos e íconos de las dos apps instalables
>   servidos por rutas que leen el config.
> - Pasá King Black a `negocios/kingblack/config.json` sin cambiar nada visible: mismos colores, logo, textos,
>   seña de $1.000 y cancelación desde la app hasta 2 horas antes.
> - Armá `negocios/mabyspa/config.json` con los datos provisorios de la demo
>   (`../turnera-clientes/mabyspa/demo/index.html`: colores, tipografías; logo en `logo.png` de esa carpeta),
>   seña de $5.000, sin cancelar desde la app, y la política "Podés cancelar hasta 24 hs antes. La seña no se
>   devuelve si cancelás." WhatsApp e Instagram vacíos hasta tener la ficha.
> - No toques `horario` ni `diasAtencion` del config: los saca la etapa B.
>
> Pruebas: `npx tsc --noEmit`, `npm run lint`, `npm run build`, y levantar en local con `NEGOCIO=kingblack` y
> con `NEGOCIO=mabyspa`: reserva completa (con y sin seña), pantalla del turno, panel, los dos manifiestos y los
> íconos. Con `NEGOCIO=noexiste`, que falle con un mensaje claro.

Datos de configuración que no son personales (nombre, colores, logo) pueden ir en este repo. CUIT, teléfonos
personales o datos de clientes, no.

### A2. Reserva con el diseño de la demo de Maby (hecha en la rama `etapa-a2`, reemplaza a la C)

La reserva del cliente se ve y funciona como la vista "Cliente" de la demo, sin el paso de locales (B) ni el
comprobante (D). Lo que quedó:

- Estilo `spa` en el config (Maby) con el diseño de la demo: encabezado con logo redondo, nombre en mayúsculas y
  `bajada`; barra de pasos y botón con el degradé del acento (`colores.acentoClaro`); tarjetas con borde; días en
  pastillas y horarios en 4 columnas. King Black sigue con `barberia`, igual que antes.
- Funciones con su propio campo en `reserva` del config, para cualquier estilo: `saltarProfesionalUnico`
  ("Te atiende Mabe."), `categorias` (columna `categoria` en servicios, editable en el panel), `comentario` (hasta
  300 caracteres, se ve en la agenda), `politica` (en el último paso) y `consultas` (WhatsApp e Instagram, si están
  cargados). King Black las tiene apagadas.
- Migración `003-categoria-comentario.sql`.
- Datos de prueba: `npm run db:mabyspa` arma la base local `turnera_mabyspa` con `db/seed-mabyspa.sql` y
  `npm run dev:mabyspa` levanta la app con ella.

### B. Locales, días por local, horarios con corte y tiempo entre turnos (8 a 12 h)

Hecha en la rama `etapa-b`. Lo que quedó, además del pedido de abajo:

- `horario` y `diasAtencion` ya no están en el config: cada profesional tiene su horario por día en Equipo (editor
  nuevo para todos los negocios; los horarios cargados se muestran y se guardan tal cual).
- El local solo se muestra (reserva, pantalla del turno, agenda, Cargar turno y cambios de horario) con dos o más
  locales activos. Con uno, los horarios se guardan con ese local pero nada cambia a la vista.
- Un local no se puede desactivar mientras algún horario lo use.
- "Tiempo entre turnos" es una opción propia en "Más". El panel (Cargar turno y Cambiar horario) no usa el margen.
- `seed.sql` (King Black) sigue sin locales; los dos de prueba están en `seed-mabyspa.sql`, con los días de la demo.
- Migración `004-locales.sql`.

> Mabe atiende sola en dos locales según el día, a veces con un corte al mediodía. Necesito:
>
> - Tabla `locales` (nombre, dirección, activo) y `local_id` opcional en `horarios` y en `turnos`. Con uno o
>   ningún local activo, todo funciona y se ve como hoy (King Black no tiene locales cargados).
> - `horarios` ya admite varias franjas por día, pero el panel hoy solo elige días y usa el horario fijo de
>   `NEGOCIO.horario`. Reemplazalo: en Equipo, para cada profesional y cada día de la semana, si atiende, en qué
>   local (si hay más de uno) y uno o dos horarios, con "+ Agregar un corte" como en la demo. Validá que las
>   franjas no se pisen. Sacá `horario` y `diasAtencion` del config.
> - Al guardar horarios nuevos, si quedan turnos futuros (pendientes o confirmados) fuera del horario o en otro
>   local, mostrá cuáles son antes de guardar. No los canceles solo.
> - Sección "Locales" en "Más" del panel: agregar, editar nombre y dirección, desactivar.
> - Tiempo entre turnos por negocio (sin pausa, 10, 15 o 30 minutos), guardado en la base (tabla `ajustes` de
>   una fila) y editable en el panel. La disponibilidad lo respeta como margen alrededor de los turnos existentes
>   (`inicio - margen`, `fin + margen`), no alargando el turno nuevo, así no se pierde el último horario del día.
>   No toques la exclusion constraint. "Cargar turno" en el panel puede ignorar el margen.
> - Reserva: si hay más de un local activo con días de atención, agregá el paso "¿En qué local?" después del
>   servicio, con "Nombre, dirección" y abajo "Atiende los lunes, miércoles y viernes"; los días del calendario
>   se habilitan según el local elegido. En el estilo `spa`, como en la demo (ícono con el número del local).
> - El local de cada turno sale del horario de ese día (también en "Cargar turno" y al reprogramar), queda
>   guardado en el turno y se muestra en la pantalla del turno y en la agenda del panel.
> - Un turno en un local ocupa ese horario en todos (la disponibilidad ya es por profesional; que siga así).
> - Los cierres siguen como hoy: por profesional o de todo el negocio.
> - Migración `004-locales.sql` idempotente que deje a King Black igual (sin locales, sin margen), reflejada en
>   `schema.sql`. En `seed.sql` y en `seed-mabyspa.sql`, dos locales de prueba.
>
> Pruebas: `npx tsc --noEmit`, `npm run lint`, y en local con dos locales: Local 1 lunes, miércoles y viernes de
> 10 a 19; Local 2 martes y jueves de 10 a 13 y de 14 a 19; margen de 15 minutos. Verificá que los horarios
> ofrecidos respetan el corte y el margen, y que un turno del martes no aparece en el Local 1. Con un solo
> profesional y sin locales (como King Black), que todo siga igual que antes.

### C. (Reemplazada por la A2)

### D. Comprobante y confirmación por WhatsApp (3 a 5 h)

> En la pantalla de turno confirmado, reemplazá las acciones por: "Descargar comprobante", "Escribile a
> <profesional>" y "Sacar otro turno". El comprobante es una imagen (canvas) con logo, colores y tipografías del
> negocio y los datos del turno; el botón la guarda en el celular (Web Share API con el archivo si está
> disponible, si no, descarga). En la agenda del panel, en cada turno confirmado, sumá "Enviar confirmación", que
> abre WhatsApp al celular del cliente con el mensaje armado, y marcá el turno como "confirmación enviada".

### E. Instalación de Maby Spa (4 a 6 h)

1. Config `negocios/mabyspa/config.json`, logo e íconos (skill `alta-cliente`).
2. Coolify: app nueva desde el mismo repo con `NEGOCIO=mabyspa`, base PostgreSQL 17 propia, backups diarios,
   dominio (ej. `turnos.nexods.com.ar` o un subdominio por cliente), HTTPS.
3. Migraciones, usuario admin para Mabe, carga de servicios, locales y horarios.
4. Prueba completa con una reserva real hecha por Diego. Si quiere seña: Mabe vincula su Mercado Pago y se
   prueba un pago real de $5.000 que después se devuelve.

### F. Si sobra tiempo

- Resumen del mes en el panel (como en la demo, con "facturado estimado").
- Bloquear solo unas horas de un día, además de días completos.
