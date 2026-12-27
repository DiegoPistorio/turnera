// Arma los íconos de las dos apps instalables de un negocio a partir de su logo y sus colores.
// Uso: node scripts/iconos-negocio.mjs <clave>
// Lee negocios/<clave>/config.json y public/negocios/<clave>/logo.png, y escribe en public/negocios/<clave>/:
// icon-cliente-192/512, apple-icon-cliente (180) y lo mismo para el panel, que lleva la etiqueta "PANEL".
// Conviene un logo de 512 px o más: si es más chico, los íconos grandes salen borrosos.
import { readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const clave = process.argv[2];
if (!clave) {
  console.error("Uso: node scripts/iconos-negocio.mjs <clave>");
  process.exit(1);
}

const config = JSON.parse(readFileSync(path.join("negocios", clave, "config.json"), "utf8"));
const carpeta = path.join("public", "negocios", clave);
const logo = path.join(carpeta, "logo.png");
const { fondo, acento, sobreAcento } = config.colores;

const { width: anchoLogo } = await sharp(logo).metadata();
if (anchoLogo < 512) console.warn(`Aviso: el logo mide ${anchoLogo} px; los íconos de 512 van a salir borrosos.`);

async function icono(app, lado, archivo) {
  const panel = app === "panel";
  // El del cliente es el logo solo; el del panel, el logo más chico con la etiqueta abajo
  const tamLogo = Math.round(lado * (panel ? 0.74 : 0.94));
  const arriba = Math.round(panel ? lado * 0.03 : (lado - tamLogo) / 2);
  const capas = [
    {
      input: await sharp(logo).resize(tamLogo, tamLogo, { fit: "contain", background: "#0000" }).toBuffer(),
      top: arriba,
      left: Math.round((lado - tamLogo) / 2),
    },
  ];
  if (panel) {
    const alto = Math.round(lado * 0.2);
    const ancho = Math.round(lado * 0.84);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ancho}" height="${alto}">
      <rect width="${ancho}" height="${alto}" rx="${alto / 2}" fill="${acento}"/>
      <text x="50%" y="52%" dominant-baseline="middle" text-anchor="middle" fill="${sobreAcento}"
        font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="${Math.round(alto * 0.55)}"
        letter-spacing="${Math.round(alto * 0.04)}">PANEL</text>
    </svg>`;
    capas.push({ input: Buffer.from(svg), top: lado - alto - Math.round(lado * 0.04), left: Math.round((lado - ancho) / 2) });
  }
  await sharp({ create: { width: lado, height: lado, channels: 3, background: fondo } })
    .composite(capas)
    .png()
    .toFile(path.join(carpeta, archivo));
  console.log(`${carpeta}/${archivo}`);
}

for (const app of ["cliente", "panel"]) {
  await icono(app, 192, `icon-${app}-192.png`);
  await icono(app, 512, `icon-${app}-512.png`);
  await icono(app, 180, `apple-icon-${app}.png`);
}
