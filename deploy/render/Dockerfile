# ==============================================================================
# Inventa — contenedor de DEMO para Render Free: MySQL 8 + API (Deno) + MCP (Deno).
#
# Contexto de build: la RAÍZ del repositorio (Deno resuelve @inventa/contracts en
# ../Shared y el esquema SQL vive en ../Docs/database).
#   docker build -f deploy/render/Dockerfile -t inventa-demo .
#   docker run --rm -m 512m --memory-swap 512m -p 10000:10000 \
#     -e JWT_SECRET=<32+ caracteres> -e RESET_HMAC_SECRET=<32+ caracteres> inventa-demo
#
# La base de datos se crea y se siembra DURANTE EL BUILD: el arranque tras la suspensión
# de Render solo levanta MySQL sobre datos listos. El disco es efímero, así que cada
# arranque vuelve al estado sembrado (demo reiniciada).
# Los secretos (JWT_SECRET, RESET_HMAC_SECRET, GEMINI_API_KEY) NO entran en la imagen:
# se inyectan en tiempo de ejecución desde Render.
# ==============================================================================

FROM denoland/deno:bin-2.9.2 AS deno

FROM mysql:8.0.46

COPY --from=deno /deno /usr/local/bin/deno

ENV DENO_DIR=/app/.deno-cache \
    DENO_NO_UPDATE_CHECK=1 \
    DENO_NO_PROMPT=1 \
    NO_COLOR=1

WORKDIR /app

# --- Código y esquema --------------------------------------------------------------
COPY Backend/ /app/Backend/
COPY Shared/ /app/Shared/
COPY Docs/database/ /app/Docs/database/
COPY deploy/render/my.cnf /etc/inventa/my.cnf
COPY deploy/render/entrypoint.sh deploy/render/inicializar-bd.sh /app/deploy/render/

# Normaliza fin de línea (por si se construye desde una copia de Windows con CRLF).
RUN sed -i 's/\r$//' /app/deploy/render/*.sh /etc/inventa/my.cnf \
 && find /app/Docs/database -name '*.sql' -exec sed -i 's/\r$//' {} + \
 && chmod +x /app/deploy/render/*.sh

# --- Dependencias de Deno (npm + jsr) en la imagen: en ejecución se usa --cached-only --
# argon2 trae binarios precompilados (prebuilds/linux-x64): no necesita su script de instalación.
RUN cd /app/Backend \
 && deno install --entrypoint \
      apps/api/src/main.ts \
      apps/mcp-server/src/main.ts \
      packages/database/src/seeds/run.ts \
      packages/database/src/seeds/demo.seed.ts \
      packages/database/src/seeds/central.seed.ts

# --- Base de datos de demo sembrada en la imagen -------------------------------------
# Contraseñas FIJAS de demostración (documentadas en Docs/demo/DESPLIEGUE-RENDER-DEMO.md).
# MySQL solo escucha en 127.0.0.1 dentro del contenedor.
ARG DEMO_PASSWORD=Demo.Inventa.Expo26
ENV DB_HOST=127.0.0.1 \
    DB_PORT=3306 \
    DB_USER=inventa_app \
    DB_PASSWORD=inventa_demo_interna \
    DB_NAME=inventa \
    DB_CENTRAL_NAME=inventa_central \
    EMPRESA_POR_DEFECTO_ID=1 \
    EMPRESA_POR_DEFECTO_NOMBRE="Inventa Demo" \
    ESQUEMA_EMPRESA_DIR=/app/Docs/database/

RUN SEED_SUPERADMIN_PASSWORD="$DEMO_PASSWORD" SEED_DEMO_PASSWORD="$DEMO_PASSWORD" \
    /app/deploy/render/inicializar-bd.sh

# --- Ejecución ---------------------------------------------------------------------
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=10000 \
    MCP_HOST=127.0.0.1 \
    MCP_PORT=3002 \
    MCP_SERVER_URL=http://127.0.0.1:3002 \
    ENABLE_MCP=true

EXPOSE 10000

# La imagen base trae su propio entrypoint de MySQL: se reemplaza.
ENTRYPOINT ["/app/deploy/render/entrypoint.sh"]
CMD []
