#!/usr/bin/env bash
# Crea desde cero la base local de prueba de Maby Spa (turnera_mabyspa) en el contenedor turnera-db, al lado de
# la de King Black, que no se toca. Si ya existía, la borra y la vuelve a armar: solo tiene datos de prueba.
# Uso: npm run db:mabyspa
set -euo pipefail
cd "$(dirname "$0")/.."

docker exec -e PGOPTIONS="-c client_min_messages=warning" turnera-db psql -U turnera -d postgres -v ON_ERROR_STOP=1 -q \
  -c "DROP DATABASE IF EXISTS turnera_mabyspa WITH (FORCE)" \
  -c "CREATE DATABASE turnera_mabyspa"
docker exec -i turnera-db psql -U turnera -d turnera_mabyspa -v ON_ERROR_STOP=1 -q < db/schema.sql
docker exec -i turnera-db psql -U turnera -d turnera_mabyspa -v ON_ERROR_STOP=1 -q < db/seed-mabyspa.sql

echo "Base turnera_mabyspa lista. Para entrar al panel, creá un usuario:"
echo "  DATABASE_URL=postgres://turnera:turnera_dev@localhost:5433/turnera_mabyspa node scripts/crear-admin.mjs \"Mabe\" email clave"
echo "Después: npm run dev:mabyspa"
