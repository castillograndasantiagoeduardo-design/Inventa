import { z } from 'zod';

/**
 * Esquema Zod para la Tool MCP: 'consulta-stock' (RF-MCP-A1).
 * Permite al asistente consultar las existencias disponibles y mínimas de un producto.
 * Puede buscar por SKU exacto o por coincidencia de nombre.
 * El campo sucursalId es opcional; si no se provee o el usuario no es SuperAdmin,
 * el MCP Gateway inyectará automáticamente la sucursal del token JWT.
 */
export const consultaStockMcpSchema = z
  .object({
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
      .describe('Nombre de la categoría de productos (ej: "computadores", "herramientas")'),
    categoriaId: z.coerce
      .number({ invalid_type_error: 'El ID de categoría debe ser numérico.' })
      .int('El ID de categoría debe ser un número entero.')
      .positive('El ID de categoría debe ser positivo.')
      .optional()
      .describe('ID numérico de la categoría'),
    sucursal: z
      .union([z.string().trim().min(1), z.number().int().positive()])
      .optional()
      .describe('Nombre o ID de la sucursal a consultar (ej. "sucursal norte" o 1)'),
    sucursalId: z.coerce
      .number({ invalid_type_error: 'El ID de sucursal debe ser numérico.' })
      .int('El ID de sucursal debe ser un número entero.')
      .positive('El ID de sucursal debe ser positivo.')
      .optional()
      .describe('ID de la sucursal a consultar (opcional para SuperAdmin, inyectado automáticamente para sede local)'),
    limite: z.coerce
      .number({ invalid_type_error: 'El límite debe ser numérico.' })
      .int('El límite debe ser un número entero.')
      .positive('El límite debe ser positivo.')
      .max(100, 'El límite máximo es de 100 productos por consulta.')
      .optional()
      .describe('Límite de productos a retornar (por defecto 25, máx 100)'),
  });

export type ConsultaStockMcpDTO = z.infer<typeof consultaStockMcpSchema>;

/**
 * Esquema Zod para la Tool MCP: 'stock-bajo' (RF-MCP-A2).
 * Lista productos que se encuentran en o por debajo del umbral de stock mínimo.
 */
export const stockBajoMcpSchema = z.object({
  sucursal: z
    .union([z.string().trim().min(1), z.number().int().positive()])
    .optional()
    .describe('Nombre o ID de la sucursal para filtrar alertas (ej. "sucursal norte" o 1)'),
  sucursalId: z
    .number({ invalid_type_error: 'El ID de sucursal debe ser numérico.' })
    .int('El ID de sucursal debe ser un número entero.')
    .positive('El ID de sucursal debe ser positivo.')
    .optional()
    .describe('ID de la sucursal para filtrar alertas (opcional para SuperAdmin, forzada para sede local)'),
  limite: z
    .number({ invalid_type_error: 'El límite debe ser un número entero.' })
    .int('El límite debe ser un número entero.')
    .positive('El límite debe ser mayor a cero.')
    .max(100, 'El límite máximo de productos a consultar es 100.')
    .default(20)
    .describe('Número máximo de alertas a retornar (por defecto 20, máximo 100)'),
});

export type StockBajoMcpDTO = z.infer<typeof stockBajoMcpSchema>;

/**
 * Esquema Zod para la Tool MCP de mutación: 'crear-producto' (Exclusivo SuperAdmin).
 * Permite registrar un nuevo artículo en el catálogo maestro a través del asistente.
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
 * Permite registrar un ajuste de inventario (entrada o salida manual justificada).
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
  sucursal: z
    .union([z.string().trim().min(1), z.number().int().positive()])
    .optional()
    .describe('Nombre o ID de la sucursal donde se concilia el stock'),
  sucursalId: z.coerce
    .number({ required_error: 'El ID de sucursal es obligatorio.' })
    .int('El ID de sucursal debe ser entero.')
    .positive('El ID de sucursal debe ser positivo.')
    .optional()
    .describe('ID de la sucursal donde se concilia el stock'),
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
