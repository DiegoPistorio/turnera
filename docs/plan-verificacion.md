# Plan: verificación automática de errores

Estado: **aprobado, pendiente de implementar.** Se retoma cuando termine el trabajo de Maby Spa
(`docs/plan-maby-spa.md`).

## Objetivo

Que en cada push a cualquier rama y en cada pull request se verifique todo solo con GitHub Actions, y que si algo
falla llegue un aviso (el mail de GitHub alcanza). Ejemplo de lo que hay que atrapar: `cambiarEstado` en
`app/admin/acciones.ts` fallaba en producción con "inconsistent types deduced for parameter $2". Compilaba bien y
solo se veía al ejecutar la consulta contra Postgres.

## Reglas

- Todo en castellano: nombres de pasos, mensajes de error e informes.
- Nada de secretos de producción en el repo ni en las pruebas: bases descartables, claves de prueba generadas en el
  momento y Mercado Pago simulado. Si hace falta un secreto en GitHub, se le avisa a Diego y lo carga él.
- Tiene que entrar en el plan gratis de GitHub Actions. El repo es público, así que no hay límite de minutos.
- Se trabaja en una rama `verificacion-automatica` que sale de `main`, con commits chicos y sin push hasta que Diego
  lo pida. No se tocan las ramas `prod-*`.
- Se compila y se prueba en un worktree aparte, con un Postgres descartable en el puerto 5434 y la app en el 3100,
  para no pisar el servidor de Diego.
- Al final, explicarle a Diego en pocas líneas cómo leer los resultados en GitHub y qué hacer cuando algo falla.

## Herramientas nuevas

Son tres dependencias de desarrollo y **Diego ya las aprobó**:

- `vitest` para las pruebas contra la base.
- `@playwright/test` para el navegador.
- `pixelmatch` para comparar capturas.

El código de la app no cambia y no cambia nada de lo que corre en producción.

## Pasos

1. **Controles básicos** (`.github/workflows/verificacion.yml`, en cada push y PR). Se corre por separado para cada
   negocio de `negocios/`: `npm ci`, `tsc`, `lint`, `build` con `NEGOCIO=<clave>` y la validación del config con
   `lib/negocio.ts`. La lista de negocios sale de la carpeta, así que uno nuevo entra solo.

2. **Base de datos** (`scripts/ci/verificar-migraciones.sh`). Paso a paso:
   - Levanta un Postgres 17 de servicio.
   - Carga el `schema.sql` de cada rama `prod-*`.
   - Aplica `db/migraciones/*.sql` en orden, dos veces. La segunda pasada no tiene que dar error.
   - Compara ese resultado (`pg_dump --schema-only`, normalizado) con el `db/schema.sql` de la rama. Si no coinciden,
     muestra la diferencia en castellano.

3. **Pruebas de los flujos críticos** (`pruebas/integracion/`). Corren contra el Postgres real, con la sesión
   simulada y Mercado Pago simulado: se intercepta `fetch` hacia `api.mercadopago.com`, así nunca sale nada real.
   - Horarios libres: intervalos, cierres y turnos que se pisan.
   - Turno web con y sin seña.
   - Cancelar.
   - Cambiar estado: atendido, ausente y volver a confirmado.
   - Reprogramar: proponer, aceptar, elegir otro horario y vencer.
   - "Cargar turno" del panel.

   El caso de `cambiarEstado` entra tal cual: una consulta que solo falla al ejecutarse en Postgres queda atrapada
   acá.

4. **Punta a punta** (`pruebas/e2e/`). Playwright a 390 px para cada negocio: reservar sin seña, entrar al panel con
   un admin creado en el momento, ver el turno en la agenda y marcarlo atendido. También controla que no haya
   scroll horizontal.

5. **Protección de producción** (job aparte, avisa pero no bloquea).
   - Para cada rama `prod-*` del remoto, levanta esa rama y `main` con el mismo negocio y la misma base sembrada.
   - Saca capturas de reserva, página del turno, login, agenda y equipo, y las compara.
   - Deja un informe en el resumen de la ejecución y las imágenes con las diferencias para descargar.
   - Se fija la fecha de la base y del navegador para que los horarios no cambien de un día al otro.

6. **Proteger `prod-*`.** Diego lo hace en la web de GitHub (Settings → Rules → Rulesets), con los pasos que se le
   pasen.
   - Hay un detalle: con la regla activa, un commit solo puede entrar a `prod-*` si ya pasó los controles. Los
     arreglos urgentes primero se suben a otra rama, esperan el ✓ y recién después se pasan a prod.
   - Se activa cuando `prod-kingblack` ya tenga los controles. Si se prende antes, bloquea.

7. **Producción viva** (`vigilancia-produccion.yml`).
   - Corre una vez por día y también después de cada push a `prod-*`. En ese caso espera a que Coolify termine, con
     reintentos hasta unos 10 minutos.
   - Revisa que la página de reserva y el login del panel respondan 200 con el contenido esperado.
   - Las URLs van en un archivo del repo, porque son públicas. Si falla, llega el mail de GitHub.
   - Ojo: GitHub apaga las tareas programadas si el repo pasa 60 días sin actividad.

8. **Revisión con Claude (opcional, consultar antes).** Queda para el final. Antes de hacer nada se le pasa a Diego
   el costo estimado por PR y qué secreto hay que cargar: una API key de Anthropic, o un token de su suscripción si
   tiene Pro/Max. Decide Diego.

## Secretos

Para los pasos 1 a 7 no hace falta ninguno. Las claves (`NEXTAUTH_SECRET`, `CLAVE_CIFRADO_TOKENS`) se generan en
cada ejecución y las bases se tiran al terminar.
