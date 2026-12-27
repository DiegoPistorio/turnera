import { negocio } from "@/lib/negocio";

// Se corre una vez al arrancar el servidor (desde instrumentation.ts, solo en Node.js). Si el config del negocio
// no existe o está incompleto, la app no levanta: mejor un error claro en los logs de Coolify que mostrar otro
// negocio sin avisar.
try {
  const n = negocio();
  console.log(`Negocio: ${n.nombre} (NEGOCIO=${n.clave})`);
} catch (e) {
  console.error(`\n${(e as Error).message}\n`);
  process.exit(1);
}
