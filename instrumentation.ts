// Next.js corre esto una vez al arrancar el servidor: revisa el config del negocio (ver lib/arranque.ts).
// El import va dentro del if para que no entre en el código del Edge Runtime, donde no existe process.exit.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") await import("@/lib/arranque");
}
