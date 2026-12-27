// Next.js corre esto una vez al arrancar el servidor. Si el config del negocio no existe o está incompleto,
// la app no levanta: mejor un error claro en los logs de Coolify que mostrar otro negocio sin avisar.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { negocio } = await import("@/lib/negocio");
  try {
    const n = negocio();
    console.log(`Negocio: ${n.nombre} (NEGOCIO=${n.clave})`);
  } catch (e) {
    console.error(`\n${(e as Error).message}\n`);
    process.exit(1);
  }
}
