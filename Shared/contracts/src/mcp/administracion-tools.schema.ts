import { z } from 'zod';

/**
 * Esquema Zod para la Tool MCP: 'metricas-globales' (RF-MCP-C1 / RF-SA-I3).
 * Restringido exclusivamente al rol SuperAdmin (permiso mcp:herramientas-financieras).
 * Consulta márgenes de ganancia, costos totales, ingresos brutos y balances consolidados de la empresa.
 */
export const metricasGlobalesMcpSchema = z.object({
  periodo: z
    .string()
    .trim()
    .default('mes')
    .describe("Período de análisis ('hoy', 'ayer', 'semana', 'mes', 'año', 'ultimos_15_dias' o 'personalizado')"),
  ultimosDias: z.coerce
    .number({ invalid_type_error: 'La cantidad de días debe ser numérica.' })
    .int('La cantidad de días debe ser un número entero.')
    .positive('La cantidad de días debe ser mayor a cero.')
    .max(366, 'El rango máximo es de 366 días.')
    .optional()
    .describe('Cantidad de días hacia atrás a analizar'),
  fechaInicio: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha de inicio debe tener formato YYYY-MM-DD.')
    .optional()
    .describe('Fecha inicio YYYY-MM-DD para período personalizado'),
  fechaFin: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha de fin debe tener formato YYYY-MM-DD.')
    .optional()
    .describe('Fecha fin YYYY-MM-DD para período personalizado'),
});

export type MetricasGlobalesMcpDTO = z.infer<typeof metricasGlobalesMcpSchema>;
