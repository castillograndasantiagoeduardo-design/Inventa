import http from 'node:http';
import type { AppContainer } from '@inventa/composition';
import { validarSesionJwtMcp } from '../session/index.ts';
import {
  ejecutarToolDesdeCatalogo,
  generarJsonSchemaDesdeZod,
  obtenerCatalogoCompleto,
  obtenerToolsAutorizadasParaUsuario,
} from '../catalog/index.ts';

export const MAX_BODY_BYTES_MCP_POR_DEFECTO = 256 * 1024; // 256 KB

class PayloadDemasiadoGrandeError extends Error {
  constructor(maxBytes: number) {
    super(`El cuerpo de la petición excede el límite permitido de ${maxBytes} bytes.`);
  }
}

class JsonInvalidoError extends Error {
  constructor() {
    super('El cuerpo de la petición no es un JSON válido.');
  }
}

function responderJson(
  res: http.ServerResponse,
  status: number,
  payload: unknown,
): void {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

async function leerJsonConLimite(
  req: http.IncomingMessage,
  maxBytes: number,
): Promise<Record<string, unknown>> {
  const contentLengthHeader = req.headers['content-length'];
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
      throw new PayloadDemasiadoGrandeError(maxBytes);
    }
  }

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const bytes = typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk;
    totalBytes += bytes.byteLength;
    if (totalBytes > maxBytes) {
      throw new PayloadDemasiadoGrandeError(maxBytes);
    }
    chunks.push(bytes);
  }

  const merged = new Uint8Array(totalBytes);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.byteLength;
  }

  const raw = new TextDecoder().decode(merged).trim();
  if (!raw) {
    return {};
  }

  try {
    const parsed = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new JsonInvalidoError();
    }
    return parsed as Record<string, unknown>;
  } catch (err) {
    if (err instanceof JsonInvalidoError) throw err;
    throw new JsonInvalidoError();
  }
}

/**
 * Ruta GET /tools — Retorna el catálogo autorizado de herramientas y su JSON Schema para Gemini.
 */
export async function manejarGetTools(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  container: AppContainer,
): Promise<void> {
  try {
    const sesionResult = await validarSesionJwtMcp(req, '', container);
    if (sesionResult.isFailure) {
      responderJson(res, 401, {
        error: sesionResult.error.code,
        message: sesionResult.error.message,
      });
      return;
    }

    const sessionContext = sesionResult.value;
    const toolsAutorizadas = obtenerToolsAutorizadasParaUsuario(sessionContext);

    const toolsResponse = toolsAutorizadas.map((t) => ({
      name: t.name,
      description: t.description,
      requiereConfirmacion: Boolean(t.requiereConfirmacion),
      inputSchema: generarJsonSchemaDesdeZod(t.schema, t.shape),
    }));

    responderJson(res, 200, { tools: toolsResponse });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    responderJson(res, 500, { error: 'ERROR_LISTAR_TOOLS', message: msg });
  }
}

/**
 * Ruta POST /execute — Ejecuta directamente una herramienta vía `ejecutarToolDesdeCatalogo`
 * aplicando límite de tamaño de body y validación de sesión/alcance.
 */
export async function manejarPostExecute(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  container: AppContainer,
  maxBodyBytes: number = MAX_BODY_BYTES_MCP_POR_DEFECTO,
): Promise<void> {
  try {
    const sesionResult = await validarSesionJwtMcp(req, '', container);
    if (sesionResult.isFailure) {
      responderJson(res, 401, {
        error: sesionResult.error.code,
        message: sesionResult.error.message,
      });
      return;
    }

    const sessionContext = sesionResult.value;
    const body = await leerJsonConLimite(req, maxBodyBytes);
    const toolName = typeof body['tool'] === 'string' ? body['tool'].trim() : '';
    const toolArgs =
      typeof body['arguments'] === 'object' && body['arguments'] !== null && !Array.isArray(body['arguments'])
        ? (body['arguments'] as Record<string, unknown>)
        : {};

    const catalogo = obtenerCatalogoCompleto();
    const toolDef = catalogo.find((t) => t.name === toolName);

    if (!toolDef) {
      responderJson(res, 404, {
        error: 'TOOL_NO_ENCONTRADA',
        message: `La herramienta '${toolName}' no está registrada.`,
      });
      return;
    }

    const resultado = await ejecutarToolDesdeCatalogo(
      toolDef,
      toolArgs,
      container,
      sessionContext,
    );

    responderJson(res, 200, resultado);
  } catch (error: unknown) {
    if (error instanceof PayloadDemasiadoGrandeError) {
      responderJson(res, 413, {
        error: 'PAYLOAD_DEMASIADO_GRANDE',
        message: error.message,
      });
      return;
    }
    if (error instanceof JsonInvalidoError) {
      responderJson(res, 400, {
        error: 'JSON_INVALIDO',
        message: error.message,
      });
      return;
    }
    const msg = error instanceof Error ? error.message : String(error);
    responderJson(res, 500, { error: 'ERROR_EJECUTAR_TOOL', message: msg });
  }
}
