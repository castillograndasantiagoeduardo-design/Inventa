# Servidor MCP y Asistente IA — Inventa

> **Estado:** **IMPLEMENTADO EN PRODUCCIÓN** (Backend MCP + Orquestador Gemini + API REST + Frontend SuperAdmin)  
> **Stack:** Deno · Model Context Protocol SDK (`@modelcontextprotocol/sdk`) · Hono · Google Gemini · Next.js 16 · Zod  
> **Arquitectura:** Clean Architecture + Gateway de Autorización + ADR 0001 (Regla 6)

---

## 1. Propósito y Arquitectura

El módulo del **Asistente IA y Servidor MCP** conecta consultas en lenguaje natural y acciones rápidas de la interfaz con los casos de uso reales de `@inventa/core`.

Siguiendo estrictamente la **Regla 6 del ADR 0001**:
- `Backend/apps/mcp-server` **no contiene lógica de negocio ni acceso directo a base de datos**.
- Cada Tool valida su esquema Zod, pasa por `McpAuthorizationGateway`, resuelve el alcance de sucursal con `ResolverAlcanceSucursalUseCase` y delega al caso de uso correspondiente en `container` (`@inventa/composition`).
- La ejecución HTTP (`/execute`) y el transporte SSE (`registrarCatalogoEnMcpServer`) comparten un punto único (`ejecutarToolDesdeCatalogo`).

```mermaid
flowchart LR
    UI["Frontend (/dashboard/asistente)"] -->|Cookies HttpOnly| API["apps/api (/asistente/*)"]
    API -->|Conversar| ORQ["GeminiAsistenteService (@inventa/platform)"]
    API -->|Consulta rápida / Confirmar| CORE_UC["Casos de uso (@inventa/core)"]
    ORQ -->|GET /tools y POST /execute| CLI["McpHttpClient"]
    CORE_UC --> CLI
    CLI -->|JWT usuario| MCP["apps/mcp-server"]
    MCP --> GTW["McpAuthorizationGateway + Resolvers"]
    GTW --> UC["Casos de uso de negocio (@inventa/core)"]
    GTW --> AUDIT["logs_mcp_tools"]
```

---

## 2. Componentes del Módulo

### 2.1 Servidor MCP (`Backend/apps/mcp-server/src/`)

| Carpeta / Archivo | Responsabilidad |
|---|---|
| `server.ts` | Servidor HTTP con CORS explícito por lista de orígenes, `/health`, `/sse`, `/message` y delegación de rutas REST. |
| `routes/rest-tools.routes.ts` | Endpoints `GET /tools` (JSON Schema compatible con Gemini y flag `requiereConfirmacion`) y `POST /execute` con límite de body (`MAX_BODY_BYTES = 256 KB`). |
| `session/jwt-session.ts` | Extracción de JWT (`Authorization`, `?token=`, cookie) y validación en tiempo real + resolución de alcance de sucursal. |
| `session/session-manager.ts` | Gestión de sesiones SSE activas con TTL configurable (`30 min` por defecto) y purga de sesiones expiradas. |
| `catalog/catalog-registry.ts` | Registro dinámico filtrado por permisos del usuario y `ejecutarToolDesdeCatalogo` compartido entre SSE y REST. |
| `catalog/zod-json-schema.ts` | Conversión de esquemas Zod a JSON Schema compatible con Gemini y derivación automática de `shape`. |
| `gateway/tool-gateway.ts` | Control RBAC, validación Zod, anulación/sobrescritura estricta de `sucursal` para usuarios no globales, soporte multisede y registro forense en `logs_mcp_tools`. |
| `resolvers/` | `resolverSucursal` y `resolverProducto` (por ID, SKU o nombre parcial sin distinguir mayúsculas ni tildes, con detección de ambigüedad). |
| `presenters/mcp-result.presenter.ts` | Retorna `content`, `data` estructurado (`@inventa/contracts`) y `textoParaModelo` compacto (tope de filas) para ahorrar tokens en Gemini. |

### 2.2 Catálogo de Tools Oficiales (14 Tools)

| Categoría | Tool | Permiso | Escritura (`requiereConfirmacion`) |
|---|---|---|---|
| **Administración** | `sucursales-activas` | `mcp:consultar` | No |
| **Administración** | `ranking-sucursales` | `mcp:consultar` *(finanzas con `mcp:herramientas-financieras`)* | No |
| **Administración** | `personal-sucursal` | `mcp:consultar` | No |
| **Administración** | `ranking-vendedores` | `mcp:consultar` | No |
| **Administración** | `comparar-sucursales` | `mcp:consultar` *(finanzas con `mcp:herramientas-financieras`)* | No |
| **Administración** | `metricas-globales` | `mcp:herramientas-financieras` | No |
| **Inventario** | `consulta-stock` | `mcp:consultar` | No |
| **Inventario** | `stock-bajo` | `mcp:consultar` | No |
| **Inventario** | `productos-ranking` | `mcp:consultar` *(finanzas con `mcp:herramientas-financieras`)* | No |
| **Inventario** | `crear-producto` | `inventario:escribir` | **Sí** |
| **Inventario** | `ajustar-stock` | `inventario:ajustar-stock` | **Sí** |
| **Facturación** | `ventas-periodo` | `mcp:consultar` *(finanzas con `mcp:herramientas-financieras`)* | No |
| **Facturación** | `devoluciones-anulaciones` | `mcp:consultar` | No |
| **Facturación** | `turnos` | `mcp:consultar` | No |
| **Facturación** | `estado-factura` | `facturacion:consultar` | No |
| **Logística** | `activos` | `mcp:consultar` | No |

*(Nota: las 15 definiciones registradas corresponden a las tools anteriores agrupadas por dominio en `src/tools/`).*

### 2.3 Orquestador y API (`@inventa/core`, `@inventa/platform`, `apps/api`)

- **Core:** Puerto `IMcpToolClient`, `ConversarConAsistenteUseCase`, `EjecutarConsultaRapidaMcpUseCase` y `ConfirmarOperacionMcpUseCase`.
- **Platform:**
  - `McpHttpClient`: cliente HTTP único hacia `/tools` y `/execute` (sin `[]` silenciosos ante caídas).
  - `construirSystemPromptAsistente`: directrices con fecha actual en `America/Bogota`, uso de nombres naturales y fidelidad estricta.
  - `GeminiAsistenteService`: envía solo `textoParaModelo` a Gemini, acumula `resultados: [{ tool, data }]` y detiene tools con `requiereConfirmacion` devolviendo `confirmacionPendiente`.
- **API (`apps/api/src/routes/asistente.routes.ts`):**
  - `POST /api/v1/asistente/chat` (`mcp:consultar`)
  - `POST /api/v1/asistente/consulta-rapida` (`mcp:consultar`, rechaza tools de escritura con `422`)
  - `POST /api/v1/asistente/confirmar` (`mcp:ejecutar-herramientas`)

### 2.4 Datos Estructurados y Frontend (`Shared/contracts`, `Frontend/src/features/asistente`)

- **Contratos (`@inventa/contracts`):** `McpStructuredData` (`tabla | metricas | lista | ranking | comparacion`), `ChatRespuestaDTO`, `confirmarToolMcpSchema` y `consultaRapidaMcpSchema`.
- **Frontend (`/dashboard/asistente` y `/admin-sucursal/asistente`):**
  - **Layout en dos columnas (`AsistenteView`):** chat principal a la izquierda con altura acotada al viewport (scroll interno en `role="log"`) y panel lateral derecho **"Consultas rápidas"** sticky en `lg+` (reutilizado en un drawer `.vidrio-popover` en `< lg`), ambos con `<Tarjeta estatico>` (`.vidrio-estatico`).
  - **Panel lateral y filtros (`useAsistenteFiltros` + `chips.config.ts`):** selector global de sucursal (`sucursalesService`) y rango (`Hoy | 7D | 15D | 30D` + `Personalizado`, por defecto `Todas las sedes` y `7D`), con grupos en acordeón (`Ventas`, `Inventario`, `Personal`, `Activos`, `Turnos`, `Comparativos`) y popovers mínimos para parámetros extra (`producto`, `dias_sin_movimiento`, `sucursal_comparar`).
  - **Chat y etiquetas (`AsistenteChatPanel`, `AsistenteMessageBubble`, `tools.labels.ts`):** estado vacío con 6 chips destacados, Markdown mínimo (`font-semibold` y listas), etiquetas legibles de herramientas en lugar de nombres técnicos, insignia `"Consulta directa"` en chips e historial en memoria.
  - **Renderizadores (`renderers/`):** `ranking` con barras proporcionales (máx. 8 filas), `metricas` con `TarjetaKpi compacta`, `tabla` con `DataTable compacta` (máx. 5 columnas, máx. 10 filas, `Copiar CSV` UTF-8 con BOM y `;`), `lista`, `comparacion` a 3 columnas, desambiguación (`candidatosAmbiguedad`), ocultamiento de `esFinanciero: true` sin `mcp:herramientas-financieras` y modales (`AsistenteResultadosModal` paginado a 15/pág y `AsistenteConfirmModal`).

---

## 3. Pruebas Automatizadas

```powershell
# Backend completo del módulo (core, platform, apps/api y mcp-server)
cd Backend
deno test --allow-all packages/core/tests/asistente/ packages/platform/tests/asistente/ apps/api/tests/asistente.routes.test.ts apps/mcp-server/tests/

# Verificación de tipos y pruebas Frontend del asistente
cd ..\Frontend
npx tsc --noEmit
node -e "const { createJiti } = require('jiti'); const path = require('node:path'); const jiti = createJiti(path.resolve('package.json'), { jsx: true, alias: { '@': path.resolve('src') } }); Promise.all([jiti.import('./src/features/asistente/tests/formatters-csv.test.ts'), jiti.import('./src/features/asistente/tests/renderers.test.tsx')]);"
```
