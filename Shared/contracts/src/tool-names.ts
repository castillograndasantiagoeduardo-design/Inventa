// Nombres de las Tools expuestas por el servidor MCP de Inventa.
// Úsalos como identificadores únicos en el catálogo y en el gateway.

export const TOOL_NAMES = {
  // Inventario
  CONSULTA_STOCK: 'consulta-stock',
  STOCK_BAJO: 'stock-bajo',
  PRODUCTOS_RANKING: 'productos-ranking',

  // Facturación y Caja
  VENTAS_PERIODO: 'ventas-periodo',
  ESTADO_FACTURA: 'estado-factura',
  TURNOS: 'turnos',
  DEVOLUCIONES_ANULACIONES: 'devoluciones-anulaciones',

  // Administración y Sucursales
  METRICAS_GLOBALES: 'metricas-globales',
  SUCURSALES_ACTIVAS: 'sucursales-activas',
  RANKING_SUCURSALES: 'ranking-sucursales',
  PERSONAL_SUCURSAL: 'personal-sucursal',
  RANKING_VENDEDORES: 'ranking-vendedores',
  COMPARAR_SUCURSALES: 'comparar-sucursales',

  // Logística y Activos
  ACTIVOS: 'activos',

  // Operaciones de Mutación (requieren confirmación)
  CREAR_PRODUCTO: 'crear-producto',
  AJUSTAR_STOCK: 'ajustar-stock',
} as const;

export type ToolName = (typeof TOOL_NAMES)[keyof typeof TOOL_NAMES];
