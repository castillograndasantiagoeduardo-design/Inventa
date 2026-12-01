import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  stockBajoMcpSchema,
  type StockBajoMcpDTO,
} from '@inventa/contracts';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData } from '../../presenters/index.ts';
import { resolverSucursal } from '../../resolvers/index.ts';

export interface ItemAlertaStockMcp {
  productoId: string;
  sku: string;
  nombre: string;
  sucursalId: number;
  sucursalNombre: string;
  stockActual: number;
  stockMinimo: number;
  faltante: number;
  nivel: 'agotado' | 'bajo';
}

export interface ResumenAlertaStockMcp {
  nivelFiltro: 'bajo' | 'agotado' | 'ambos';
  totalAlertas: number;
  totalAgotados: number;
  totalStockBajo: number;
  sucursalConsultada: { id: number | 'todas'; nombre: string };
  alertas: ItemAlertaStockMcp[];
}

const TAMANO_PAGINA_INTERNA = 100;
const MAX_PAGINAS_ITERACION = 50;

/**
 * Tool MCP: 'stock-bajo' (B3 y E2).
 *
 * Itera todas las páginas de `ConsultarAlertasStockUseCase` para devolver la lista COMPLETA
 * de productos con stock bajo y/o agotados (stock 0), filtrable por `nivel` (`bajo` | `agotado` | `ambos`)
 * y por `sucursal` (nombre o ID; sin sucursal = global para SuperAdmin).
 */
export const stockBajoTool: DefinicionToolMcp<StockBajoMcpDTO, ResumenAlertaStockMcp> = {
  name: TOOL_NAMES.STOCK_BAJO,
  description:
    'Lista de forma completa los productos con stock bajo el mínimo y/o agotados (stock 0) en una sucursal (por nombre o ID) o a nivel global. ' +
    "Usa nivel='agotado' para consultar solo productos agotados (0 unidades), nivel='bajo' para stock bajo no agotado o nivel='ambos' (por defecto).",
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: stockBajoMcpSchema,

  handler: async (
    args: StockBajoMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResumenAlertaStockMcp, DomainError>> => {
    const criterioSucursal = args.sucursal ?? args.sucursalId;
    let sucursalResuelta: { id: number; nombre: string } | undefined;

    if (criterioSucursal !== undefined) {
      const sucRes = await resolverSucursal(criterioSucursal, container, sessionContext);
      if (sucRes.isFailure) return Result.fail(sucRes.error);
      sucursalResuelta = { id: sucRes.value.id, nombre: sucRes.value.nombre };
    } else if (!sessionContext.esGlobal && sessionContext.sucursalId !== null) {
      const permitidas = sessionContext.sucursalesPermitidas ?? [sessionContext.sucursalId];
      if (permitidas.length === 1) {
        const sucRes = await resolverSucursal(permitidas[0], container, sessionContext);
        if (sucRes.isSuccess) {
          sucursalResuelta = { id: sucRes.value.id, nombre: sucRes.value.nombre };
        }
      }
    }

    // Iterar páginas hasta recolectar la lista COMPLETA de alertas
    const todasLasAlertas: ItemAlertaStockMcp[] = [];
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages && page <= MAX_PAGINAS_ITERACION) {
      const resPagina = await container.administracion.consultarAlertasStock.execute({
        usuarioId: sessionContext.usuarioId,
        sucursalId: sucursalResuelta?.id,
        page,
        limit: TAMANO_PAGINA_INTERNA,
      });

      if (resPagina.isFailure) {
        return Result.fail(resPagina.error);
      }

      const pagina = resPagina.value;
      for (const a of pagina.items) {
        todasLasAlertas.push({
          productoId: a.productoId,
          sku: a.sku,
          nombre: a.nombre,
          sucursalId: a.sucursalId,
          sucursalNombre: a.sucursalNombre,
          stockActual: a.stockActual,
          stockMinimo: a.stockMinimo,
          faltante: a.faltante,
          nivel: a.stockActual <= 0 ? 'agotado' : 'bajo',
        });
      }

      totalPages = pagina.totalPages || 1;
      page++;
    }

    const totalAgotados = todasLasAlertas.filter((a) => a.nivel === 'agotado').length;
    const totalStockBajo = todasLasAlertas.filter((a) => a.nivel === 'bajo').length;

    const filtradas = todasLasAlertas.filter((a) => {
      if (args.nivel === 'agotado') return a.nivel === 'agotado';
      if (args.nivel === 'bajo') return a.nivel === 'bajo';
      return true;
    });

    const alertasFinales = args.limite ? filtradas.slice(0, args.limite) : filtradas;

    return Result.ok({
      nivelFiltro: args.nivel,
      totalAlertas: filtradas.length,
      totalAgotados,
      totalStockBajo,
      sucursalConsultada: sucursalResuelta ?? { id: 'todas', nombre: 'Todas las sucursales' },
      alertas: alertasFinales,
    });
  },

  formateador: (resumen: ResumenAlertaStockMcp): string => {
    const etiquetaNivel =
      resumen.nivelFiltro === 'agotado'
        ? 'Productos Agotados (Stock 0)'
        : resumen.nivelFiltro === 'bajo'
        ? 'Productos con Stock Bajo'
        : 'Reporte de Stock Crítico y Agotado';

    if (resumen.alertas.length === 0) {
      return `✅ **Todo en orden:** No se detectaron registros para "${etiquetaNivel}" en ${resumen.sucursalConsultada.nombre}.`;
    }

    const lineas = [
      `### ⚠️ ${etiquetaNivel} — ${resumen.sucursalConsultada.nombre} (${resumen.totalAlertas} registros)\n`,
      `- **Agotados (0 uds):** ${resumen.totalAgotados} | **Stock bajo:** ${resumen.totalStockBajo}`,
      '',
    ];

    for (const item of resumen.alertas) {
      const urgencia = item.nivel === 'agotado' ? '🔴 **AGOTADO (0 uds)**' : '🟡 **BAJO MÍNIMO**';

      lineas.push(
        `- **${item.nombre}** (SKU: \`${item.sku}\`)`,
        `  - **Sede:** ${item.sucursalNombre} (ID: ${item.sucursalId})`,
        `  - **Stock Actual:** ${item.stockActual} | **Mínimo:** ${item.stockMinimo}`,
        `  - **Faltante para Nivel Óptimo:** ${item.faltante} unidades`,
        `  - **Urgencia:** ${urgencia}`,
        '',
      );
    }

    return lineas.join('\n');
  },

  estructurador: (resumen: ResumenAlertaStockMcp): McpStructuredData => ({
    tipo: 'tabla',
    titulo:
      resumen.nivelFiltro === 'agotado'
        ? `Productos agotados — ${resumen.sucursalConsultada.nombre}`
        : resumen.nivelFiltro === 'bajo'
        ? `Stock bajo — ${resumen.sucursalConsultada.nombre}`
        : `Alertas de stock — ${resumen.sucursalConsultada.nombre}`,
    resumen: `${resumen.totalAlertas} alerta(s) (${resumen.totalAgotados} agotado(s), ${resumen.totalStockBajo} bajo mínimo).`,
    metricas: [
      { key: 'totalAlertas', label: 'Alertas mostradas', valor: resumen.totalAlertas, format: 'numero' },
      { key: 'totalAgotados', label: 'Agotados (0 uds)', valor: resumen.totalAgotados, format: 'numero' },
      { key: 'totalStockBajo', label: 'Bajo mínimo', valor: resumen.totalStockBajo, format: 'numero' },
    ],
    columnas: [
      { key: 'sku', label: 'SKU', format: 'codigo' },
      { key: 'nombre', label: 'Producto', format: 'texto' },
      { key: 'sucursalNombre', label: 'Sucursal', format: 'texto' },
      { key: 'stockActual', label: 'Stock actual', format: 'numero', align: 'right' },
      { key: 'stockMinimo', label: 'Mínimo', format: 'numero', align: 'right' },
      { key: 'faltante', label: 'Faltante', format: 'numero', align: 'right' },
      { key: 'estado', label: 'Nivel', format: 'estado', align: 'center' },
    ],
    filas: resumen.alertas.map((a) => ({
      sku: a.sku,
      nombre: a.nombre,
      sucursalNombre: a.sucursalNombre,
      stockActual: a.stockActual,
      stockMinimo: a.stockMinimo,
      faltante: a.faltante,
      estado: a.nivel === 'agotado' ? 'Agotado' : 'Stock bajo',
    })),
    metadatos: {
      sucursalResuelta: resumen.sucursalConsultada,
      totalRegistros: resumen.totalAlertas,
      filtrosAplicados: { nivel: resumen.nivelFiltro },
    },
  }),
};
