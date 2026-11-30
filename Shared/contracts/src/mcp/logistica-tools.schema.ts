import { z } from 'zod';

/**
 * Esquema Zod para la Tool MCP: 'consulta-activo' (RF-LOG-C4).
 * Permite consultar la ficha técnica, custodio actual, estado operativo
 * y ubicación de un activo fijo interno del negocio.
 */
export const consultaActivoMcpSchema = z
  .object({
    codigoInterno: z
      .string({ invalid_type_error: 'El código interno debe ser una cadena.' })
      .trim()
      .min(1, 'El código interno no puede estar vacío.')
      .optional()
      .describe('Código interno del activo (ej. ACT-001)'),
    serie: z
      .string({ invalid_type_error: 'El número de serie debe ser una cadena.' })
      .trim()
      .min(1, 'El número de serie no puede estar vacío.')
      .optional()
      .describe('Número de serie del activo'),
    sucursal: z
      .union([z.string().trim().min(1), z.number().int().positive()])
      .optional()
      .describe('Nombre o ID de sucursal donde se ubica el activo'),
    sucursalId: z
      .number({ invalid_type_error: 'El ID de sucursal debe ser un número entero.' })
      .int('El ID de sucursal debe ser un número entero.')
      .positive('El ID de sucursal debe ser positivo.')
      .optional()
      .describe('ID de sucursal donde se ubica el activo'),
  })
  .refine((data) => Boolean(data.codigoInterno || data.serie || data.sucursalId || data.sucursal), {
    message: 'Debe especificar el código interno, la serie o la sucursal del activo a consultar.',
  });

export type ConsultaActivoMcpDTO = z.infer<typeof consultaActivoMcpSchema>;
