import { TOOL_NAMES } from '@inventa/contracts';

/**
 * Diccionario único de etiquetas legibles para todas las Tools MCP del asistente.
 * Usado en "Herramientas usadas", títulos de resultados y confirmaciones.
 */
export const TOOL_LABELS: Record<string, string> = {
  [TOOL_NAMES.CONSULTA_STOCK]: 'Consulta de inventario',
  [TOOL_NAMES.STOCK_BAJO]: 'Stock bajo',
  [TOOL_NAMES.PRODUCTOS_RANKING]: 'Ranking de productos',
  [TOOL_NAMES.VENTAS_PERIODO]: 'Ventas del período',
  [TOOL_NAMES.ESTADO_FACTURA]: 'Estado de factura',
  [TOOL_NAMES.TURNOS]: 'Turnos de caja',
  [TOOL_NAMES.DEVOLUCIONES_ANULACIONES]: 'Devoluciones y anulaciones',
  [TOOL_NAMES.METRICAS_GLOBALES]: 'Métricas globales',
  [TOOL_NAMES.SUCURSALES_ACTIVAS]: 'Sucursales activas',
  [TOOL_NAMES.RANKING_SUCURSALES]: 'Ranking de sucursales',
  [TOOL_NAMES.PERSONAL_SUCURSAL]: 'Personal por sucursal',
  [TOOL_NAMES.RANKING_VENDEDORES]: 'Ranking de vendedores',
  [TOOL_NAMES.COMPARAR_SUCURSALES]: 'Comparativa de sucursales',
  [TOOL_NAMES.ACTIVOS]: 'Activos fijos',
  [TOOL_NAMES.CREAR_PRODUCTO]: 'Crear producto',
  [TOOL_NAMES.AJUSTAR_STOCK]: 'Ajustar stock',
};

/**
 * Devuelve la etiqueta legible de una herramienta MCP (soporta nombres con `-` o `_`).
 */
export function obtenerEtiquetaTool(toolName: string): string {
  const normalizado = toolName.trim().toLowerCase().replace(/_/g, '-');
  if (TOOL_LABELS[normalizado]) {
    return TOOL_LABELS[normalizado];
  }
  const limpio = normalizado.replace(/-/g, ' ').trim();
  return limpio ? limpio.charAt(0).toUpperCase() + limpio.slice(1) : toolName;
}
