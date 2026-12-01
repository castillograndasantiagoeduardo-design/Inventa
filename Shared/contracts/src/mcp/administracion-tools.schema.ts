import { z } from 'zod';
import {
  rangoFechasMcpFields,
  sucursalIdParamSchema,
  sucursalParamSchema,
} from './common-tools.schema.ts';

/**
 * Esquema Zod para la Tool MCP: 'metricas-globales' (RF-MCP-C1 / RF-SA-I3).
 * Restringido exclusivamente al rol SuperAdmin (permiso mcp:herramientas-financieras).
 */
export const metricasGlobalesMcpSchema = z.object({
  ...rangoFechasMcpFields,
  periodo: z
    .string()
    .trim()
    .default('mes')
    .describe("Período de análisis ('hoy', 'ayer', 'semana', 'mes', 'año', 'últimos 15 días' o 'personalizado')"),
});

export type MetricasGlobalesMcpDTO = z.infer<typeof metricasGlobalesMcpSchema>;

/**
 * Esquema Zod para la Tool MCP: 'sucursales-activas' (B1).
 * Lista las sucursales activas (y opcionalmente inactivas o ficha de detalle de una sede).
 */
export const sucursalesActivasMcpSchema = z.object({
  incluirInactivas: z
    .boolean()
    .optional()
    .default(false)
    .describe('Si es true, incluye también sucursales inactivas en el listado'),
  incluirDetalle: z
    .boolean()
    .optional()
    .default(false)
    .describe('Si es true, incluye métricas de detalle (usuarios, stock y ventas recientes) por sucursal'),
  sucursal: sucursalParamSchema,
  sucursalId: sucursalIdParamSchema,
});

export type SucursalesActivasMcpDTO = z.infer<typeof sucursalesActivasMcpSchema>;

/**
 * Esquema Zod para la Tool MCP: 'ranking-sucursales' (B4, E1 parcial, E11).
 * Compara y ordena sucursales por ventas y ticket promedio en un rango flexible.
 */
export const rankingSucursalesMcpSchema = z.object({
  orden: z
    .enum(['mejor', 'peor'], {
      errorMap: () => ({ message: "El orden debe ser 'mejor' o 'peor'." }),
    })
    .default('mejor')
    .describe("Criterio de ordenamiento: 'mejor' (mayores ventas primero) o 'peor' (menores ventas primero)"),
  ...rangoFechasMcpFields,
  limite: z.coerce
    .number({ invalid_type_error: 'El límite debe ser numérico.' })
    .int('El límite debe ser un número entero.')
    .positive('El límite debe ser mayor a cero.')
    .max(100, 'El límite máximo es 100 sucursales.')
    .optional()
    .describe('Cantidad máxima de sucursales a retornar'),
});

export type RankingSucursalesMcpDTO = z.infer<typeof rankingSucursalesMcpSchema>;

/**
 * Esquema Zod para la Tool MCP: 'personal-sucursal' (B5 y E12).
 * Consulta el personal por sucursal con conteo total, activo vs. inactivo y listado opcional.
 */
export const personalSucursalMcpSchema = z.object({
  sucursal: sucursalParamSchema,
  sucursalId: sucursalIdParamSchema,
  estado: z
    .enum(['todos', 'activo', 'inactivo'], {
      errorMap: () => ({ message: "El estado debe ser 'todos', 'activo' o 'inactivo'." }),
    })
    .default('todos')
    .describe("Filtra el listado por estado laboral: 'todos' (por defecto), 'activo' o 'inactivo'"),
  cargo: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe('Filtro opcional por cargo (ej. "cajero", "bodega")'),
  busqueda: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe('Texto opcional para buscar por nombre o documento del empleado'),
  incluirLista: z
    .boolean()
    .optional()
    .default(true)
    .describe('Si es true (por defecto), devuelve también el detalle de cada empleado además del conteo por sucursal'),
});

export type PersonalSucursalMcpDTO = z.infer<typeof personalSucursalMcpSchema>;
