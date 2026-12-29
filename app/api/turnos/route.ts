import { NextRequest, NextResponse } from "next/server";
import { pool, query } from "@/lib/db";
import { negocio } from "@/lib/negocio";
import { ZONA_HORARIA } from "@/lib/zona-horaria";
import {
  localDelHorario,
  margenMinutos,
  obtenerDisponibilidad,
  obtenerDisponibilidadCualquiera,
  vencerPendientes,
} from "@/lib/disponibilidad";
import { crearPreferencia } from "@/lib/mercadopago";
import { bloqueaReserva, senaEfectiva } from "@/lib/sena";

export const dynamic = "force-dynamic";

const error = (mensaje: string, status: number) => NextResponse.json({ error: mensaje }, { status });

// POST /api/turnos → crea un turno desde la reserva pública
// body: { servicioId, profesionalId (0 = el primero disponible), inicio (ISO), nombre, telefono, comentario?,
//         localId? (el elegido en "¿En qué local?": el horario tiene que ser de ese local) }
// Con seña, el turno queda "pendiente" y guarda el horario hasta que se pague o venza el plazo.
// Responde { token, url }: el cliente sigue a Mercado Pago y vuelve a /turno/<token>.
// Sin seña (config del negocio), el turno queda confirmado y url es directamente /turno/<token>.
export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return error("Datos inválidos", 400);
  }

  const servicioId = Number(body.servicioId);
  const profesionalId = Number(body.profesionalId ?? 0);
  const inicioRaw = String(body.inicio ?? "");
  const localId = body.localId == null ? null : Number(body.localId);
  const nombre = String(body.nombre ?? "").trim();
  const telefono = String(body.telefono ?? "").replace(/\D/g, "");
  // Solo si el negocio lo pide en la reserva (config reserva.comentario)
  const comentario = negocio().reserva.comentario ? String(body.comentario ?? "").trim() || null : null;

  if (
    !servicioId ||
    !Number.isInteger(profesionalId) ||
    Number.isNaN(Date.parse(inicioRaw)) ||
    (localId !== null && !(Number.isInteger(localId) && localId > 0))
  ) {
    return error("Faltan datos del turno", 400);
  }
  if (nombre.length < 2) return error("Ingresá tu nombre.", 400);
  if (telefono.length < 8 || telefono.length > 15) {
    return error("Ingresá tu celular con característica, por ejemplo 11 2345 6789.", 400);
  }
  if (comentario && comentario.length > 300) return error("El comentario puede tener hasta 300 caracteres.", 400);

  const inicio = new Date(inicioRaw).toISOString();
  const fecha = new Date(inicio).toLocaleDateString("en-CA", { timeZone: ZONA_HORARIA });
  const sena = await senaEfectiva();

  try {
    // Con la seña fija en el config (sena.editable=false): sin cuenta de Mercado Pago no se puede cobrar, y
    // como no hay forma de apagarla desde el panel, no se toman reservas web (como siempre)
    if (await bloqueaReserva(sena)) {
      return error("Las reservas online no están disponibles en este momento. Escribinos por WhatsApp.", 503);
    }

    // 1. Confirmar que el horario sigue libre y ver qué profesionales pueden tomarlo
    await vencerPendientes();
    let candidatos: number[] = [];
    const opciones = { paraCliente: true, local: localId };
    if (profesionalId > 0) {
      const slots = await obtenerDisponibilidad(profesionalId, servicioId, fecha, opciones);
      if (slots.some((s) => s.inicio === inicio)) candidatos = [profesionalId];
    } else {
      const slots = await obtenerDisponibilidadCualquiera(servicioId, fecha, opciones);
      candidatos = slots.find((s) => s.inicio === inicio)?.profesionales ?? [];
    }
    if (candidatos.length === 0) {
      return error("Ese horario ya no está disponible. Elegí otro.", 409);
    }

    const [servicio] = await query<{ nombre: string; duracion_min: number; precio: string }>(
      `SELECT nombre, duracion_min, precio FROM servicios WHERE id = $1 AND activo`,
      [servicioId]
    );
    if (!servicio) return error("El servicio no existe.", 400);

    // 2. Guardar cliente y turno (pendiente de seña, o confirmado si no hay seña) en una transacción
    let turno: { id: number; token: string; vence_en: Date | null } | null = null; // vence_en: null si no hay seña
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: [cliente] } = await client.query(
        `INSERT INTO clientes (nombre, telefono) VALUES ($1, $2)
         ON CONFLICT (telefono) DO UPDATE SET nombre = EXCLUDED.nombre
         RETURNING id`,
        [nombre, telefono]
      );
      const margen = await margenMinutos(client);

      for (const pid of candidatos) {
        await client.query("SAVEPOINT intento");
        try {
          // El chequeo de disponibilidad de más arriba es anterior a esta transacción: dos reservas a la vez
          // para el mismo profesional podrían pasarlo juntas. La exclusion constraint frena una superposición
          // literal, pero no conoce el margen (es un ajuste de la base, no algo fijo de cada turno). Por eso acá
          // se toma un lock por profesional (serializa los intentos concurrentes sobre su agenda) y se repite la
          // comprobación, esta vez con el margen, ya adentro de la transacción.
          await client.query("SELECT pg_advisory_xact_lock($1)", [pid]);
          const { rows: ocupado } = await client.query(
            `SELECT 1 FROM turnos
              WHERE profesional_id = $1
                AND estado IN ('pendiente', 'confirmado', 'completado')
                AND tstzrange(inicio - make_interval(mins => $4::int), fin + make_interval(mins => $4::int), '[)')
                    && tstzrange($2::timestamptz, $2::timestamptz + make_interval(mins => $3::int), '[)')
              LIMIT 1`,
            [pid, inicio, servicio.duracion_min, margen]
          );
          if (ocupado.length > 0) {
            await client.query("ROLLBACK TO SAVEPOINT intento");
            continue;
          }

          const { rows: [t] } = await client.query(
            `INSERT INTO turnos (cliente_id, profesional_id, servicio_id, inicio, fin, precio, origen,
                                 estado, sena, vence_en, comentario, local_id)
             VALUES ($1, $2, $3, $4::timestamptz, $4::timestamptz + make_interval(mins => $5::int), $6, 'web',
                     CASE WHEN $9 THEN 'pendiente' ELSE 'confirmado' END::estado_turno, $7,
                     CASE WHEN $9 THEN now() + make_interval(mins => $8::int) END, $10, ${localDelHorario("$2", "$4")})
             RETURNING id, token, vence_en`,
            [cliente.id, pid, servicioId, inicio, servicio.duracion_min, servicio.precio,
             sena.activa ? sena.monto : 0, sena.minutosParaPagar, sena.activa, comentario]
          );
          turno = t;
          break;
        } catch (e) {
          // 23P01 = la exclusion constraint frenó una superposición: probamos con el siguiente
          if ((e as { code?: string }).code === "23P01") {
            await client.query("ROLLBACK TO SAVEPOINT intento");
            continue;
          }
          throw e;
        }
      }

      if (!turno) {
        await client.query("ROLLBACK");
        return error("Ese horario se acaba de ocupar. Elegí otro.", 409);
      }
      await client.query("COMMIT");
    } catch (e) {
      await client.query("ROLLBACK").catch(() => {});
      throw e;
    } finally {
      client.release();
    }

    if (!sena.activa) {
      return NextResponse.json({ token: turno.token, url: `/turno/${turno.token}` }, { status: 201 });
    }

    // 3. Preferencia de pago en Mercado Pago (con la cuenta del negocio)
    try {
      const preferencia = await crearPreferencia({
        turnoToken: turno.token,
        titulo: `Seña ${servicio.nombre} - ${negocio().nombre}`,
        monto: sena.monto,
        venceEn: turno.vence_en!,
      });
      await query(`UPDATE turnos SET mp_preferencia_id = $2 WHERE id = $1`, [turno.id, preferencia.id]);
      return NextResponse.json({ token: turno.token, url: preferencia.initPoint }, { status: 201 });
    } catch (e) {
      // Sin link de pago el turno no se puede confirmar: se libera el horario enseguida
      console.error("No se pudo crear la preferencia de Mercado Pago:", e);
      await query(`UPDATE turnos SET estado = 'vencido' WHERE id = $1 AND estado = 'pendiente'`, [turno.id]);
      return error("No pudimos conectar con Mercado Pago. Probá de nuevo en unos minutos.", 502);
    }
  } catch (err) {
    console.error(err);
    return error("No se pudo reservar el turno. Probá de nuevo.", 500);
  }
}
