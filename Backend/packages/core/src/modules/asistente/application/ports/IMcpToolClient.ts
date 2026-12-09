import { DomainError, Result } from '@inventa/shared-kernel';
import type { McpStructuredData } from '@inventa/contracts';

export interface McpToolInfo {
  name: string;
  description: string;
  requiereConfirmacion?: boolean;
  inputSchema?: Record<string, unknown>;
}

export interface ResultadoEjecucionToolMcp {
  texto: string;
  textoParaModelo: string;
  data?: McpStructuredData;
  isError: boolean;
}

export interface EjecucionToolDirectaInput {
  tool: string;
  argumentos?: Record<string, unknown>;
  tokenJwt: string;
  usuarioId: string;
}

export interface EjecucionToolDirectaOutput {
  tool: string;
  respuesta: string;
  isError: boolean;
  data?: McpStructuredData;
}

/**
 * Puerto de infraestructura para consultar el catálogo autorizado (/tools)
 * y ejecutar herramientas (/execute) en el servidor MCP de Inventa.
 */
export interface IMcpToolClient {
  listarTools(tokenJwt: string): Promise<Result<McpToolInfo[], DomainError>>;
  ejecutarTool(
    toolName: string,
    args: Record<string, unknown>,
    tokenJwt: string,
  ): Promise<Result<ResultadoEjecucionToolMcp, DomainError>>;
}
