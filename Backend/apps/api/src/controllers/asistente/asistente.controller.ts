import type { ZodType } from 'zod';
import {
  chatMensajeSchema,
  confirmarToolMcpSchema,
  consultaRapidaMcpSchema,
  type ChatRespuestaDTO,
  type EjecucionDirectaToolRespuestaDTO,
} from '@inventa/contracts';
import type { AppContainer } from '@inventa/composition';
import type { DomainError, Result } from '@inventa/shared-kernel';
import type { EjecucionToolDirectaInput, EjecucionToolDirectaOutput } from '@inventa/core';
import { safeHandler, leerJson } from '../../utils/handler.ts';
import { obtenerIdentidad } from '../../utils/identidad.ts';
import { extraerAccessTokenDeContexto } from '../../utils/cookie.ts';
import { presentResult } from '../../presenters/result.presenter.ts';

/**
 * Controlador HTTP para conversación en lenguaje natural con el Asistente IA (POST /asistente/chat).
 */
export function conversarConAsistenteController(container: AppContainer) {
  return safeHandler(async (c) => {
    const body = await leerJson(c);
    const parsed = chatMensajeSchema.safeParse(body);

    if (!parsed.success) {
      return c.json(
        {
          error: 'VALIDATION_ERROR',
          message: 'Parámetros inválidos para la consulta al asistente.',
          issues: parsed.error.errors,
        },
        400,
      );
    }

    const token = extraerAccessTokenDeContexto(c);
    if (!token) {
      return c.json({ error: 'TOKEN_REQUERIDO', message: 'Token de autorización requerido.' }, 401);
    }

    const identidad = obtenerIdentidad(c);

    const resultado = await container.asistente.conversar.execute({
      mensaje: parsed.data.mensaje,
      tokenJwt: token,
      usuarioId: identidad.usuarioId,
      historial: parsed.data.historial,
    });

    if (resultado.isFailure) {
      return presentResult(c, resultado);
    }

    const data: ChatRespuestaDTO = {
      respuesta: resultado.value.respuesta,
      toolsEjecutadas: resultado.value.toolsEjecutadas,
      fecha: new Date().toISOString(),
      ...(resultado.value.resultados ? { resultados: resultado.value.resultados } : {}),
      ...(resultado.value.confirmacionPendiente
        ? { confirmacionPendiente: resultado.value.confirmacionPendiente }
        : {}),
    };

    return c.json(data, 200);
  });
}

function crearControladorEjecucionDirectaMcp(
  schema: ZodType<{ tool: string; argumentos?: Record<string, unknown> }>,
  mensajeValidacion: string,
  ejecutor: (input: EjecucionToolDirectaInput) => Promise<Result<EjecucionToolDirectaOutput, DomainError>>,
) {
  return safeHandler(async (c) => {
    const body = await leerJson(c);
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return c.json(
        {
          error: 'VALIDATION_ERROR',
          message: mensajeValidacion,
          issues: parsed.error.errors,
        },
        400,
      );
    }

    const token = extraerAccessTokenDeContexto(c);
    if (!token) {
      return c.json({ error: 'TOKEN_REQUERIDO', message: 'Token de autorización requerido.' }, 401);
    }

    const identidad = obtenerIdentidad(c);

    const resultado = await ejecutor({
      tool: parsed.data.tool,
      argumentos: parsed.data.argumentos ?? {},
      tokenJwt: token,
      usuarioId: identidad.usuarioId,
    });

    if (resultado.isFailure) {
      return presentResult(c, resultado);
    }

    const respuestaDto: EjecucionDirectaToolRespuestaDTO = {
      tool: resultado.value.tool,
      respuesta: resultado.value.respuesta,
      isError: resultado.value.isError,
      ...(resultado.value.data ? { data: resultado.value.data } : {}),
      fecha: new Date().toISOString(),
    };

    return c.json(respuestaDto, 200);
  });
}

/**
 * Controlador HTTP para confirmar y ejecutar una Tool MCP de escritura previamente aprobada (POST /asistente/confirmar).
 */
export function confirmarOperacionAsistenteController(container: AppContainer) {
  return crearControladorEjecucionDirectaMcp(
    confirmarToolMcpSchema,
    'Parámetros inválidos para confirmar la operación MCP.',
    (input) => container.asistente.confirmarOperacion.execute(input),
  );
}

/**
 * Controlador HTTP para ejecutar consultas rápidas desde los chips de la UI sin pasar por el LLM (POST /asistente/consulta-rapida).
 */
export function ejecutarConsultaRapidaAsistenteController(container: AppContainer) {
  return crearControladorEjecucionDirectaMcp(
    consultaRapidaMcpSchema,
    'Parámetros inválidos para la consulta rápida MCP.',
    (input) => container.asistente.ejecutarConsultaRapida.execute(input),
  );
}
