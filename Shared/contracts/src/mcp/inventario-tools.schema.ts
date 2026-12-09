import { z } from 'zod';
import {
  rangoFechasMcpFields,
  sucursalIdParamSchema,
  sucursalParamSchema,
} from './common-tools.schema.ts';

/**
 * Esquema Zod para la Tool MCP: 'consulta-stock' (B2 y B11).
 * Consulta el inventario completo de una sucursal o las unidades de un producto específico
 * (por nombre, SKU o UUID, sin exigir categoría).
 */
export const consultaStockMcpSchema = z.object({
  producto: z
    .string({ invalid_type_error: 'El criterio de producto debe ser texto.' })
    .trim()
    .min(1, 'El criterio de producto no puede estar vacío.')
    .optional()
    .describe('Nombre, SKU o UUID del producto específico a consultar (sin requerir categoría)'),
  productoId: z
    .string({ invalid_type_error: 'El ID de producto debe ser texto.' })
    .uuid('El ID de producto debe tener formato UUID.')
    .optional()
    .describe('UUID del producto a consultar'),
  sku: z
    .string({ invalid_type_error: 'El SKU debe ser una cadena de texto.' })
    .trim()
    .min(1, 'El SKU no puede estar vacío.')
    .optional()
    .describe('SKU exacto o parcial del producto a consultar'),
  nombre: z
    .string({ invalid_type_error: 'El nombre debe ser una cadena de texto.' })
    .trim()
    .min(1, 'El nombre no puede estar vacío.')
    .optional()
    .describe('Nombre descriptivo o palabra clave del producto'),
  categoria: z
    .string({ invalid_type_error: 'La categoría debe ser una cadena de texto.' })
    .trim()
    .min(1, 'La categoría no puede estar vacía.')
    .optional()
    .describe('Nombre opcional de categoría para filtrar el inventario'),
  categoriaId: z.coerce
    .number({ invalid_type_error: 'El ID de categoría debe ser numérico.' })
    .int('El ID de categoría debe ser un número entero.')
    .positive('El ID de categoría debe ser positivo.')
    .optional()
    .describe('ID numérico opcional de la categoría'),
  sucursal: sucursalParamSchema,
  sucursalId: sucursalIdParamSchema,
  limite: z.coerce
    .number({ invalid_type_error: 'El límite debe ser numérico.' })
    .int('El límite debe ser un número entero.')
    .positive('El límite debe ser positivo.')
    .max(500, 'El límite máximo es de 500 productos por consulta.')
    .optional()
    .describe('Límite opcional de registros a retornar (si se omite, devuelve el inventario completo de la sucursal)'),
});

export type ConsultaStockMcpDTO = z.infer<typeof consultaStockMcpSchema>;

/**
 * Esquema Zod para la Tool MCP: 'stock-bajo' (B3 y E2).
 * Lista completa de productos con stock bajo mínimo y/o agotados (stock 0), por sucursal o global.
 */
export const stockBajoMcpSchema = z.object({
  sucursal: sucursalParamSchema,
  sucursalId: sucursalIdParamSchema,
  nivel: z
    .enum(['bajo', 'agotado', 'ambos'], {
      errorMap: () => ({ message: "El nivel debe ser 'bajo', 'agotado' o 'ambos'." }),
    })
    .default('ambos')
    .describe("Nivel de alerta a consultar: 'bajo' (stock > 0 y <= mínimo), 'agotado' (stock 0) o 'ambos' (por defecto)"),
  limite: z.coerce
    .number({ invalid_type_error: 'El límite debe ser un número entero.' })
    .int('El límite debe ser un número entero.')
    .positive('El límite debe ser mayor a cero.')
    .max(1000, 'El límite máximo es 1000 registros.')
    .optional()
    .describe('Límite opcional de alertas (si se omite, devuelve la lista completa iterando todas las páginas)'),
});

export type StockBajoMcpDTO = z.infer<typeof stockBajoMcpSchema>;

/**
 * Esquema Zod para la Tool MCP: 'productos-ranking' (B10 y E3).
 * Consulta los productos más vendidos, menos vendidos o sin movimiento en un rango temporal.
 */
export const productosRankingMcpSchema = z.object({
  orden: z
    .enum(['mas_vendidos', 'menos_vendidos', 'sin_movimiento'], {
      errorMap: () => ({
        message: "El orden debe ser 'mas_vendidos', 'menos_vendidos' o 'sin_movimiento'.",
      }),
    })
    .default('mas_vendidos')
    .describe("Criterio de ranking: 'mas_vendidos', 'menos_vendidos' o 'sin_movimiento' (productos sin ventas ni movimientos de inventario)"),
  sucursal: sucursalParamSchema,
  sucursalId: sucursalIdParamSchema,
  ...rangoFechasMcpFields,
  limite: z.coerce
    .number({ invalid_type_error: 'El límite debe ser numérico.' })
    .int('El límite debe ser un número entero.')
    .positive('El límite debe ser mayor a cero.')
    .max(100, 'El límite máximo es 100 productos.')
    .default(10)
    .describe('Cantidad máxima de productos a retornar (por defecto 10, máx 100)'),
});

export type ProductosRankingMcpDTO = z.infer<typeof productosRankingMcpSchema>;

/**
 * Esquema Zod para la Tool MCP de mutación: 'crear-producto' (Exclusivo SuperAdmin).
 */
export const crearProductoMcpSchema = z.object({
  sku: z
    .string({ required_error: 'El SKU es obligatorio.' })
    .trim()
    .min(3, 'El SKU debe tener al menos 3 caracteres.')
    .max(50, 'El SKU no puede exceder 50 caracteres.')
    .describe('SKU único alfanumérico para el producto'),
  nombre: z
    .string({ required_error: 'El nombre del producto es obligatorio.' })
    .trim()
    .min(2, 'El nombre debe tener al menos 2 caracteres.')
    .max(150, 'El nombre no puede exceder 150 caracteres.')
    .describe('Nombre comercial completo del producto'),
  precioVenta: z.coerce
    .number({ required_error: 'El precio de venta es obligatorio.' })
    .positive('El precio de venta debe ser mayor a cero.')
    .describe('Precio de venta al público (mayor a cero)'),
  precioCompra: z.coerce
    .number({ required_error: 'El precio de compra es obligatorio.' })
    .nonnegative('El precio de compra no puede ser negativo.')
    .default(0)
    .describe('Precio de compra o costo base de adquisición'),
  categoriaId: z.coerce
    .number({ required_error: 'El ID de categoría es obligatorio.' })
    .int('El ID de categoría debe ser un número entero.')
    .positive('El ID de categoría debe ser positivo.')
    .describe('ID de la categoría a la que pertenece'),
  proveedorId: z.coerce
    .number({ required_error: 'El ID de proveedor es obligatorio.' })
    .int('El ID de proveedor debe ser un número entero.')
    .positive('El ID de proveedor debe ser positivo.')
    .describe('ID del proveedor principal'),
  descripcion: z
    .string()
    .trim()
    .max(500, 'La descripción no puede exceder 500 caracteres.')
    .optional()
    .describe('Descripción o ficha técnica opcional'),
});

export type CrearProductoMcpDTO = z.infer<typeof crearProductoMcpSchema>;

/**
 * Esquema Zod para la Tool MCP de mutación: 'ajustar-stock' (Exclusivo SuperAdmin).
 */
export const ajustarStockMcpSchema = z.object({
  productoId: z
    .string({ invalid_type_error: 'El ID de producto debe ser un UUID.' })
    .uuid('El ID de producto debe tener formato UUID.')
    .optional()
    .describe('UUID del producto a ajustar'),
  sku: z
    .string({ invalid_type_error: 'El SKU debe ser una cadena.' })
    .trim()
    .min(1, 'El SKU no puede estar vacío.')
    .optional()
    .describe('SKU del producto a ajustar si no se tiene el UUID'),
  sucursal: sucursalParamSchema,
  sucursalId: sucursalIdParamSchema,
  cantidad: z.coerce
    .number({ required_error: 'La cantidad a ajustar es obligatoria.' })
    .int('La cantidad debe ser un número entero.')
    .positive('La cantidad debe ser un entero positivo.')
    .describe('Cantidad entera de unidades a incrementar o reducir'),
  tipo: z.enum(['ajuste_entrada', 'ajuste_salida'], {
    errorMap: () => ({ message: "El tipo de ajuste debe ser 'ajuste_entrada' o 'ajuste_salida'." }),
  }).describe("Tipo de ajuste: 'ajuste_entrada' o 'ajuste_salida'"),
  motivo: z
    .string({ required_error: 'El motivo del ajuste es obligatorio por auditoría.' })
    .trim()
    .min(5, 'El motivo debe tener al menos 5 caracteres justificativos.')
    .max(255, 'El motivo no puede exceder 255 caracteres.')
    .describe('Motivo y justificación obligatoria del ajuste (mínimo 5 caracteres)'),
}).refine((data) => Boolean(data.productoId || data.sku), {
  message: 'Debe especificar el productoId o el sku del artículo a ajustar.',
});

export type AjustarStockMcpDTO = z.infer<typeof ajustarStockMcpSchema>;
