import { registrarToolEnCatalogo } from '../catalog/catalog-registry.ts';
import { consultaStockTool } from './inventario/consulta-stock.tool.ts';
import { stockBajoTool } from './inventario/stock-bajo.tool.ts';
import { productosRankingTool } from './inventario/productos-ranking.tool.ts';
import { crearProductoTool } from './inventario/crear-producto.tool.ts';
import { ajustarStockTool } from './inventario/ajustar-stock.tool.ts';
import { ventasPeriodoTool } from './facturacion/ventas-periodo.tool.ts';
import { estadoFacturaTool } from './facturacion/estado-factura.tool.ts';
import { turnosTool } from './facturacion/turnos.tool.ts';
import { devolucionesAnulacionesTool } from './facturacion/devoluciones-anulaciones.tool.ts';
import { metricasGlobalesTool } from './administracion/metricas-globales.tool.ts';
import { sucursalesActivasTool } from './administracion/sucursales-activas.tool.ts';
import { rankingSucursalesTool } from './administracion/ranking-sucursales.tool.ts';
import { personalSucursalTool } from './administracion/personal-sucursal.tool.ts';
import { rankingVendedoresTool } from './administracion/ranking-vendedores.tool.ts';
import { compararSucursalesTool } from './administracion/comparar-sucursales.tool.ts';
import { activosTool } from './logistica/activos.tool.ts';

export * from './inventario/consulta-stock.tool.ts';
export * from './inventario/stock-bajo.tool.ts';
export * from './inventario/productos-ranking.tool.ts';
export * from './inventario/crear-producto.tool.ts';
export * from './inventario/ajustar-stock.tool.ts';
export * from './facturacion/ventas-periodo.tool.ts';
export * from './facturacion/estado-factura.tool.ts';
export * from './facturacion/turnos.tool.ts';
export * from './facturacion/devoluciones-anulaciones.tool.ts';
export * from './administracion/metricas-globales.tool.ts';
export * from './administracion/sucursales-activas.tool.ts';
export * from './administracion/ranking-sucursales.tool.ts';
export * from './administracion/personal-sucursal.tool.ts';
export * from './administracion/ranking-vendedores.tool.ts';
export * from './administracion/comparar-sucursales.tool.ts';
export * from './logistica/activos.tool.ts';

/**
 * Registra todas las herramientas oficiales de Inventa en el catálogo global del servidor MCP.
 * Debe invocarse una sola vez durante el arranque del proceso o en suites de pruebas.
 */
export function inicializarCatalogoTools(): void {
  // ── 1. Herramientas de Consulta y Lectura Base y Extra (B1–B11, E1–E12) ─────
  registrarToolEnCatalogo(sucursalesActivasTool);
  registrarToolEnCatalogo(consultaStockTool);
  registrarToolEnCatalogo(stockBajoTool);
  registrarToolEnCatalogo(rankingSucursalesTool);
  registrarToolEnCatalogo(personalSucursalTool);
  registrarToolEnCatalogo(activosTool);
  registrarToolEnCatalogo(turnosTool);
  registrarToolEnCatalogo(productosRankingTool);
  registrarToolEnCatalogo(ventasPeriodoTool);
  registrarToolEnCatalogo(rankingVendedoresTool);
  registrarToolEnCatalogo(devolucionesAnulacionesTool);
  registrarToolEnCatalogo(compararSucursalesTool);
  registrarToolEnCatalogo(estadoFacturaTool);
  registrarToolEnCatalogo(metricasGlobalesTool);

  // ── 2. Herramientas de Escritura y Mutación (requieren confirmación) ────────
  registrarToolEnCatalogo(crearProductoTool);
  registrarToolEnCatalogo(ajustarStockTool);
}
