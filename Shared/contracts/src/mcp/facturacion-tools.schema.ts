import { z } from 'zod';
import {
  rangoFechasMcpFields,
  sucursalIdParamSchema,
  sucursalParamSchema,
} from './common-tools.schema.ts';

/**
 * Esquema Zod para la Tool MCP: 'ventas-periodo' (RF-MCP-B1).
 */
export const ventasPeriodoMcpSchema = z.object({
  ...rangoFechasMcpFields,
  periodo: z
    .string()
    .trim()
    .default('hoy')
    .describe("Período a consultar ('hoy', 'ayer', 'semana', 'mes', 'año', 'últimos 15 días' o 'personalizado')"),
  sucursal: sucursalParamSchema,
  sucursalId: sucursalIdParamSchema,
});

export type VentasPeriodoMcpDTO = z.infer<typeof ventasPeriodoMcpSchema>;

/**
 * Esquema Zod para la Tool MCP: 'estado-factura' (RF-MCP-B3).
 */
export const estadoFacturaMcpSchema = z
  .object({
    numeroFactura: z
      .string({ invalid_type_error: 'El número de factura debe ser texto.' })
      .trim()
      .min(1, 'El número de factura no puede estar vacío.')
      .optional()
      .describe('Número consecutivo o UUID de la factura a consultar'),
    facturaId: z
      .number({ invalid_type_error: 'El ID de factura debe ser numérico.' })
      .int('El ID de factura debe ser un entero.')
      .positive('El ID de factura debe ser positivo.')
      .optional()
      .describe('ID numérico/consecutivo de la factura'),
  })
  .refine((data) => Boolean(data.numeroFactura || data.facturaId), {
    message: 'Debe proporcionar el número de factura o el ID de la factura a consultar.',
  });

export type EstadoFacturaMcpDTO = z.infer<typeof estadoFacturaMcpSchema>;

/**
 * Esquema Zod para la Tool MCP: 'turnos' (B9, E4, E5).
 * Consulta turnos abiertos o cerrados por sucursal y fecha/rango, con duración calculada en core
 * y filtro opcional de diferencias de caja.
 */
export const turnosMcpSchema = z.object({
  tipo: z
    .enum(['abiertos', 'cerrados', 'todos'], {
      errorMap: () => ({ message: "El tipo debe ser 'abiertos', 'cerrados' o 'todos'." }),
    })
    .default('cerrados')
    .describe("Tipo de turnos a consultar: 'abiertos' (activos ahora), 'cerrados' (historial) o 'todos'"),
  fecha: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha debe tener formato YYYY-MM-DD.')
    .optional()
    .describe('Fecha específica en formato YYYY-MM-DD (atajo para consultar todos los turnos de un día dado)'),
  ...rangoFechasMcpFields,
  sucursal: sucursalParamSchema,
  sucursalId: sucursalIdParamSchema,
  soloConDiferencia: z
    .boolean()
    .optional()
    .default(false)
    .describe('Si es true, devuelve únicamente turnos cerrados que registraron diferencias de caja (sobrante o faltante)'),
});

export type TurnosMcpDTO = z.infer<typeof turnosMcpSchema>;
