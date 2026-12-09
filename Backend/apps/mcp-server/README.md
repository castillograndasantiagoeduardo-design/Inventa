# apps/mcp-server/ — Servidor MCP de Inventa

Servidor Model Context Protocol (MCP) de Inventa. Expone herramientas operativas y analíticas sobre **SSE (`/sse`, `/message`)** y **HTTP REST (`GET /tools`, `POST /execute`)** reutilizando exclusivamente los casos de uso de `@inventa/core` expuestos por `@inventa/composition`.

## Estructura

- `src/server.ts` — Servidor HTTP, CORS por lista explícita de orígenes y endpoints SSE/Health.
- `src/routes/rest-tools.routes.ts` — Rutas `GET /tools` y `POST /execute` con límite de tamaño de body (`256 KB`).
- `src/gateway/tool-gateway.ts` — Autorización RBAC, validación Zod, aislamiento estricto por sucursal y auditoría forense (`logs_mcp_tools`).
- `src/session/` — Validación JWT (`jwt-session.ts`) y gestión de sesiones SSE con TTL (`session-manager.ts`).
- `src/catalog/` — Registro dinámico por permisos, conversión Zod → JSON Schema compatible con Gemini y ejecución unificada (`ejecutarToolDesdeCatalogo`).
- `src/resolvers/` — Resolución por nombre/ID/SKU de sucursales y productos con manejo de ambigüedad.
- `src/presenters/` — Generación de texto completo, `textoParaModelo` compacto y `data` estructurado (`@inventa/contracts`).
- `src/tools/` — Tools organizadas por módulo (`administracion/`, `inventario/`, `facturacion/`, `logistica/`).

## Reglas de arquitectura

- **Prohibido:** lógica de negocio, validaciones ad-hoc de permisos dentro de las tools o consultas directas a Drizzle/SQL.
- **Documentación completa:** [`Docs/modulos/mcp.md`](../../../Docs/modulos/mcp.md).

## Pruebas

```powershell
cd Backend
deno test --allow-all apps/mcp-server/tests/
```
