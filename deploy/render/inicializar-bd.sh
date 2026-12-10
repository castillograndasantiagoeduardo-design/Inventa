#!/usr/bin/env bash
# ==============================================================================
# inicializar-bd.sh — Crea y siembra la base de datos de la demo de Inventa.
#
# Se ejecuta durante `docker build` (la imagen sale con la BD lista) y, como respaldo,
# desde entrypoint.sh si el datadir llegara vacío.
#
#   1. mysqld --initialize-insecure sobre un datadir limpio.
#   2. Arranca un MySQL temporal (solo socket/127.0.0.1).
#   3. Crea las bases `inventa` e `inventa_central` y el usuario de la aplicación.
#   4. Aplica los .sql en el MISMO orden que el aprovisionador de empresas
#      (Backend/packages/database/src/tenancy/aprovisionador.ts) + la base central.
#   5. Seeds: roles/permisos + super-admin, datos de demo y directorio central.
#   6. Apaga MySQL limpiamente.
#
# Variables requeridas: DB_USER, DB_PASSWORD, SEED_SUPERADMIN_PASSWORD, SEED_DEMO_PASSWORD.
# ==============================================================================
set -euo pipefail

CNF=/etc/inventa/my.cnf
DATADIR=/var/lib/inventa-mysql
SOCKET=/var/run/mysqld/mysqld.sock
SQL_DIR=/app/Docs/database
BACKEND_DIR=/app/Backend
# Permisos de Deno para los seeds (mismos que las tareas seed:* de deno.json, sin red externa).
DENO_FLAGS=(--cached-only --allow-net --allow-env --allow-read --allow-ffi --allow-run --allow-sys)

# Esquema operativo, en orden (copia de ARCHIVOS_ESQUEMA_EMPRESA del aprovisionador).
ARCHIVOS_EMPRESA=(
  INVENTA_FULL_BD.sql
  cambios/002-turnos-un-abierto-por-usuario.sql
  cambios/007-cierre-administrativo-turnos.sql
  cambios/008-cotizaciones-b2b-y-credito.sql
  cambios/010-creditos-b2b.sql
  cambios/011-abonos-credito-b2b.sql
  cambios/012-avisos-pago-credito-b2b.sql
  cambios/013-perfil-tributario-y-tarifas-iva.sql
  cambios/014-underwriting-habeas-data-y-pagares.sql
  cambios/015-facturacion-electronica-dian-radian.sql
  cambios/016-cartera-mora-usura-ley2157.sql
  cambios/017-correcciones-b2b-fiscal-radian-underwriting.sql
)

log() { echo "[inicializar-bd] $*"; }

: "${DB_USER:?falta DB_USER}"
: "${DB_PASSWORD:?falta DB_PASSWORD}"
: "${SEED_SUPERADMIN_PASSWORD:?falta SEED_SUPERADMIN_PASSWORD}"
: "${SEED_DEMO_PASSWORD:?falta SEED_DEMO_PASSWORD}"
DB_NAME="${DB_NAME:-inventa}"
DB_CENTRAL_NAME="${DB_CENTRAL_NAME:-inventa_central}"
# INVENTA_FULL_BD.sql y el script central traen `USE inventa` / `USE inventa_central` fijos.
if [[ "$DB_NAME" != "inventa" || "$DB_CENTRAL_NAME" != "inventa_central" ]]; then
  log "ERROR: los .sql usan las bases 'inventa' e 'inventa_central'; no cambies DB_NAME ni DB_CENTRAL_NAME."
  exit 1
fi

log "1/6 Inicializando datadir en $DATADIR"
rm -rf "${DATADIR:?}"/* "$DATADIR"/.[!.]* 2>/dev/null || true
mkdir -p "$DATADIR" /var/run/mysqld
chown -R mysql:mysql "$DATADIR" /var/run/mysqld
mysqld --defaults-file="$CNF" --initialize-insecure

log "2/6 Arrancando MySQL temporal"
mysqld --defaults-file="$CNF" &
MYSQL_PID=$!
for _ in $(seq 1 120); do
  if mysqladmin --socket="$SOCKET" -uroot ping --silent 2>/dev/null; then break; fi
  if ! kill -0 "$MYSQL_PID" 2>/dev/null; then log "ERROR: mysqld terminó durante el arranque"; exit 1; fi
  sleep 1
done
mysqladmin --socket="$SOCKET" -uroot ping --silent

MYSQL=(mysql --socket="$SOCKET" -uroot --default-character-set=utf8mb4)

log "3/6 Creando bases y usuario de la aplicación"
"${MYSQL[@]}" <<SQL
CREATE DATABASE IF NOT EXISTS inventa DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
-- mysql_native_password: conexión TCP local sin TLS; evita el intercambio de clave RSA que
-- caching_sha2_password exige en la primera autenticación completa (solo localhost, sin red).
CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED WITH mysql_native_password BY '${DB_PASSWORD}';
CREATE USER IF NOT EXISTS '${DB_USER}'@'127.0.0.1' IDENTIFIED WITH mysql_native_password BY '${DB_PASSWORD}';
-- ALL en *.*: el registro de cuentas (/registro) crea bases nuevas inventa_emp_<id>.
GRANT ALL PRIVILEGES ON *.* TO '${DB_USER}'@'localhost';
GRANT ALL PRIVILEGES ON *.* TO '${DB_USER}'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL

log "4/6 Aplicando esquemas"
log "    central/INVENTA_CENTRAL_BD.sql"
"${MYSQL[@]}" < "$SQL_DIR/central/INVENTA_CENTRAL_BD.sql"
for archivo in "${ARCHIVOS_EMPRESA[@]}"; do
  log "    $archivo"
  "${MYSQL[@]}" inventa < "$SQL_DIR/$archivo"
done
log "    triggers creados: $("${MYSQL[@]}" -N -e "SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA='inventa'")"

log "5/6 Sembrando datos de demo"
cd "$BACKEND_DIR"
export DB_HOST=127.0.0.1 DB_PORT=3306 DB_NAME DB_CENTRAL_NAME
# Cada seed tiene un tope de 600 s: si un pool queda abierto y Deno no termina, el build
# falla rápido con un mensaje claro en vez de colgarse hasta el timeout de Render.
SEED_TIMEOUT=600
ejecutar_seed() {
  local seed="$1"; shift
  if ! timeout "$SEED_TIMEOUT" "$@"; then
    log "ERROR: el seed $seed falló o no terminó en ${SEED_TIMEOUT} s (¿un pool de MySQL quedó abierto?)"
    exit 1
  fi
}
# run.ts solo crea el super-admin con NODE_ENV=development (únicamente para este proceso).
ejecutar_seed run.ts env NODE_ENV=development deno run "${DENO_FLAGS[@]}" packages/database/src/seeds/run.ts
ejecutar_seed demo.seed.ts deno run "${DENO_FLAGS[@]}" packages/database/src/seeds/demo.seed.ts
ejecutar_seed central.seed.ts deno run "${DENO_FLAGS[@]}" packages/database/src/seeds/central.seed.ts

log "6/6 Apagando MySQL temporal"
mysqladmin --socket="$SOCKET" -uroot shutdown
wait "$MYSQL_PID" || true
log "Base de datos de demo lista."
