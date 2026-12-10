#!/usr/bin/env bash
# ==============================================================================
# entrypoint.sh — Arranque del contenedor de la demo de Inventa en Render.
#
# Orden: MySQL (BD ya sembrada en la imagen) → MCP (si ENABLE_MCP) → API (puerto $PORT).
# Disco efímero: cada arranque parte del estado sembrado en el build (demo reiniciada).
# Si la API o MySQL terminan, el contenedor sale con error y Render lo reinicia.
# El MCP no es crítico: si falla, la API sigue y el asistente muestra el error.
# ==============================================================================
set -uo pipefail

CNF=/etc/inventa/my.cnf
DATADIR=/var/lib/inventa-mysql
SOCKET=/var/run/mysqld/mysqld.sock
BACKEND_DIR=/app/Backend
DENO_FLAGS=(--cached-only --allow-net --allow-env --allow-read --allow-ffi --allow-run --allow-sys)

log() { echo "[entrypoint] $*"; }

MYSQL_PID=""
MCP_PID=""
API_PID=""

terminar() {
  log "Deteniendo servicios..."
  [[ -n "$API_PID" ]] && kill "$API_PID" 2>/dev/null
  [[ -n "$MCP_PID" ]] && kill "$MCP_PID" 2>/dev/null
  if [[ -n "$MYSQL_PID" ]] && kill -0 "$MYSQL_PID" 2>/dev/null; then
    timeout -k 2 10 mysqladmin --socket="$SOCKET" -uroot shutdown 2>/dev/null || kill "$MYSQL_PID" 2>/dev/null
    wait "$MYSQL_PID" 2>/dev/null
  fi
}
trap 'terminar; exit 0' TERM INT

# Render puede entregar el contenedor con un límite de archivos abiertos enorme (nofile ≈ 1e9);
# MySQL 8 reserva memoria en proporción a ese límite y, con 512 MB, el kernel lo mata (OOM)
# durante la inicialización de InnoDB sin dejar ningún error. Se fija un límite razonable.
ulimit -n 65536 2>/dev/null || true
MEMORIA_LIMITE="$(cat /sys/fs/cgroup/memory.max 2>/dev/null || cat /sys/fs/cgroup/memory/memory.limit_in_bytes 2>/dev/null || echo desconocida)"
log "Commit desplegado: ${RENDER_GIT_COMMIT:-desconocido}"
log "Límites del contenedor: nofile=$(ulimit -n), memoria=${MEMORIA_LIMITE}"

# --- 1. MySQL ------------------------------------------------------------------
if [[ ! -d "$DATADIR/mysql" ]]; then
  log "Datadir vacío: inicializando y sembrando la base (lento; normalmente ocurre en el build)."
  /app/deploy/render/inicializar-bd.sh || { log "ERROR: no se pudo inicializar la base"; exit 1; }
fi
mkdir -p /var/run/mysqld && chown mysql:mysql /var/run/mysqld

log "Arrancando MySQL..."
# La salida de mysqld va a la consola y también a un archivo para detectar "ready for connections"
# sin depender de mysqladmin (en Render, `mysqladmin ping` llegó a quedarse colgado sin límite).
MYSQLD_LOG=/tmp/mysqld-arranque.log
: > "$MYSQLD_LOG"
mysqld --defaults-file="$CNF" > >(tee -a "$MYSQLD_LOG") 2>&1 &
MYSQL_PID=$!

MYSQL_LISTO=0
for i in $(seq 1 120); do
  if grep -q 'ready for connections' "$MYSQLD_LOG" 2>/dev/null; then
    MYSQL_LISTO=1
    log "MySQL listo (${i}s)."
    break
  fi
  if ! kill -0 "$MYSQL_PID" 2>/dev/null; then
    wait "$MYSQL_PID"
    codigo_mysql=$?
    log "ERROR: mysqld terminó durante el arranque (código ${codigo_mysql}; 137 = SIGKILL, normalmente memoria agotada)"
    exit 1
  fi
  (( i % 10 == 0 )) && log "Esperando a MySQL (${i}s)..."
  sleep 1
done
if [[ "$MYSQL_LISTO" -ne 1 ]]; then
  log "ERROR: MySQL no estuvo listo en 120 s"
  terminar
  exit 1
fi
# Solo diagnóstico, en segundo plano: nunca bloquea el arranque de la API.
# -k 1: si mysqladmin ignora SIGTERM, se mata con SIGKILL un segundo después.
(
  if timeout -k 1 3 mysqladmin --socket="$SOCKET" -uroot --connect-timeout=2 ping --silent >/dev/null 2>&1; then
    log "Diagnóstico: mysqladmin ping OK."
  else
    log "Diagnóstico: mysqladmin ping no respondió en 3 s (no afecta el arranque)."
  fi
) &

cd "$BACKEND_DIR"

# --- 2. MCP (opcional) -----------------------------------------------------------
case "${ENABLE_MCP:-true}" in
  false | FALSE | 0 | no | NO)
    log "MCP desactivado (ENABLE_MCP=${ENABLE_MCP}); el Asistente IA no estará disponible."
    ;;
  *)
    log "Arrancando MCP en ${MCP_HOST:-127.0.0.1}:${MCP_PORT:-3002}..."
    deno run "${DENO_FLAGS[@]}" --v8-flags=--max-old-space-size="${MCP_MAX_HEAP_MB:-128}" \
      apps/mcp-server/src/main.ts &
    MCP_PID=$!
    ;;
esac

# --- 3. API ----------------------------------------------------------------------
log "Arrancando API en ${HOST:-0.0.0.0}:${PORT:-10000}..."
deno run "${DENO_FLAGS[@]}" --v8-flags=--max-old-space-size="${API_MAX_HEAP_MB:-160}" \
  apps/api/src/main.ts &
API_PID=$!

# Espera a que termine la API o MySQL (lo que ocurra primero) y apaga el resto.
wait -n "$API_PID" "$MYSQL_PID"
codigo=$?
log "Un proceso crítico terminó (código $codigo); cerrando el contenedor."
terminar
# Que la API o MySQL terminen siempre es un fallo: nunca se sale con 0.
if [[ "$codigo" -eq 0 ]]; then exit 1; fi
exit "$codigo"
