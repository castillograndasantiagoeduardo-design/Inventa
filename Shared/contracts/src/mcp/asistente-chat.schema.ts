import { z } from 'zod';

/**
 * Tipos compartidos de datos estructurados retornados por las Tools del servidor MCP
 * para renderizado rico en el frontend del Asistente IA (tablas, métricas, rankings, listas y comparaciones).
 */
export type McpStructuredDataType =
  | 'tabla'
  | 'metricas'
  | 'lista'
  | 'ranking'
  | 'comparacion';

export interface McpStructuredColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
  format?: 'texto' | 'numero' | 'moneda' | 'porcentaje' | 'codigo' | 'fecha' | 'estado';
  esFinanciero?: boolean;
}

export interface McpStructuredMetricItem {
  key: string;
  label: string;
  valor: string | number;
  format?: 'numero' | 'moneda' | 'porcentaje' | 'texto';
  esFinanciero?: boolean;
  detalle?: string;
}

export interface McpStructuredMetadata {
  sucursalResuelta?: {
    id: number | 'todas';
    nombre: string;
  };
  rango?: {
    desde?: string;
    hasta?: string;
    etiqueta?: string;
  };
  orden?: string;
  totalRegistros?: number;
  filtrosAplicados?: Record<string, unknown>;
  candidatosAmbiguedad?: Array<{
    id: string | number;
    nombre: string;
    codigo?: string;
  }>;
}

export interface McpStructuredData {
  tipo: McpStructuredDataType;
  titulo?: string;
  resumen?: string;
  columnas?: McpStructuredColumn[];
  filas?: Array<Record<string, unknown>>;
  metricas?: McpStructuredMetricItem[];
  comparacion?: {
    izquierda: { titulo: string; metricas: McpStructuredMetricItem[] };
    derecha: { titulo: string; metricas: McpStructuredMetricItem[] };
  };
  metadatos?: McpStructuredMetadata;
}

/**
 * Esquema Zod para la petición de conversación con el Asistente IA (RF-SA-i1).
 */
export const chatMensajeSchema = z.object({
  mensaje: z
    .string({ required_error: 'El mensaje es obligatorio.' })
    .trim()
    .min(1, 'El mensaje no puede estar vacío.')
    .max(2000, 'El mensaje no puede exceder 2000 caracteres.'),
  historial: z
    .array(
      z.object({
        rol: z.enum(['user', 'model', 'assistant'], {
          errorMap: () => ({ message: "El rol debe ser 'user', 'model' o 'assistant'." }),
        }),
        texto: z.string().trim().min(1, 'El texto del mensaje no puede estar vacío.'),
      }),
    )
    .optional()
    .default([]),
});

export type ChatMensajeDTO = z.infer<typeof chatMensajeSchema>;

export interface ResultadoToolChatDTO {
  tool: string;
  data: McpStructuredData;
}

export interface ConfirmacionPendienteToolDTO {
  tool: string;
  argumentos: Record<string, unknown>;
  resumen: string;
}

/**
 * Estructura de salida devuelta por el Asistente IA (compatible hacia atrás).
 */
export interface ChatRespuestaDTO {
  respuesta: string;
  toolsEjecutadas: string[];
  fecha: string;
  resultados?: ResultadoToolChatDTO[];
  confirmacionPendiente?: ConfirmacionPendienteToolDTO;
}

/**
 * Esquema Zod para confirmar y ejecutar una Tool MCP de escritura/mutación (POST /asistente/confirmar).
 */
export const confirmarToolMcpSchema = z.object({
  tool: z
    .string({ required_error: 'El nombre de la herramienta es obligatorio.' })
    .trim()
    .min(1, 'El nombre de la herramienta no puede estar vacío.')
    .max(100, 'El nombre de la herramienta no puede exceder 100 caracteres.'),
  argumentos: z.record(z.unknown()).optional().default({}),
});

export type ConfirmarToolMcpDTO = z.infer<typeof confirmarToolMcpSchema>;

/**
 * Esquema Zod para ejecutar directamente una consulta rápida de un chip (POST /asistente/consulta-rapida)
 * sin pasar por el modelo LLM.
 */
export const consultaRapidaMcpSchema = z.object({
  tool: z
    .string({ required_error: 'El nombre de la herramienta es obligatorio.' })
    .trim()
    .min(1, 'El nombre de la herramienta no puede estar vacío.')
    .max(100, 'El nombre de la herramienta no puede exceder 100 caracteres.'),
  argumentos: z.record(z.unknown()).optional().default({}),
});

export type ConsultaRapidaMcpDTO = z.infer<typeof consultaRapidaMcpSchema>;

export interface EjecucionDirectaToolRespuestaDTO {
  tool: string;
  respuesta: string;
  isError: boolean;
  data?: McpStructuredData;
  fecha: string;
}
