# Turnera — Turnos online para negocios de servicios

App de turnos para peluquerías, barberías, estética, uñas, tatuajes y otros negocios que atienden con turno.
Cada negocio tiene su propia instalación, con su nombre, logo y colores.

---

## Funcionalidades

- **Reserva online para clientes**: eligen servicio, profesional, día y horario desde el celular. Se instala
  como app desde el navegador.
- **Panel del negocio**: agenda diaria con navegación día por día, login por usuario y roles (administrador y
  profesional). También se instala como app, separada de la de clientes.
- **Gestión de turnos**: carga manual desde el panel, estados (confirmado, atendido, no vino, cancelado) y
  cambio de horario con confirmación del cliente.
- **Equipo, servicios y precios**: alta y baja de profesionales con sus días de trabajo y servicios con duración
  y precio.
- **Cierres**: vacaciones, feriados o ausencias de un profesional o de todo el local.
- **Seña con Mercado Pago**: el cliente paga una seña al reservar, con la cuenta del negocio vinculada por OAuth.
  Devoluciones automáticas cuando cancela el negocio.
- **Avisos por WhatsApp**: el panel arma el mensaje (recordatorio, cambio de horario) y el negocio lo envía
  desde su celular. No hay envío automático.

## Stack

| Capa | Tecnología |
|---|---|
| Framework | Next.js 15.5 (App Router) |
| Lenguaje | TypeScript |
| Base de datos | PostgreSQL 17, con `pg` (sin ORM) |
| Login | NextAuth v4 |
| Pagos | Mercado Pago (OAuth, Checkout Pro, webhooks) |
| Deploy | Coolify |

## Correr en local

```bash
cp .env.example .env.local   # completar las variables (ver abajo)
docker compose up -d db      # Postgres en el puerto 5433, con schema.sql y seed.sql
npm install
node scripts/crear-admin.mjs "Tu nombre" tu@email.com una-clave   # usuario para entrar al panel
npm run dev                  # http://localhost:3000
```

> Para empezar de cero con la base:
> ```bash
> docker compose down -v && docker compose up -d db
> ```

## Base de datos y migraciones

- `db/schema.sql` crea la base completa de una instalación nueva.
- `db/migraciones/` tiene los cambios para bases que ya existen, numerados en orden. Se pueden correr más de una
  vez sin romper nada.
- En producción, cada migración se corre **antes** de subir el código que la usa. En Coolify: base de datos →
  Import Backup → subir el archivo `.sql`, sin tildar "Replace objects that already exist".

```bash
# En local
docker exec -i turnera-db psql -U turnera -d turnera -v ON_ERROR_STOP=1 < db/migraciones/002-reprogramacion.sql
```

## Variables de entorno

| Variable | Descripción |
|---|---|
| `DATABASE_URL` | Conexión a PostgreSQL |
| `NEXTAUTH_URL` | URL pública de la app, sin `/` al final. Se usa también para los links de Mercado Pago y WhatsApp |
| `NEXTAUTH_SECRET` | Clave para firmar las sesiones (`openssl rand -base64 32`) |
| `MP_CLIENT_ID` | Client ID de la app de Mercado Pago |
| `MP_CLIENT_SECRET` | Client Secret de la app de Mercado Pago |
| `MP_WEBHOOK_SECRET` | Clave para verificar la firma de las notificaciones de Mercado Pago |
| `MP_MODO_PRUEBA` | `true` para usar cuentas y tarjetas de prueba de Mercado Pago |
| `CLAVE_CIFRADO_TOKENS` | Cifra en la base los tokens de Mercado Pago del negocio (`openssl rand -base64 32`) |

Los valores reales van en Coolify, nunca en el repositorio.

## Estructura del proyecto

```
app/              Páginas y rutas (Next.js App Router)
  reservar/       Reserva online
  turno/[token]/  Página del turno del cliente (pago de la seña, cancelación, cambio de horario)
  admin/          Panel del negocio
  api/            Disponibilidad, reservas, Mercado Pago
components/       Componentes compartidos
lib/              Datos del negocio (config.ts), base, disponibilidad, pagos, Mercado Pago
db/               Schema, datos de ejemplo y migraciones
clientes/         Formato de la ficha para dar de alta un negocio (las fichas van en un repo privado aparte)
docs/             Planes de trabajo
.claude/skills/   Skills para Claude Code: demo personalizada y alta de cliente
scripts/          Crear usuario admin, validar fichas
public/           Logo, íconos y manifiestos de las apps instalables
```

## Adaptar a otro negocio

Hoy los datos del negocio están en el código: nombre, horario, seña y plazos en `lib/config.ts`; colores en
`app/globals.css`; logo, íconos y manifiestos en `public/`. Está planificado pasarlos a la base de datos para
que una misma versión sirva para cualquier negocio.

---

Desarrollado por [Diego Pistorio](https://github.com/DiegoPistorio)
