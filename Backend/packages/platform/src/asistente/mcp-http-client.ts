import { DomainError, Result } from '@inventa/shared-kernel';
import type { McpStructuredData } from '@inventa/contracts';
import {
  ErrorComunicacionAsistenteError,
  type IMcpToolClient,
  type McpToolInfo,
  type ResultadoEjecucionToolMcp,
  ToolNoEncontradaMcpError,
} from '@inventa/core';

interface McpToolsHttpPayload {
  tools?: McpToolInfo[];
  error?: string;
  message?: string;
}

interface McpExecuteHttpPayload {
  content?: Array<{ type?: string; text?: string }>;
  textoParaModelo?: string;
  data?: McpStructuredData;
  isError?: boolean;
  error?: string;
  message?: string;
}

/**
 * Cliente HTTP compartido de infraestructura para consumir el servidor MCP (/tools y /execute).
 * Centraliza todas las peticiones HTTP hacia `apps/mcp-server` evitando duplicar `fetch`.
 */
export class McpHttpClient implements IMcpToolClient {
  private readonly mcpServerUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(mcpServerUrl?: string, fetchImpl: typeof fetch = fetch) {
    const rawUrl = mcpServerUrl ?? Deno.env.get('MCP_SERVER_URL') ?? 'http://localhost:3002';
    this.mcpServerUrl = rawUrl.replace(/\/+$/, '');
    this.fetchImpl = fetchImpl;
  }

  public async listarTools(tokenJwt: string): Promise<Result<McpToolInfo[], DomainError>> {
    try {
      const response = await this.fetchImpl(`${this.mcpServerUrl}/tools`, {
        method: 'GET',
        headers: {
          authorization: `Bearer ${tokenJwt}`,
        },
      });

      if (!response.ok) {
        const detalle = await this.extraerMensajeErrorHttp(response);
        return Result.fail(
          new ErrorComunicacionAsistenteError(
            `No se pudo obtener el catálogo de herramientas MCP (HTTP ${response.status}): ${detalle}`,
          ),
        );
      }

      const payload = (await response.json()) as McpToolsHttpPayload;
      if (!payload || !Array.isArray(payload.tools)) {
        return Result.fail(
          new ErrorComunicacionAsistenteError(
            'El servidor MCP devolvió un formato inválido al consultar las herramientas disponibles.',
          ),
        );
      }

      return Result.ok(payload.tools);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      return Result.fail(
        new ErrorComunicacionAsistenteError(
          `No se pudo establecer comunicación con el servidor MCP (${this.mcpServerUrl}): ${msg}`,
        ),
      );
    }
  }

  public async ejecutarTool(
    toolName: string,
    args: Record<string, unknown>,
    tokenJwt: string,
  ): Promise<Result<ResultadoEjecucionToolMcp, DomainError>> {
    try {
      const response = await this.fetchImpl(`${this.mcpServerUrl}/execute`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          authorization: `Bearer ${tokenJwt}`,
        },
        body: JSON.stringify({
          tool: toolName,
          arguments: args ?? {},
        }),
      });

      if (!response.ok) {
        if (response.status === 404) {
          return Result.fail(new ToolNoEncontradaMcpError(toolName));
        }

        const detalle = await this.extraerMensajeErrorHttp(response);
        return Result.fail(
          new ErrorComunicacionAsistenteError(
            `Error del servidor MCP al ejecutar '${toolName}' (HTTP ${response.status}): ${detalle}`,
          ),
        );
      }

      const payload = (await response.json()) as McpExecuteHttpPayload;
      const texto = (payload.content ?? [])
        .map((bloque) => bloque.text ?? '')
        .filter((linea) => linea.length > 0)
        .join('\n');
      const textoParaModelo =
        typeof payload.textoParaModelo === 'string' && payload.textoParaModelo.length > 0
          ? payload.textoParaModelo
          : texto;

      return Result.ok({
        texto,
        textoParaModelo,
        ...(payload.data ? { data: payload.data } : {}),
        isError: Boolean(payload.isError),
      });
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : String(error);
      return Result.fail(
        new ErrorComunicacionAsistenteError(
          `Fallo de comunicación con el servidor MCP al invocar '${toolName}': ${msg}`,
        ),
      );
    }
  }

  private async extraerMensajeErrorHttp(response: Response): Promise<string> {
    try {
      const texto = await response.text();
      if (!texto) {
        return response.statusText || 'Respuesta vacía';
      }
      try {
        const parsed = JSON.parse(texto) as { message?: string; error?: string };
        return parsed.message || parsed.error || texto;
      } catch {
        return texto;
      }
    } catch {
      return response.statusText || 'Error desconocido';
    }
  }
}
