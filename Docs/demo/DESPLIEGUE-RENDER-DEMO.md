# Despliegue de la demo de Inventa en Render (plan Free)

Guía para publicar Inventa **solo para una presentación académica**. No es un despliegue de
producción: los datos se reinician solos y las contraseñas son públicas.

## 1. Arquitectura

| Servicio | Tipo en Render | Qué contiene |
|---|---|---|
| `inventa-api` | Web Service · **Docker** · Free | Un contenedor con **MySQL 8 + API (Deno) + servidor MCP**. La base viene **ya creada y sembrada dentro de la imagen**. |
| `inventa-web` | Web Service · **Node** · Free | Frontend Next.js. Reenvía `/backend/*` a la API desde su propio dominio. |

- **¿Por qué MySQL dentro del contenedor?** La base tiene 27+ triggers que son lógica de negocio
  (stock, anulaciones, crédito B2B, invalidación de tokens) y Render no ofrece MySQL administrado.
- **¿Por qué `/backend`?** `onrender.com` es un sufijo público: `inventa-api-f9q5.onrender.com` e
  `inventa-web-yaaw.onrender.com` son *sitios distintos* y no compartirían las cookies de sesión.
  Con el rewrite el navegador solo habla con la web y las cookies quedan en su dominio.
- **Datos efímeros:** el disco del plan Free no persiste. Cada arranque (deploy, reinicio o
  despertar tras la suspensión) vuelve al estado sembrado. Es intencional: la demo siempre
  empieza limpia.
- **Desarrollo local:** no cambia (`deno task dev-api`, `npm run dev` y tu MySQL local).

Archivos: `render.yaml`, `deploy/render/` (`Dockerfile`, `my.cnf`, `inicializar-bd.sh`,
`entrypoint.sh`) y `Frontend/next.config.ts` (rewrite).

## 2. Pasos en Render

1. Sube la rama: `git push -u origin deploy/render-demo` (nunca `--force`).
2. En Render: **New → Blueprint** → conecta el repositorio → rama **`deploy/render-demo`**.
   Render lee `render.yaml` y propone los dos servicios en la región **Virginia**.
3. Completa la variable que pide valor manual:
   - `GEMINI_API_KEY` (servicio `inventa-api`): tu clave de Google AI Studio para el Asistente IA.
     Si la dejas vacía la app funciona igual; el asistente mostrará que falta la clave.
   - `JWT_SECRET` y `RESET_HMAC_SECRET` se generan solos (`generateValue`).
4. **Apply**. Espera los dos builds:
   - `inventa-api`: ~8–15 min (descarga MySQL y Deno, instala dependencias y siembra la base).
   - `inventa-web`: ~4–6 min.
5. URLs asignadas por Render (ya configuradas en `render.yaml`):
   - API: **https://inventa-api-f9q5.onrender.com**
   - Web: **https://inventa-web-yaaw.onrender.com**
   - Si alguna cambiara (servicio recreado), edita:
     - `inventa-web` → `API_ORIGIN` = URL real de la API → **Manual Deploy** (se lee al compilar).
     - `inventa-api` → `CORS_ORIGENES` y `FRONTEND_URL` = URL real de la web → **Manual Deploy**.
6. Abre `https://inventa-api-f9q5.onrender.com/health` → debe responder `Inventa API - OK`.
   Luego abre `https://inventa-web-yaaw.onrender.com`.

### Variables

| Servicio | Variable | Valor | Notas |
|---|---|---|---|
| inventa-api | `JWT_SECRET` | generado | Secreto. No entra en la imagen. |
| inventa-api | `RESET_HMAC_SECRET` | generado | Secreto. |
| inventa-api | `GEMINI_API_KEY` | manual | Secreto, opcional. |
| inventa-api | `ENABLE_MCP` | `true` | `false` apaga el servidor MCP (ahorra ~130 MB; sin Asistente IA). |
| inventa-api | `CORS_ORIGENES`, `FRONTEND_URL` | `https://inventa-web-yaaw.onrender.com` | |
| inventa-api | `LOGIN_MAX_INTENTOS_IP` | `1000` | Detrás del proxy todos comparten IP; evita bloquear a todo el público. |
| inventa-api | `B2B_SANDBOX_SIMULADOR_ACTIVO` | `true` | Simulador de paso del tiempo (mora, RADIAN, Ley 2157). |
| inventa-web | `NEXT_PUBLIC_API_URL` | `/backend` | |
| inventa-web | `API_ORIGIN` | `https://inventa-api-f9q5.onrender.com` | Se lee en el build. |
| inventa-web | `NODE_VERSION` | `22` | |

Ya vienen en la imagen (no hace falta tocarlas): `PORT=10000`, `NODE_ENV=production`,
`DB_*` (MySQL interno en 127.0.0.1), `MCP_HOST=127.0.0.1`, `MCP_PORT=3002`, `MCP_SERVER_URL`.

## 3. Usuarios de prueba

Contraseña de **todos**: `Demo.Inventa.Expo26` (solo de demostración; se fija en el build con el
`ARG DEMO_PASSWORD` del Dockerfile).

| Correo | Rol | Sede | Para mostrar |
|---|---|---|---|
| `superadmin@inventa.local` | Super-admin | Todas | Dashboard global, usuarios, sucursales, auditoría, Asistente IA |
| `admin.norte@inventa.local` | Admin de sucursal | Sede Norte | Resumen de sede, inventario, facturación, POS de Cajero 1 |
| `cajero1@inventa.local` | Cajero | Sede Norte | POS: turno, venta, cobro y ticket |
| `cajero2@inventa.local` | Cajero | Sede Centro | POS en otra sede |
| `vendedor.b2b@inventa.local` | Vendedor B2B | Sede Centro | Terminal B2B, cotizaciones, empresas y cartera |

Datos sembrados: Sede Principal, Norte y Centro; 20 productos con stock; ~10 empleados;
clientes B2C y B2B (incluye los NIT de la Central de Riesgo simulada `900111111-0`,
`900222222-6` y `900333333-1`); turnos cerrados y 21 días de ventas; créditos B2B y alertas.

## 4. Limitaciones (plan Free)

- **Suspensión:** cada servicio se duerme tras 15 min sin tráfico. Al despertar, la API tarda
  ~1–2 min (Render + arranque de MySQL) y la web ~30–60 s. **Abre primero
  `https://inventa-api-f9q5.onrender.com/health`** y después la web, unos 5 minutos antes de presentar.
- **Datos que se reinician:** todo lo que hagas durante la demo se pierde al reiniciar o al
  dormirse el servicio. Las fechas de las ventas sembradas son las del día del build: haz un
  **Manual Deploy de `inventa-api` la víspera** para que el dashboard muestre datos recientes.
- **Correo:** Render Free bloquea SMTP. El código OTP de "Olvidé mi contraseña" no se envía:
  aparece en los **Logs** de `inventa-api` (`[GmailMailer] ... Código OTP generado ...`).
- **Memoria (512 MB):** ver §6. Si en los logs aparece un reinicio por memoria, pon
  `ENABLE_MCP=false`.
- **Registro de cuentas nuevas** (`/registro`): crea una base por empresa dentro del contenedor;
  funciona, pero también se pierde al reiniciar.

## 5. Guion corto de la demo (≈10 min)

1. **Landing** (móvil y escritorio): planes y módulos; menú móvil.
2. **Super-admin** → Dashboard global (KPIs, tendencias, ranking por sede) → Auditoría →
   Asistente IA: "¿Qué sucursal vendió más esta semana?" (requiere `GEMINI_API_KEY`).
3. **Cajero 1** → POS: abrir turno → buscar "Agua mineral" → cobrar en efectivo con
   denominaciones → ticket. Mostrar que el **stock bajó** (trigger de la BD).
4. **Vendedor B2B** → Terminal: elegir "Grupo Industrial Triple A" → agregar productos →
   desglose RUT (IVA, ReteFuente, ReteICA) → enviar a aval. Mis empresas → estudio de crédito
   (underwriting con Central de Riesgo simulada) → simulador de tiempo (+35 días → mora y Ley 2157).
5. **Aval y facturación DIAN.** El aval está limitado por sede y el vendedor B2B es de la
   **Sede Centro**, pero el único admin sembrado es de la Norte. Antes de la demo (o en vivo,
   para mostrar la gestión de usuarios): **Super-admin → Usuarios → Nuevo usuario** con rol
   *Admin de sucursal* en **Sede Centro** (ej. `admin.centro@inventa.local`, contraseña
   `Demo.Inventa.Expo26`). Con ese usuario → Facturación → Cotizaciones B2B → **avalar** →
   facturar y ver la representación gráfica DIAN (CUFE, QR, eventos RADIAN).
   Recuerda que este usuario se pierde si el servicio se reinicia.
6. Cierre: reinicio de datos y arquitectura (un contenedor con MySQL + API + MCP, web aparte).

## 6. Memoria y tiempos medidos

Medido en local (Windows, mismos flags de V8 que el contenedor) tras login y ~45 consultas:

| Proceso | Memoria |
|---|---|
| API (Deno) | 141 MB en uso · pico 184 MB (el login con Argon2 reserva 64 MB temporales) |
| MCP (Deno) | 129 MB en reposo (más durante una consulta al Asistente IA) |
| MySQL 8 con `my.cnf` de la demo | estimado 130–170 MB (buffer pool 48 MB, performance_schema OFF) — **no medido**: no había Docker disponible |
| **Total con MCP** | **≈ 400–440 MB estable, picos ≈ 460–490 MB** |
| **Total sin MCP** (`ENABLE_MCP=false`) | ≈ 270–310 MB estable, picos ≈ 330–360 MB |

Con MCP el contenedor queda cerca del límite de 512 MB en los picos (varios logins simultáneos
o una consulta pesada al asistente). Por eso `ENABLE_MCP` existe y vale `true` por defecto:
si Render reinicia el servicio por memoria, cámbialo a `false`.

## 7. Probar el contenedor en local (opcional, con Docker)

```bash
docker build -f deploy/render/Dockerfile -t inventa-demo .
docker run --rm -m 512m --memory-swap 512m -p 10000:10000 \
  -e JWT_SECRET=una-cadena-larga-de-al-menos-32-caracteres \
  -e RESET_HMAC_SECRET=otra-cadena-larga-de-al-menos-32-caracteres \
  inventa-demo
curl http://localhost:10000/health
docker stats   # memoria real del contenedor
```

Frontend contra ese contenedor: en `Frontend/`, `API_ORIGIN=http://localhost:10000
NEXT_PUBLIC_API_URL=/backend npm run build && npm start`.

## 8. Solución de problemas

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| Login responde pero vuelve a `/acceso` | `API_ORIGIN` no coincide con la URL real de la API | Corrige `API_ORIGIN` en `inventa-web` y haz Manual Deploy |
| Error 500/504 al primer clic | La API estaba dormida y el proxy de la web no esperó | Abre `https://inventa-api-f9q5.onrender.com/health`, espera el OK y recarga |
| Reinicios frecuentes de `inventa-api` | Memoria (OOM) | `ENABLE_MCP=false` |
| El asistente dice que falta la clave | `GEMINI_API_KEY` vacía | Configúrala en `inventa-api` |
| Build de la API falla en `inicializar-bd` | Error al aplicar un `.sql` o un seed | El log del build muestra el archivo/seed exacto |
