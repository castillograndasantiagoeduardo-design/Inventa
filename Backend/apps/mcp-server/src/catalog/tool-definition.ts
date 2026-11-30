import { z } from 'zod';
import { DomainError, Result } from '@inventa/shared-kernel';
import type { AppContainer } from '@inventa/composition';
import type { McpSessionContext } from '../session/index.ts';
import type { McpStructuredData } from '../presenters/index.ts';

/**
 * Definición abstracta de una Tool del servidor MCP en Inventa.
 */
export interface DefinicionToolMcp<TArgs = any, TResult = any> {
  /** Nombre oficial en kebab-case de la Tool (ej. 'consulta-stock') */
  name: string;

  /** Descripción semántica para que el modelo de IA comprenda cuándo utilizarla */
  description: string;

  /** Código del permiso RBAC requerido para poder ver y ejecutar la Tool */
  permisoRequerido: string;

  /** Esquema Zod de validación de los argumentos de entrada */
  schema?: z.ZodType<TArgs, any, any>;

  /**
   * Forma desglosada del esquema Zod para registrar en el McpServer del SDK.
   * Si no se provee, se deriva automáticamente desde `schema`.
   */
  shape?: Record<string, z.ZodTypeAny>;

  /**
   * Indica si la Tool realiza mutaciones/escrituras y requiere confirmación explícita
   * del usuario antes de ser ejecutada por el orquestador conversacional.
   */
  requiereConfirmacion?: boolean;

  /** Función que delega la ejecución al caso de uso correspondiente del Core */
  handler: (
    args: TArgs,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ) => Promise<Result<TResult, DomainError>>;

  /** Formateador opcional para estructurar la respuesta en Markdown o texto */
  formateador?: (resultado: TResult) => string;

  /** Constructor opcional del payload `data` estructurado para la UI del asistente */
  estructurador?: (
    resultado: TResult,
    args: TArgs,
    sessionContext: McpSessionContext,
  ) => McpStructuredData | undefined;
}
