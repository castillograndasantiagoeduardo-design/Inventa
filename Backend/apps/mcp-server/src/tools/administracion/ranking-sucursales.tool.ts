import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  rankingSucursalesMcpSchema,
  type RankingSucursalesMcpDTO,
} from '@inventa/contracts';
import { FechaBogotaUtils } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData } from '../../presenters/index.ts';

export interface ItemRankingSucursalMcp {
  posicion: number;
  sucursalId: number;
  nombreSucursal: string;
  totalVentas: number;
  totalFacturas: number;
  ticketPromedio: number;
  /** Solo presente si el usuario tiene PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS */
  gananciaNeta?: number;
}

export interface ResultadoRankingSucursalesMcp {
  orden: 'mejor' | 'peor';
  rango: {
    desde?: string;
    hasta?: string;
    etiqueta: string;
  };
  puedeVerFinanzas: boolean;
  totalVentasGlobal: number;
  totalFacturasGlobal: number;
  sucursales: ItemRankingSucursalMcp[];
}

/**
 * Tool MCP: 'ranking-sucursales' (B4, E1 parcial, E11).
 *
 * Ordena y compara el rendimiento comercial de las sucursales (mejores o menores ventas,
 * cantidad de facturas y ticket promedio) en cualquier rango flexible (ej. "últimos 15 días").
 * - Las ventas y el ticket promedio requieren únicamente `mcp:consultar`.
 * - La ganancia neta se incluye solo si el usuario tiene `mcp:herramientas-financieras`.
 */
export const rankingSucursalesTool: DefinicionToolMcp<
  RankingSucursalesMcpDTO,
  ResultadoRankingSucursalesMcp
> = {
  name: TOOL_NAMES.RANKING_SUCURSALES,
  description:
    'Compara el rendimiento de ventas y ticket promedio entre sucursales en un rango flexible (hoy, ayer, semana, mes, año, últimos N días o personalizado). ' +
    "Permite identificar la sucursal con mejores ventas ('mejor') o con menores ventas ('peor').",
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: rankingSucursalesMcpSchema,

  handler: async (
    args: RankingSucursalesMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResultadoRankingSucursalesMcp, DomainError>> => {
    const tieneRangoExplicito = Boolean(
      args.periodo || args.ultimosDias !== undefined || args.fechaInicio || args.fechaFin,
    );

    let desde: Date | undefined;
    let hasta: Date | undefined;
    let desdeStr: string | undefined;
    let hastaStr: string | undefined;
    let etiqueta = 'Mes actual';

    const rangoRes = FechaBogotaUtils.resolverRangoFlexible(
      tieneRangoExplicito
        ? {
            periodo: args.periodo,
            ultimosDias: args.ultimosDias,
            fechaInicio: args.fechaInicio,
            fechaFin: args.fechaFin,
          }
        : { periodo: 'mes' },
    );

    if (rangoRes.isFailure) {
      return Result.fail(rangoRes.error);
    }

    desde = rangoRes.value.desde;
    hasta = rangoRes.value.hasta;
    desdeStr = rangoRes.value.desdeStr;
    hastaStr = rangoRes.value.hastaStr;
    etiqueta = rangoRes.value.etiqueta;

    const rendimientoRes = await container.administracion.consultarRendimientoSucursales.execute({
      usuarioId: sessionContext.usuarioId,
      desde,
      hasta,
    });

    if (rendimientoRes.isFailure) {
      return Result.fail(rendimientoRes.error);
    }

    const puedeVerFinanzas = sessionContext.permisos.includes(
      PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS,
    );

    const ordenadas = [...rendimientoRes.value].sort((a, b) =>
      args.orden === 'peor'
        ? a.totalVentas - b.totalVentas || a.totalFacturas - b.totalFacturas
        : b.totalVentas - a.totalVentas || b.totalFacturas - a.totalFacturas,
    );

    const limitadas = args.limite ? ordenadas.slice(0, args.limite) : ordenadas;
    const totalVentasGlobal = Number(
      rendimientoRes.value.reduce((acc, s) => acc + s.totalVentas, 0).toFixed(2),
    );
    const totalFacturasGlobal = rendimientoRes.value.reduce((acc, s) => acc + s.totalFacturas, 0);

    const sucursales: ItemRankingSucursalMcp[] = limitadas.map((s, idx) => ({
      posicion: idx + 1,
      sucursalId: s.sucursalId,
      nombreSucursal: s.nombreSucursal,
      totalVentas: s.totalVentas,
      totalFacturas: s.totalFacturas,
      ticketPromedio: s.ticketPromedio,
      ...(puedeVerFinanzas ? { gananciaNeta: s.gananciaNeta } : {}),
    }));

    return Result.ok({
      orden: args.orden,
      rango: { desde: desdeStr, hasta: hastaStr, etiqueta },
      puedeVerFinanzas,
      totalVentasGlobal,
      totalFacturasGlobal,
      sucursales,
    });
  },

  formateador: (res: ResultadoRankingSucursalesMcp): string => {
    const tituloOrden =
      res.orden === 'peor' ? 'Sucursales con Menores Ventas' : 'Ranking de Mejores Sucursales';

    const lineas = [
      `### 🏆 ${tituloOrden} (${res.rango.etiqueta})\n`,
      `- **Rango:** ${res.rango.desde ?? 'Histórico'} al ${res.rango.hasta ?? 'Presente'}`,
      `- **Total ventas consolidadas:** $${res.totalVentasGlobal.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`,
      `- **Total facturas emitidas:** ${res.totalFacturasGlobal}`,
      '',
    ];

    if (res.sucursales.length === 0) {
      lineas.push('No se encontraron registros de rendimiento de sucursales en el período indicado.');
      return lineas.join('\n');
    }

    for (const s of res.sucursales) {
      lineas.push(
        `- **#${s.posicion} ${s.nombreSucursal}** (ID: \`${s.sucursalId}\`)`,
        `  - **Ventas:** $${s.totalVentas.toLocaleString('es-CO', { minimumFractionDigits: 2 })} | **Facturas:** ${s.totalFacturas}`,
        `  - **Ticket promedio:** $${s.ticketPromedio.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`,
        ...(res.puedeVerFinanzas && s.gananciaNeta !== undefined
          ? [`  - **Ganancia neta:** $${s.gananciaNeta.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`]
          : []),
        '',
      );
    }

    return lineas.join('\n');
  },

  estructurador: (res: ResultadoRankingSucursalesMcp): McpStructuredData => {
    const columnas: McpStructuredData['columnas'] = [
      { key: 'posicion', label: '#', format: 'numero', align: 'center' },
      { key: 'nombreSucursal', label: 'Sucursal', format: 'texto' },
      { key: 'totalVentas', label: 'Ventas', format: 'moneda', align: 'right' },
      { key: 'totalFacturas', label: 'Facturas', format: 'numero', align: 'right' },
      { key: 'ticketPromedio', label: 'Ticket promedio', format: 'moneda', align: 'right' },
    ];

    if (res.puedeVerFinanzas) {
      columnas.push({
        key: 'gananciaNeta',
        label: 'Ganancia neta',
        format: 'moneda',
        align: 'right',
        esFinanciero: true,
      });
    }

    return {
      tipo: 'ranking',
      titulo:
        res.orden === 'peor'
          ? 'Sucursales con menores ventas'
          : 'Ranking de rendimiento por sucursal',
      resumen: `${res.sucursales.length} sucursal(es) analizada(s) en ${res.rango.etiqueta}.`,
      metricas: [
        { key: 'totalVentasGlobal', label: 'Ventas totales', valor: res.totalVentasGlobal, format: 'moneda' },
        { key: 'totalFacturasGlobal', label: 'Total facturas', valor: res.totalFacturasGlobal, format: 'numero' },
      ],
      columnas,
      filas: res.sucursales.map((s) => ({
        posicion: s.posicion,
        sucursalId: s.sucursalId,
        nombreSucursal: s.nombreSucursal,
        totalVentas: s.totalVentas,
        totalFacturas: s.totalFacturas,
        ticketPromedio: s.ticketPromedio,
        ...(res.puedeVerFinanzas && s.gananciaNeta !== undefined
          ? { gananciaNeta: s.gananciaNeta }
          : {}),
      })),
      metadatos: {
        rango: res.rango,
        orden: res.orden,
        totalRegistros: res.sucursales.length,
      },
    };
  },
};
