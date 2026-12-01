import { z } from 'zod';

/**
 * Campos Zod compartidos por todas las Tools MCP que admiten filtro por sucursal (nombre o ID)
 * y/o rangos temporales flexibles en zona America/Bogota.
 */
export const sucursalParamSchema = z
  .union([z.string().trim().min(1), z.number().int().positive()])
  .optional()
  .describe('Nombre parcial o completo de la sucursal (ej. "sucursal norte") o su ID numérico');

export const sucursalIdParamSchema = z.coerce
  .number({ invalid_type_error: 'El ID de sucursal debe ser numérico.' })
  .int('El ID de sucursal debe ser un número entero.')
  .positive('El ID de sucursal debe ser positivo.')
  .optional()
  .describe('ID numérico de la sucursal (opcional para SuperAdmin, forzado automáticamente para sede local)');

export const rangoFechasMcpFields = {
  periodo: z
    .string()
    .trim()
    .optional()
    .describe("Período flexible: 'hoy', 'ayer', 'semana', 'mes', 'año', 'últimos 15 días', 'personalizado' o una fecha YYYY-MM-DD"),
  ultimosDias: z.coerce
    .number({ invalid_type_error: 'La cantidad de días debe ser numérica.' })
    .int('La cantidad de días debe ser un número entero.')
    .positive('La cantidad de días debe ser mayor a cero.')
    .max(366, 'El rango máximo es de 366 días.')
    .optional()
    .describe('Número de días hacia atrás a consultar (ej. 15 para últimos 15 días)'),
  fechaInicio: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha de inicio debe tener formato YYYY-MM-DD.')
    .optional()
    .describe('Fecha de inicio en formato YYYY-MM-DD'),
  fechaFin: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha de fin debe tener formato YYYY-MM-DD.')
    .optional()
    .describe('Fecha de fin en formato YYYY-MM-DD'),
};
