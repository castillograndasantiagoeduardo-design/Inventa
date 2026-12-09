import { DomainError, Result } from '@inventa/shared-kernel';
import type {
  EjecucionToolDirectaInput,
  EjecucionToolDirectaOutput,
  IMcpToolClient,
} from '../ports/IMcpToolClient.ts';
import {
  ToolNoEncontradaMcpError,
  ToolRequiereConfirmacionError,
} from '../../domain/errors/AsistenteErrors.ts';

/**
 * Ejecuta directamente una consulta rápida de un chip de la interfaz en el servidor MCP
 * sin pasar por el modelo LLM, rechazando cualquier herramienta que requiera confirmación de escritura.
 */
export class EjecutarConsultaRapidaMcpUseCase {
  constructor(private readonly mcpToolClient: IMcpToolClient) {}

  public async execute(
    input: EjecucionToolDirectaInput,
  ): Promise<Result<EjecucionToolDirectaOutput, DomainError>> {
    const toolLimpia = input.tool?.trim();
    if (!toolLimpia) {
      return Result.fail(new ToolNoEncontradaMcpError(''));
    }

    const toolsResult = await this.mcpToolClient.listarTools(input.tokenJwt);
    if (toolsResult.isFailure) {
      return Result.fail(toolsResult.error);
    }

    const toolAutorizada = toolsResult.value.find((t) => t.name === toolLimpia);
    if (!toolAutorizada) {
      return Result.fail(new ToolNoEncontradaMcpError(toolLimpia));
    }

    if (toolAutorizada.requiereConfirmacion) {
      return Result.fail(new ToolRequiereConfirmacionError(toolLimpia));
    }

    const ejecucionResult = await this.mcpToolClient.ejecutarTool(
      toolLimpia,
      input.argumentos ?? {},
      input.tokenJwt,
    );
    if (ejecucionResult.isFailure) {
      return Result.fail(ejecucionResult.error);
    }

    const { texto, data, isError } = ejecucionResult.value;
    return Result.ok({
      tool: toolLimpia,
      respuesta: texto,
      isError,
      ...(data ? { data } : {}),
    });
  }
}
