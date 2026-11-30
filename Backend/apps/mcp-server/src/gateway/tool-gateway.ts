import { z } from 'zod';
import { DomainError, Result } from '@inventa/shared-kernel';
import { SucursalFueraDeAlcanceError } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { McpSessionContext } from '../session/index.ts';
import {
  McpPresenterResponse,
  type McpStructuredData,
  presentMcpResult,
} from '../presenters/index.ts';
import { resolverSucursal } from '../resolvers/index.ts';

export interface ParametrosEjecucionGateway<TArgs, TResult> {
  toolName: string;
  permisoRequerido: string;
  schema?: z.ZodType<TArgs>;
  args: unknown;
  sessionContext: McpSessionContext;
  container: AppContainer;
  handler: (
    argsValidados: TArgs,
    sessionContext: McpSessionContext,
  ) => Promise<Result<TResult, DomainError>>;
  formateador?: (valor: TResult) => string;
  estructurador?: (valor: TResult, args: TArgs, sessionContext: McpSessionContext) => McpStructuredData | undefined;
}

/**
 * McpAuthorizationGateway — Componente central de autorización y gobernanza (Regla 6 ADR 0001).
 *
 * Responsabilidades:
 *  1. Fail-Fast Authorization (RF-SA-I6): Verifica permisos antes de invocar la lógica del Core.
 *  2. Forzado de Alcance de Sede (RF-SA-I4): Asegura que usuarios de sucursal no consulten datos de otras sedes,
 *     incluyendo la resolución del parámetro `sucursal` (nombre o ID) y el soporte para múltiples sedes permitidas.
 *  3. Validación de Parámetros con Zod (RF-SA-I10): Evita entradas corruptas o inyecciones de datos.
 *  4. Telemetría Forense (RF-SA-I9): Registra toda llamada en la tabla logs_mcp_tools.
 *  5. Serialización Segura y Estructurada (RF-SA-I8 / RF-SA-I12): Genera texto, textoParaModelo compacto y data estructurada.
 */
export class McpAuthorizationGateway {
  public static async procesarTool<TArgs, TResult>(
    params: ParametrosEjecucionGateway<TArgs, TResult>,
  ): Promise<McpPresenterResponse> {
    const inicio = performance.now();
    const {
      toolName,
      permisoRequerido,
      schema,
      args,
      sessionContext,
      container,
      handler,
      formateador,
      estructurador,
    } = params;

    // ─── 1. Verificación de Permisos (Fail-Fast: RF-SA-I6) ───────────────────
    const tienePermiso = sessionContext.permisos.includes(permisoRequerido);

    if (!tienePermiso) {
      const duracionMs = Math.round(performance.now() - inicio);

      // Auditoría de acceso denegado
      await container.mcp.registrarLog.execute({
        toolName,
        usuarioId: sessionContext.usuarioId,
        sucursalId: sessionContext.sucursalId,
        parametros: typeof args === 'object' && args !== null ? (args as Record<string, unknown>) : null,
        exitoso: false,
        duracionMs,
        error: 'PERMISO_DENEGADO',
      });

      // Mensaje neutro sin revelar la matriz de permisos de la plataforma (RF-SA-I12)
      const msgDenegado = 'No tienes los permisos necesarios para realizar esta consulta u operación en el sistema.';
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: msgDenegado,
          },
        ],
        textoParaModelo: msgDenegado,
      };
    }

    // ─── 2. Normalización previa de `sucursal` si el schema solo espera `sucursalId` ─
    let argsEntrada: unknown = args;
    if (typeof args === 'object' && args !== null) {
      argsEntrada = { ...(args as Record<string, unknown>) };
    }

    // ─── 3. Validación de Parámetros con Zod (RF-SA-I10) ─────────────────────
    let argsValidados: TArgs;

    if (schema) {
      const parseResult = schema.safeParse(argsEntrada);

      if (!parseResult.success) {
        const duracionMs = Math.round(performance.now() - inicio);
        const detalleErrores = parseResult.error.errors.map((e) => e.message).join('. ');

        // Auditoría de parámetros corruptos o inválidos
        await container.mcp.registrarLog.execute({
          toolName,
          usuarioId: sessionContext.usuarioId,
          sucursalId: sessionContext.sucursalId,
          parametros: typeof args === 'object' && args !== null ? (args as Record<string, unknown>) : null,
          exitoso: false,
          duracionMs,
          error: 'PARAMETROS_INVALIDOS',
        });

        const msgInvalido = `Los parámetros enviados para '${toolName}' son inválidos: ${detalleErrores}`;
        return {
          isError: true,
          content: [
            {
              type: 'text',
              text: msgInvalido,
            },
          ],
          textoParaModelo: msgInvalido,
        };
      }

      argsValidados = parseResult.data;
    } else {
      argsValidados = argsEntrada as TArgs;
    }

    // Preservar parámetro `sucursal` en caso de que el schema Zod haya hecho strip de claves adicionales
    if (
      typeof argsEntrada === 'object' &&
      argsEntrada !== null &&
      'sucursal' in argsEntrada &&
      typeof argsValidados === 'object' &&
      argsValidados !== null &&
      !('sucursal' in argsValidados)
    ) {
      (argsValidados as Record<string, unknown>)['sucursal'] = (argsEntrada as Record<string, unknown>)['sucursal'];
    }

    // ─── 4. Forzado de Alcance de Sucursal y Resolución de `sucursal` (RF-SA-I4) ─
    if (typeof argsValidados === 'object' && argsValidados !== null) {
      const argsObj = argsValidados as Record<string, unknown>;
      const rawSucursal = argsObj['sucursal'];
      const rawSucursalId = argsObj['sucursalId'];

      if (!sessionContext.esGlobal) {
        const permitidas =
          sessionContext.sucursalesPermitidas ??
          (sessionContext.sucursalId !== null ? [sessionContext.sucursalId] : []);

        if (permitidas.length === 0) {
          const duracionMs = Math.round(performance.now() - inicio);
          const errAlcance = new SucursalFueraDeAlcanceError();
          await container.mcp.registrarLog.execute({
            toolName,
            usuarioId: sessionContext.usuarioId,
            sucursalId: sessionContext.sucursalId,
            parametros: argsObj,
            exitoso: false,
            duracionMs,
            error: errAlcance.code,
          });
          return presentMcpResult(Result.fail(errAlcance));
        }

        if (permitidas.length === 1) {
          // Usuario de una sola sede: se sobrescribe o anula SIEMPRE con su única sucursal autorizada.
          // No puede consultar otra sede ni por ID ni por nombre.
          const unicaSede = permitidas[0];
          argsObj['sucursalId'] = unicaSede;
          delete argsObj['sucursal'];
        } else {
          // Usuario no global con varias sucursales asignadas
          const criterioMulti =
            rawSucursal !== undefined && rawSucursal !== null && String(rawSucursal).trim() !== ''
              ? (rawSucursal as string | number)
              : typeof rawSucursalId === 'number'
              ? rawSucursalId
              : undefined;

          if (criterioMulti !== undefined) {
            const resSucursal = await resolverSucursal(criterioMulti, container, sessionContext);
            if (resSucursal.isFailure) {
              const duracionMs = Math.round(performance.now() - inicio);
              await container.mcp.registrarLog.execute({
                toolName,
                usuarioId: sessionContext.usuarioId,
                sucursalId: sessionContext.sucursalId,
                parametros: argsObj,
                exitoso: false,
                duracionMs,
                error: resSucursal.error.code,
              });
              return presentMcpResult(Result.fail(resSucursal.error));
            }
            argsObj['sucursalId'] = resSucursal.value.id;
            argsObj['sucursalNombreResuelto'] = resSucursal.value.nombre;
            delete argsObj['sucursal'];
          }
        }
      } else {
        // SuperAdmin (esGlobal = true): si envió `sucursal` (por nombre o ID), la resolvemos a `sucursalId`
        if (rawSucursal !== undefined && rawSucursal !== null && String(rawSucursal).trim() !== '') {
          const resSucursal = await resolverSucursal(rawSucursal as string | number, container, sessionContext);
          if (resSucursal.isFailure) {
            const duracionMs = Math.round(performance.now() - inicio);
            await container.mcp.registrarLog.execute({
              toolName,
              usuarioId: sessionContext.usuarioId,
              sucursalId: sessionContext.sucursalId,
              parametros: argsObj,
              exitoso: false,
              duracionMs,
              error: resSucursal.error.code,
            });
            return presentMcpResult(Result.fail(resSucursal.error));
          }
          argsObj['sucursalId'] = resSucursal.value.id;
          argsObj['sucursalNombreResuelto'] = resSucursal.value.nombre;
        }
      }
    }

    // ─── 5. Ejecución del Caso de Uso del Core (Delegación: RF-SA-I2) ────────
    let result: Result<TResult, DomainError>;

    try {
      result = await handler(argsValidados, sessionContext);
    } catch (error) {
      const duracionMs = Math.round(performance.now() - inicio);
      console.error(`[MCP-GATEWAY-HANDLER-ERROR] Error catastrófico en Tool '${toolName}':`, error);

      await container.mcp.registrarLog.execute({
        toolName,
        usuarioId: sessionContext.usuarioId,
        sucursalId: sessionContext.sucursalId,
        parametros: typeof argsValidados === 'object' && argsValidados !== null
          ? (argsValidados as Record<string, unknown>)
          : null,
        exitoso: false,
        duracionMs,
        error: 'ERROR_INTERNO_HANDLER',
      });

      const msgErrorInterno = 'Ocurrió un error inesperado al procesar la herramienta en el servidor.';
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: msgErrorInterno,
          },
        ],
        textoParaModelo: msgErrorInterno,
      };
    }

    const duracionMs = Math.round(performance.now() - inicio);

    // ─── 6. Auditoría Forense de Ejecución (RF-SA-I9) ─────────────────────────
    await container.mcp.registrarLog.execute({
      toolName,
      usuarioId: sessionContext.usuarioId,
      sucursalId: sessionContext.sucursalId,
      parametros: typeof argsValidados === 'object' && argsValidados !== null
        ? (argsValidados as Record<string, unknown>)
        : null,
      exitoso: result.isSuccess,
      duracionMs,
      error: result.isFailure ? result.error.code : null,
    });

    // ─── 7. Presentación del Resultado (RF-SA-I8 / Presenter) ────────────────
    const dataEstructurada =
      result.isSuccess && estructurador
        ? estructurador(result.value, argsValidados, sessionContext)
        : undefined;

    return presentMcpResult(result, formateador, dataEstructurada);
  }
}
