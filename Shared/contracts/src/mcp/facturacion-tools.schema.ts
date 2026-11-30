import { z } from 'zod';

/**
 * Esquema Zod para la Tool MCP: 'ventas-periodo' (RF-MCP-B1).
 * Permite consultar el volumen de ventas, ingresos acumulados y cantidad de facturas emitidas.
 * Se acota a la sucursal del token JWT del usuario conectado.
 */
export const ventasPeriodoMcpSchema = z.object({
  periodo: z
    .string()
    .trim()
    .default('hoy')
    .describe("Período a consultar ('hoy', 'ayer', 'semana', 'mes', 'año', 'ultimos_15_dias' o 'personalizado')"),
  ultimosDias: z.coerce
    .number({ invalid_type_error: 'La cantidad de días debe ser numérica.' })
    .int('La cantidad de días debe ser un número entero.')
    .positive('La cantidad de días debe ser mayor a cero.')
    .max(366, 'El rango máximo es de 366 días.')
    .optional()
    .describe('Cantidad de días hacia atrás para consultar (ej. 15 para últimos 15 días)'),
  fechaInicio: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha de inicio debe tener formato YYYY-MM-DD.')
    .optional()
    .describe('Fecha inicio en formato YYYY-MM-DD (para período personalizado)'),
  fechaFin: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'La fecha de fin debe tener formato YYYY-MM-DD.')
    .optional()
    .describe('Fecha fin en formato YYYY-MM-DD (para período personalizado)'),
  sucursal: z
    .union([z.string().trim().min(1), z.number().int().positive()])
    .optional()
    .describe('Nombre o ID de la sucursal para acotar la consulta (ej. "sucursal norte" o 1)'),
  sucursalId: z
    .number({ invalid_type_error: 'El ID de sucursal debe ser numérico.' })
    .int('El ID de sucursal debe ser entero.')
    .positive('El ID de sucursal debe ser positivo.')
    .optional()
    .describe('ID de sucursal para acotar la consulta (opcional para SuperAdmin, forzado para sede local)'),
});

export type VentasPeriodoMcpDTO = z.infer<typeof ventasPeriodoMcpSchema>;

/**
 * Esquema Zod para la Tool MCP: 'estado-factura' (RF-MCP-B3).
 * Permite consultar el estado, cliente, total y desglose de un comprobante de pago emitido.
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
