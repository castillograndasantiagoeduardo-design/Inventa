import { z } from 'zod';
import {
  sucursalIdParamSchema,
  sucursalParamSchema,
} from './common-tools.schema.ts';

/**
 * Esquema Zod para la Tool MCP: 'activos' (B6, B7, B8, E6).
 * Reemplaza al antiguo stub 'consulta-activo'.
 * Permite listar el total de activos del sistema o filtrar por estado (asignado, mantenimiento, disponible, baja)
 * y por sucursal (nombre o ID), incluyendo custodio, "asignado por" y detalles de mantenimiento en curso.
 */
export const activosMcpSchema = z.object({
  estado: z
    .enum(['todos', 'asignado', 'mantenimiento', 'disponible', 'baja'], {
      errorMap: () => ({
        message: "El estado debe ser 'todos', 'asignado', 'mantenimiento', 'disponible' o 'baja'.",
      }),
    })
    .default('todos')
    .describe("Filtro de estado del activo: 'todos' (por defecto), 'asignado', 'mantenimiento', 'disponible' o 'baja'"),
  sucursal: sucursalParamSchema,
  sucursalId: sucursalIdParamSchema,
  busqueda: z
    .string({ invalid_type_error: 'El criterio de búsqueda debe ser texto.' })
    .trim()
    .min(1, 'La búsqueda no puede estar vacía.')
    .optional()
    .describe('Código interno o nombre parcial del activo fijo (ej. "ACT-001" o "laptop")'),
});

export type ActivosMcpDTO = z.infer<typeof activosMcpSchema>;
