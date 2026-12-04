import { z } from 'zod';

export const registrarEntradaSchema = z.object({
  productoId: z
    .string({ required_error: 'El id de producto es obligatorio.' })
    .uuid({ message: 'El id de producto debe ser un UUID válido.' }),
  sucursalId: z
    .number({ required_error: 'El id de sucursal es obligatorio.' })
    .int({ message: 'El id de sucursal debe ser un entero.' })
    .positive({ message: 'El id de sucursal debe ser positivo.' }),
  cantidad: z
    .number({ required_error: 'La cantidad es obligatoria.' })
    .int({ message: 'La cantidad debe ser un número entero.' })
    .positive({ message: 'La cantidad debe ser mayor a 0.' }),
  proveedorId: z
    .number()
    .int({ message: 'El id de proveedor debe ser un entero.' })
    .positive({ message: 'El id de proveedor debe ser positivo.' })
    .optional()
    .nullable(),
  motivo: z
    .string()
    .trim()
    .max(255, { message: 'El motivo no puede exceder 255 caracteres.' })
    .optional()
    .nullable(),
});

export type RegistrarEntradaDTO = z.infer<typeof registrarEntradaSchema>;

export const registrarSalidaSchema = z.object({
  productoId: z
    .string({ required_error: 'El id de producto es obligatorio.' })
    .uuid({ message: 'El id de producto debe ser un UUID válido.' }),
  sucursalId: z
    .number({ required_error: 'El id de sucursal es obligatorio.' })
    .int({ message: 'El id de sucursal debe ser un entero.' })
    .positive({ message: 'El id de sucursal debe ser positivo.' }),
  cantidad: z
    .number({ required_error: 'La cantidad es obligatoria.' })
    .int({ message: 'La cantidad debe ser un número entero.' })
    .positive({ message: 'La cantidad debe ser mayor a 0.' }),
  motivo: z
    .string({ required_error: 'El motivo de la salida es obligatorio.' })
    .trim()
    .min(3, { message: 'El motivo debe tener al menos 3 caracteres justificando la salida.' })
    .max(255, { message: 'El motivo no puede exceder 255 caracteres.' }),
});

export type RegistrarSalidaDTO = z.infer<typeof registrarSalidaSchema>;

/**
 * Esquema de validación para filtros de consulta del Kardex (RF-ADM-B10).
 * Soportado en query parameters con coerción de tipos numéricos y fechas.
 */
export const filtrosKardexSchema = z.object({
  productoId: z
    .string()
    .trim()
    .min(1)
    .optional(),
  sucursalId: z.coerce
    .number()
    .int({ message: 'El id de sucursal debe ser un entero.' })
    .positive({ message: 'El id de sucursal debe ser positivo.' })
    .optional(),
  tipo: z
    .enum([
      'entrada',
      'salida',
      'ajuste_entrada',
      'ajuste_salida',
      'ajuste_positivo',
      'ajuste_negativo',
      'venta',
      'devolucion',
      'transferencia',
      'transferencia_salida',
      'transferencia_entrada',
    ], {
      errorMap: () => ({ message: "Tipo de movimiento no válido." }),
    })
    .optional(),
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export type FiltrosKardexDTO = z.infer<typeof filtrosKardexSchema>;

/**
 * Esquema de validación para filtros de consulta de entradas de mercancía (RF-ADM-B15).
 */
export const filtrosEntradasSchema = z.object({
  sucursalId: z.coerce
    .number()
    .int({ message: 'El id de sucursal debe ser un entero.' })
    .positive({ message: 'El id de sucursal debe ser positivo.' })
    .optional(),
  proveedorId: z.coerce
    .number()
    .int({ message: 'El id de proveedor debe ser un entero.' })
    .positive({ message: 'El id de proveedor debe ser positivo.' })
    .optional(),
  productoId: z
    .string()
    .trim()
    .min(1)
    .optional(),
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export type FiltrosEntradasDTO = z.infer<typeof filtrosEntradasSchema>;

export const detalleEntradaResponseSchema = z.object({
  id: z.string().uuid(),
  productoId: z.string().uuid(),
  productoNombre: z.string().optional(),
  productoSku: z.string().optional(),
  sucursalId: z.number().int(),
  sucursalNombre: z.string().optional(),
  tipo: z.literal('entrada'),
  cantidad: z.number().int(),
  motivo: z.string().nullable().optional(),
  proveedorId: z.number().int().nullable().optional(),
  proveedorNombre: z.string().nullable().optional(),
  usuarioId: z.string(),
  usuarioNombre: z.string().nullable().optional(),
  fecha: z.union([z.string(), z.date()]),
});

export type DetalleEntradaResponse = z.infer<typeof detalleEntradaResponseSchema>;

export const entradasPaginadasResponseSchema = z.object({
  items: z.array(detalleEntradaResponseSchema),
  total: z.number().int(),
  limit: z.number().int(),
  offset: z.number().int(),
});

export type EntradasPaginadasResponse = z.infer<typeof entradasPaginadasResponseSchema>;

/**
 * Esquema para anulación de una entrada de mercancía (RF-ADM-B16).
 */
export const anularEntradaSchema = z.object({
  motivo: z
    .string({ required_error: 'El motivo de la anulación es obligatorio.' })
    .trim()
    .min(5, { message: 'El motivo de anulación debe tener al menos 5 caracteres justificando la causa.' })
    .max(255, { message: 'El motivo no puede exceder 255 caracteres.' }),
});

export type AnularEntradaDTO = z.infer<typeof anularEntradaSchema>;

export const anulacionEntradaResponseSchema = z.object({
  mensaje: z.string(),
  movimientoCompensatorioId: z.string().uuid(),
  entradaOriginalId: z.string().uuid(),
  productoId: z.string().uuid(),
  sucursalId: z.number().int(),
  cantidadRevertida: z.number().int(),
  stockResultante: z.number().int(),
});

export type AnulacionEntradaResponse = z.infer<typeof anulacionEntradaResponseSchema>;

/**
 * Esquema para ajuste de inventario con conteo físico (RF-ADM-B17).
 */
export const ajustarInventarioSchema = z.object({
  productoId: z
    .string({ required_error: 'El id de producto es obligatorio.' })
    .uuid({ message: 'El id de producto debe ser un UUID válido.' }),
  sucursalId: z
    .number({ required_error: 'El id de sucursal es obligatorio.' })
    .int({ message: 'El id de sucursal debe ser un entero.' })
    .positive({ message: 'El id de sucursal debe ser positivo.' }),
  stockFisico: z
    .number({ required_error: 'El stock físico es obligatorio.' })
    .int({ message: 'El stock físico debe ser un número entero.' })
    .min(0, { message: 'El stock físico no puede ser negativo.' }),
  motivo: z
    .string({ required_error: 'El motivo del ajuste es obligatorio.' })
    .trim()
    .min(5, { message: 'El motivo del ajuste debe tener al menos 5 caracteres justificando la causa.' })
    .max(255, { message: 'El motivo no puede exceder 255 caracteres.' }),
});

export type AjustarInventarioDTO = z.infer<typeof ajustarInventarioSchema>;

export const ajusteInventarioResponseSchema = z.object({
  mensaje: z.string(),
  ajusteRealizado: z.boolean(),
  movimientoId: z.string().uuid().nullable().optional(),
  productoId: z.string().uuid(),
  sucursalId: z.number().int(),
  stockPrevio: z.number().int(),
  stockFisico: z.number().int(),
  diferencia: z.number().int(),
  tipoAjuste: z.enum(['ajuste_entrada', 'ajuste_salida', 'sin_cambio']),
});

export type AjusteInventarioResponse = z.infer<typeof ajusteInventarioResponseSchema>;

/**
 * Esquema para transferencia de mercancía entre sucursales (RF-ADM-B18).
 */
export const transferirMercanciaSchema = z.object({
  productoId: z
    .string({ required_error: 'El id de producto es obligatorio.' })
    .uuid({ message: 'El id de producto debe ser un UUID válido.' }),
  sucursalOrigenId: z
    .number({ required_error: 'El id de sucursal origen es obligatorio.' })
    .int({ message: 'El id de sucursal origen debe ser un entero.' })
    .positive({ message: 'El id de sucursal origen debe ser positivo.' }),
  sucursalDestinoId: z
    .number({ required_error: 'El id de sucursal destino es obligatorio.' })
    .int({ message: 'El id de sucursal destino debe ser un entero.' })
    .positive({ message: 'El id de sucursal destino debe ser positivo.' }),
  cantidad: z
    .number({ required_error: 'La cantidad es obligatoria.' })
    .int({ message: 'La cantidad debe ser un entero.' })
    .positive({ message: 'La cantidad a transferir debe ser mayor a cero.' }),
  motivo: z
    .string()
    .trim()
    .max(255, { message: 'El motivo no puede exceder 255 caracteres.' })
    .optional()
    .nullable(),
}).refine((data) => data.sucursalOrigenId !== data.sucursalDestinoId, {
  message: 'La sucursal de origen y destino deben ser distintas.',
  path: ['sucursalDestinoId'],
});

export type TransferirMercanciaDTO = z.infer<typeof transferirMercanciaSchema>;

export const transferirMercanciaResponseSchema = z.object({
  mensaje: z.string(),
  productoId: z.string().uuid(),
  sucursalOrigenId: z.number().int(),
  sucursalDestinoId: z.number().int(),
  cantidad: z.number().int(),
  movimientoSalidaId: z.string().uuid(),
  movimientoEntradaId: z.string().uuid(),
  stockRestanteOrigen: z.number().int(),
  stockResultanteDestino: z.number().int(),
  fecha: z.union([z.string(), z.date()]),
});

export type TransferirMercanciaResponse = z.infer<typeof transferirMercanciaResponseSchema>;

/**
 * Esquemas para listar sucursales destino activas de una transferencia (RF-ADM-B18).
 */
export const destinosTransferenciaQuerySchema = z.object({
  sucursalOrigenId: z.coerce
    .number({
      required_error: 'El id de sucursal origen es obligatorio.',
      invalid_type_error: 'El id de sucursal origen debe ser un número entero positivo.',
    })
    .int({ message: 'El id de sucursal origen debe ser un entero.' })
    .positive({ message: 'El id de sucursal origen debe ser positivo.' }),
});

export type DestinosTransferenciaQueryDTO = z.infer<typeof destinosTransferenciaQuerySchema>;

export const sucursalDestinoTransferenciaSchema = z.object({
  id: z.number().int().positive(),
  nombre: z.string(),
});

export type SucursalDestinoTransferenciaDTO = z.infer<typeof sucursalDestinoTransferenciaSchema>;

export const destinosTransferenciaResponseSchema = z.array(sucursalDestinoTransferenciaSchema);

export type DestinosTransferenciaResponse = z.infer<typeof destinosTransferenciaResponseSchema>;

/**
 * Esquemas para consultar el historial paginado de movimientos de transferencia (RF-ADM-B18).
 */
export const direccionTransferenciaEnum = z.enum(['todas', 'enviadas', 'recibidas']);
export type DireccionTransferencia = z.infer<typeof direccionTransferenciaEnum>;

export const filtrosMovimientosTransferenciaSchema = z.object({
  sucursalId: z.coerce
    .number({
      required_error: 'El id de sucursal es obligatorio.',
      invalid_type_error: 'El id de sucursal debe ser un entero positivo.',
    })
    .int({ message: 'El id de sucursal debe ser un entero.' })
    .positive({ message: 'El id de sucursal debe ser positivo.' }),
  direccion: direccionTransferenciaEnum.default('todas'),
  texto: z.string().trim().max(120).optional(),
  productoId: z.string().trim().uuid().optional(),
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(15),
  offset: z.coerce.number().int().min(0).default(0),
});

export type FiltrosMovimientosTransferenciaDTO = z.infer<
  typeof filtrosMovimientosTransferenciaSchema
>;

export const itemMovimientoTransferenciaSchema = z.object({
  id: z.string().uuid(),
  productoId: z.string().uuid(),
  productoNombre: z.string(),
  productoSku: z.string(),
  direccion: z.enum(['enviada', 'recibida']),
  sucursalOrigenId: z.number().int().nullable(),
  sucursalOrigenNombre: z.string(),
  sucursalDestinoId: z.number().int().nullable(),
  sucursalDestinoNombre: z.string(),
  cantidad: z.number().int().positive(),
  observacion: z.string().nullable(),
  usuarioId: z.string(),
  usuarioNombre: z.string().nullable(),
  fecha: z.union([z.string(), z.date()]),
});

export type ItemMovimientoTransferenciaDTO = z.infer<typeof itemMovimientoTransferenciaSchema>;

export const movimientosTransferenciaPaginadosSchema = z.object({
  items: z.array(itemMovimientoTransferenciaSchema),
  total: z.number().int().nonnegative(),
  limit: z.number().int().positive(),
  offset: z.number().int().nonnegative(),
});

export type MovimientosTransferenciaPaginadosResponse = z.infer<
  typeof movimientosTransferenciaPaginadosSchema
>;


