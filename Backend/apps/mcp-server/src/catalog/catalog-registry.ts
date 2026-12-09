import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { AppContainer } from '@inventa/composition';
import type { McpSessionContext } from '../session/index.ts';
import { McpAuthorizationGateway } from '../gateway/index.ts';
import type { McpPresenterResponse } from '../presenters/index.ts';
import type { DefinicionToolMcp } from './tool-definition.ts';
import { derivarShapeDesdeSchema } from './zod-json-schema.ts';

/**
 * Registro en memoria de todas las herramientas definidas en la aplicación.
 */
const CATALOGO_GLOBAL_TOOLS: DefinicionToolMcp[] = [];

/**
 * Registra una nueva herramienta en el catálogo global del sistema.
 * Si la herramienta tiene `schema` y no define `shape`, lo deriva automáticamente.
 */
export function registrarToolEnCatalogo(definicion: DefinicionToolMcp): void {
  if (definicion.schema && !definicion.shape) {
    definicion.shape = derivarShapeDesdeSchema(definicion.schema);
  }
  const idx = CATALOGO_GLOBAL_TOOLS.findIndex((t) => t.name === definicion.name);
  if (idx === -1) {
    CATALOGO_GLOBAL_TOOLS.push(definicion);
  } else {
    CATALOGO_GLOBAL_TOOLS[idx] = definicion;
  }
}

/**
 * Filtra el catálogo de Tools exponiendo ÚNICAMENTE el subconjunto de herramientas
 * autorizadas para los permisos activos del usuario (RF-SA-I1 / RF-SA-I5).
 */
export function obtenerToolsAutorizadasParaUsuario(
  sessionContext: McpSessionContext,
): DefinicionToolMcp[] {
  return CATALOGO_GLOBAL_TOOLS.filter((tool) =>
    sessionContext.permisos.includes(tool.permisoRequerido),
  );
}

/**
 * Punto único de ejecución de una Tool del catálogo a través de `McpAuthorizationGateway`.
 * Reutilizado tanto por el transporte SSE (`registrarCatalogoEnMcpServer`) como por `POST /execute`.
 */
export async function ejecutarToolDesdeCatalogo(
  tool: DefinicionToolMcp,
  args: Record<string, unknown>,
  container: AppContainer,
  sessionContext: McpSessionContext,
): Promise<McpPresenterResponse> {
  return await McpAuthorizationGateway.procesarTool({
    toolName: tool.name,
    permisoRequerido: tool.permisoRequerido,
    schema: tool.schema,
    args,
    sessionContext,
    container,
    handler: (argsValidados, ctx) => tool.handler(argsValidados, container, ctx),
    formateador: tool.formateador,
    estructurador: tool.estructurador,
  });
}

/**
 * Registra en una instancia de McpServer únicamente las herramientas a las que
 * el usuario tiene acceso, vinculándolas al McpAuthorizationGateway.
 */
export function registrarCatalogoEnMcpServer(
  server: McpServer,
  container: AppContainer,
  sessionContext: McpSessionContext,
): void {
  const toolsAutorizadas = obtenerToolsAutorizadasParaUsuario(sessionContext);

  for (const tool of toolsAutorizadas) {
    const shape = derivarShapeDesdeSchema(tool.schema, tool.shape);
    server.tool(
      tool.name,
      tool.description,
      shape,
      async (args: Record<string, unknown>) => {
        return await ejecutarToolDesdeCatalogo(tool, args ?? {}, container, sessionContext);
      },
    );
  }
}

/**
 * Retorna la lista completa de tools registradas (útil para auditoría y testing).
 */
export function obtenerCatalogoCompleto(): readonly DefinicionToolMcp[] {
  return CATALOGO_GLOBAL_TOOLS;
}
