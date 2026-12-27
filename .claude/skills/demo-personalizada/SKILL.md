---
name: demo-personalizada
description: Arma una demo de la turnera con la marca de un negocio (logo, colores, tipografías, servicios, locales) a partir de capturas de su Instagram o de lo que mande el negocio. Usar cuando Diego pida una demo para un potencial cliente.
---

# Demo personalizada para un potencial cliente

Objetivo: en menos de una hora, una página HTML que el negocio abra en el celular y sienta que es **su** app
de turnos. Es solo para mostrar: no tiene servidor, no cobra nada y los datos se inventan.

La plantilla es `plantilla-demo.html` (en esta carpeta). Es la demo de Maby Spa, que ya fue revisada por Diego:
cliente y panel, servicios por categoría, dos locales con días distintos, horarios con corte, tiempo entre
turnos, carga manual, confirmación por WhatsApp, comprobante en imagen y resumen del mes.

## 1. Juntar el material

Pedile a Diego capturas del Instagram del negocio (perfil con foto, biografía, historias destacadas de servicios
y precios, un par de publicaciones). Instagram no se puede abrir desde acá: hacen falta las capturas.

De ahí sacá, y anotá lo que falte como "a confirmar":
- Nombre del negocio y cómo lo escribe en su logo (ej. "MABY SPA" / "ESTÉTICA & BIENESTAR").
- Nombre de quien atiende, si es una sola persona.
- Servicios, agrupados en categorías, con duración y precio. Si no hay precios, inventá valores razonables y
  aclaralo en la demo ("precios de ejemplo").
- Locales y días, WhatsApp e Instagram.
- Paleta (4 a 6 colores tomados del logo y las publicaciones) y estilo de letra (serif elegante, condensada,
  geométrica, etc.).

## 2. Logo

Recortalo de la foto de perfil:

```bash
python3 .claude/skills/demo-personalizada/recortar-logo.py captura.jpg <centro_x> <centro_y> <radio> ../turnera-clientes/<cliente>/demo
```

Mirá `logo-vista-previa.png`: que no queden bordes de la interfaz de Instagram ni íconos encima (por ejemplo,
el corazón de "Seguir"). Si el logo no es redondo, usá `--cuadrado`.

## 3. Armar la demo

Copiá `plantilla-demo.html` a `../turnera-clientes/<cliente>/demo/plantilla.html` y cambiá **solo**:

1. El bloque `CONFIGURACIÓN DEL NEGOCIO` del script: `NEGOCIO`, `MARCA` (título, bajada y una `clave` en
   minúsculas), `PROFESIONAL`, `WHATSAPP` (10 dígitos, sin 0 ni 15), `INSTAGRAM`, `LOCALES`, `SEMANA`,
   `CATEGORIAS`, `SERVICIOS` y `CLIENTAS` (nombres de ejemplo variados, de hombres y mujeres si el rubro lo
   permite).
2. Los colores en `:root` dentro de `<style>`: `--bg`, `--sup`, `--sup2`, `--ink`, `--suave`, `--borde`,
   `--oro` (color de acento), `--oro2` (acento claro), `--oro-s` (acento muy oscuro, para fondos), `--sobre`
   (texto encima del acento). Si la marca es clara, cambiá también `color-scheme` y `theme-color`.
3. Las tipografías: el `<link>` de Google Fonts y `--tit`, `--caps`, `--txt`.
4. El gradiente de `.btn` y de `.pasos span.on`, que usan los tonos del acento.

Después generá el HTML final reemplazando `__NOMBRE__` por el nombre del negocio y `__LOGO__` por el
contenido de `logo.b64`:

```bash
cd ../turnera-clientes/<cliente>/demo
python3 -c "s=open('plantilla.html').read().replace('__NOMBRE__','<Nombre>').replace('__LOGO__',open('logo.b64').read()); open('index.html','w').write(s)"
```

## 4. Revisar

Abrila en el navegador a 390 px de ancho y recorré: reservar un turno (con y sin seña), el comprobante, el
panel (agenda, cargar turno, servicios, horarios con corte, resumen). Sin errores en la consola, sin scroll
horizontal y con buen contraste en botones y textos chicos. Mostrale a Diego capturas antes de darla por lista.

## 5. Entregar

La demo es un solo archivo `index.html`. Diego la comparte como artifact desde claude.ai (como la de Maby Spa)
o como archivo por WhatsApp. Lleva el nombre y el logo de un negocio real: solo se arma para ese negocio y se
presenta siempre como demo.

Reglas:
- No pongas datos personales reales de clientes del negocio: los nombres de ejemplo son inventados.
- Los textos siguen las reglas del producto (ver `CLAUDE.md`): "cliente", "el negocio", sin "barbería".
- Todo lo que falte confirmar con el negocio, listalo al final para Diego.
