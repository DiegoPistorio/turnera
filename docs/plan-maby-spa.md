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

- [ ] Aplicar y subir la etapa 1 (textos neutros), que ya está como commit.
- [ ] Mirar la memoria del VPS con `free -h` y `docker stats --no-stream`. Con 2 GB, una segunda instalación más
      la compilación de Next.js puede quedarse sin memoria. Si queda menos de 700 MB libres, agrandar el VPS a 4 GB
      antes de instalar Maby.
- [ ] Datos de Mabe (ficha): direcciones de los dos locales, qué días está en cada uno, horarios y corte para
      almorzar, servicios con duración y precio, logo original, WhatsApp e Instagram, si quiere seña.

## Etapas

Cada etapa es un pedido para Claude Code. Copiar el texto del pedido tal cual.

### A. Marca y datos del negocio por instalación (6 a 10 h)

> Hoy `lib/config.ts`, `app/globals.css`, `app/layout.tsx`, `lib/apps.ts` y los íconos y manifiestos de `public/`
> tienen fijos los datos de King Black. Quiero que cada instalación elija su negocio con una variable de entorno
> `NEGOCIO` (por ejemplo `kingblack` o `mabyspa`) que apunte a `negocios/<clave>/config.json` más su carpeta de
> imágenes `public/negocios/<clave>/`. El config tiene: nombre, nombres cortos de las dos apps, colores (fondo,
> superficie, texto, texto suave, borde, acento, texto sobre acento), juego de tipografías (elegido entre 3 o 4
> que cargue `next/font`), zona horaria, días visibles, seña (monto, activa o no, minutos para pagar), textos de
> política, WhatsApp e Instagram del negocio. Los colores se inyectan como variables CSS desde el layout; los
> manifiestos y los íconos de las dos apps instalables se sirven desde rutas que leen el config. Sin `NEGOCIO`,
> usa `kingblack`, así su instalación no cambia. Pasá los datos actuales de King Black a su config sin cambiar
> nada visible. Probá las dos marcas en local.

Datos de configuración que no son personales (nombre, colores, logo) pueden ir en este repo. CUIT, teléfonos
personales o datos de clientes, no.

### B. Locales, días por local, horarios con corte y tiempo entre turnos (8 a 12 h)

> Necesito que un negocio pueda tener varios locales y que cada profesional atienda en un local distinto según
> el día, con uno o dos horarios por día (por ejemplo, de 10 a 13 y de 14 a 19). Agregá una tabla `locales`
> (nombre, dirección, activo) y el local a cada horario de `horarios`; si el negocio tiene un solo local, todo
> funciona como hoy y no se muestra nada de locales. Sumá un tiempo entre turnos configurable (0, 10, 15 o 30
> minutos) que la disponibilidad respete, sin tocar la exclusion constraint. En la reserva, si hay más de un
> local, agregá el paso "¿En qué local?" mostrando "Nombre, dirección" y abajo "Atiende los lunes, miércoles y
> viernes"; los días se habilitan según el local elegido. En el panel, en Equipo, que se pueda elegir por día el
> local y uno o dos horarios. Guardá el local en cada turno. Migración nueva que deje a King Black igual que hoy.

### C. Reserva para un negocio de una sola persona (3 a 5 h)

> Si el negocio tiene un solo profesional activo, saltá el paso "¿Con quién?" y mostrá "Te atiende <nombre>".
> Agregá categorías a los servicios (opcionales; si hay, la lista se agrupa por categoría). Agregá en el último
> paso un "Comentario para <profesional> (opcional)", máximo 300 caracteres, que se ve en el turno del panel.
> Mostrá debajo del resumen el texto de política del config y los botones de WhatsApp e Instagram del negocio
> en la pantalla de inicio.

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
