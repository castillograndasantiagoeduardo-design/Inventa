import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  compararSucursalesMcpSchema,
  type CompararSucursalesMcpDTO,
} from '@inventa/contracts';
import { FechaBogotaUtils } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData, McpStructuredMetricItem } from '../../presenters/index.ts';
import { resolverSucursal } from '../../resolvers/index.ts';

export interface SedeComparadaMcp {
  sucursalId: number;
  nombreSucursal: string;
  totalVentas: number;
  totalFacturas: number;
  ticketPromedio: number;
  /** Solo presente con PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS */
  gananciaNeta?: number;
  personalTotal: number;
  personalActivo: number;
  personalInactivo: number;
  alertasStockBajo: number;
  productosAgotados: number;
}

export interface ResultadoCompararSucursalesMcp {
  rango: {
    desde: string;
    hasta: string;
    etiqueta: string;
  };
  puedeVerFinanzas: boolean;
  sucursalA: SedeComparadaMcp;
  sucursalB: SedeComparadaMcp;
  diferencias: {
    diferenciaVentas: number;
    diferenciaFacturas: number;
    diferenciaTicketPromedio: number;
    diferenciaPersonalActivo: number;
    diferenciaAlertasStock: number;
  };
}

/**
 * Tool MCP: 'comparar-sucursales' (E8).
 *
 * Compara dos sucursales lado a lado en ventas, ticket promedio, personal (activo e inactivo)
 * y alertas de stock bajo / agotados usando el caso de uso compositor `CompararSucursalesUseCase`.
 * Resuelve ambas sedes por nombre o ID y valida alcance (RNF-ADM-04).
 */
export const compararSucursalesTool: DefinicionToolMcp<
  CompararSucursalesMcpDTO,
  ResultadoCompararSucursalesMcp
> = {
  name: TOOL_NAMES.COMPARAR_SUCURSALES,
  description:
    'Compara dos sucursales lado a lado (por nombre o ID) en ventas, cantidad de facturas, ticket promedio, ' +
    'personal activo/inactivo y alertas de stock bajo/agotado dentro de un rango de fechas flexible.',
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: compararSucursalesMcpSchema,

  handler: async (
    args: CompararSucursalesMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResultadoCompararSucursalesMcp, DomainError>> => {
    const resA = await resolverSucursal(args.sucursalA, container, sessionContext);
    if (resA.isFailure) return Result.fail(resA.error);

    const resB = await resolverSucursal(args.sucursalB, container, sessionContext);
    if (resB.isFailure) return Result.fail(resB.error);

    const tieneFiltroTemporal = Boolean(
      args.periodo || args.ultimosDias !== undefined || args.fechaInicio || args.fechaFin,
    );

    const rangoRes = FechaBogotaUtils.resolverRangoFlexible(
      tieneFiltroTemporal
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

    const { desde, hasta, desdeStr, hastaStr, etiqueta } = rangoRes.value;

    const compRes = await container.administracion.compararSucursales.execute({
      usuarioId: sessionContext.usuarioId,
      sucursalAId: resA.value.id,
      sucursalBId: resB.value.id,
      sucursalANombre: resA.value.nombre,
      sucursalBNombre: resB.value.nombre,
      desde,
      hasta,
    });

    if (compRes.isFailure) {
      return Result.fail(compRes.error);
    }

    const puedeVerFinanzas = sessionContext.permisos.includes(
      PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS,
    );

    const mapearSede = (s: typeof compRes.value.sucursalA): SedeComparadaMcp => ({
      sucursalId: s.sucursalId,
      nombreSucursal: s.nombreSucursal,
      totalVentas: s.totalVentas,
      totalFacturas: s.totalFacturas,
      ticketPromedio: s.ticketPromedio,
      ...(puedeVerFinanzas ? { gananciaNeta: s.gananciaNeta } : {}),
      personalTotal: s.personalTotal,
      personalActivo: s.personalActivo,
      personalInactivo: s.personalInactivo,
      alertasStockBajo: s.alertasStockBajo,
      productosAgotados: s.productosAgotados,
    });

    return Result.ok({
      rango: { desde: desdeStr, hasta: hastaStr, etiqueta },
      puedeVerFinanzas,
      sucursalA: mapearSede(compRes.value.sucursalA),
      sucursalB: mapearSede(compRes.value.sucursalB),
      diferencias: compRes.value.diferencias,
    });
  },

  formateador: (res: ResultadoCompararSucursalesMcp): string => {
    const a = res.sucursalA;
    const b = res.sucursalB;
    const dif = res.diferencias;
    const signoVentas = dif.diferenciaVentas >= 0 ? '+' : '';

    const lineas = [
      `### ⚖️ Comparativa: ${a.nombreSucursal} vs. ${b.nombreSucursal}\n`,
      `- **Período comercial:** ${res.rango.etiqueta} (${res.rango.desde} al ${res.rango.hasta})`,
      '',
      `#### 1. ${a.nombreSucursal} (ID: \`${a.sucursalId}\`)`,
      `- **Ventas:** $${a.totalVentas.toLocaleString('es-CO', { minimumFractionDigits: 2 })} (${a.totalFacturas} facturas | Ticket prom.: $${a.ticketPromedio.toLocaleString('es-CO', { minimumFractionDigits: 2 })})`,
      ...(res.puedeVerFinanzas && a.gananciaNeta !== undefined
        ? [`- **Ganancia neta:** $${a.gananciaNeta.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`]
        : []),
      `- **Personal:** ${a.personalTotal} total (${a.personalActivo} activos / ${a.personalInactivo} inactivos)`,
      `- **Alertas de stock:** ${a.alertasStockBajo} bajo mínimo (${a.productosAgotados} agotados)`,
      '',
      `#### 2. ${b.nombreSucursal} (ID: \`${b.sucursalId}\`)`,
      `- **Ventas:** $${b.totalVentas.toLocaleString('es-CO', { minimumFractionDigits: 2 })} (${b.totalFacturas} facturas | Ticket prom.: $${b.ticketPromedio.toLocaleString('es-CO', { minimumFractionDigits: 2 })})`,
      ...(res.puedeVerFinanzas && b.gananciaNeta !== undefined
        ? [`- **Ganancia neta:** $${b.gananciaNeta.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`]
        : []),
      `- **Personal:** ${b.personalTotal} total (${b.personalActivo} activos / ${b.personalInactivo} inactivos)`,
      `- **Alertas de stock:** ${b.alertasStockBajo} bajo mínimo (${b.productosAgotados} agotados)`,
      '',
      '#### 📌 Diferencia directa (Sede 1 − Sede 2):',
      `- **Ventas:** ${signoVentas}$${dif.diferenciaVentas.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`,
      `- **Personal activo:** ${dif.diferenciaPersonalActivo >= 0 ? `+${dif.diferenciaPersonalActivo}` : dif.diferenciaPersonalActivo}`,
      `- **Alertas de stock:** ${dif.diferenciaAlertasStock >= 0 ? `+${dif.diferenciaAlertasStock}` : dif.diferenciaAlertasStock}`,
    ];

    return lineas.join('\n');
  },

  estructurador: (res: ResultadoCompararSucursalesMcp): McpStructuredData => {
    const construirMetricasSede = (s: SedeComparadaMcp): McpStructuredMetricItem[] => {
      const lista: McpStructuredMetricItem[] = [
        { key: 'totalVentas', label: 'Ventas netas', valor: s.totalVentas, format: 'moneda' },
        { key: 'totalFacturas', label: 'Facturas emitidas', valor: s.totalFacturas, format: 'numero' },
        { key: 'ticketPromedio', label: 'Ticket promedio', valor: s.ticketPromedio, format: 'moneda' },
      ];
      if (res.puedeVerFinanzas && s.gananciaNeta !== undefined) {
        lista.push({
          key: 'gananciaNeta',
          label: 'Ganancia neta',
          valor: s.gananciaNeta,
          format: 'moneda',
          esFinanciero: true,
        });
      }
      lista.push(
        {
          key: 'personalActivo',
          label: 'Personal activo',
          valor: s.personalActivo,
          format: 'numero',
          detalle: `${s.personalTotal} total (${s.personalInactivo} inactivos)`,
        },
        {
          key: 'alertasStockBajo',
          label: 'Alertas de stock',
          valor: s.alertasStockBajo,
          format: 'numero',
          detalle: `${s.productosAgotados} agotado(s)`,
        },
      );
      return lista;
    };

    const filas: Array<Record<string, unknown>> = [
      { indicador: 'Ventas netas', sedeA: res.sucursalA.totalVentas, sedeB: res.sucursalB.totalVentas },
      { indicador: 'Facturas emitidas', sedeA: res.sucursalA.totalFacturas, sedeB: res.sucursalB.totalFacturas },
      { indicador: 'Ticket promedio', sedeA: res.sucursalA.ticketPromedio, sedeB: res.sucursalB.ticketPromedio },
      ...(res.puedeVerFinanzas
        ? [{ indicador: 'Ganancia neta', sedeA: res.sucursalA.gananciaNeta ?? 0, sedeB: res.sucursalB.gananciaNeta ?? 0 }]
        : []),
      { indicador: 'Personal activo', sedeA: res.sucursalA.personalActivo, sedeB: res.sucursalB.personalActivo },
      { indicador: 'Personal inactivo', sedeA: res.sucursalA.personalInactivo, sedeB: res.sucursalB.personalInactivo },
      { indicador: 'Alertas de stock bajo', sedeA: res.sucursalA.alertasStockBajo, sedeB: res.sucursalB.alertasStockBajo },
      { indicador: 'Productos agotados', sedeA: res.sucursalA.productosAgotados, sedeB: res.sucursalB.productosAgotados },
    ];

    return {
      tipo: 'comparacion',
      titulo: `${res.sucursalA.nombreSucursal} vs. ${res.sucursalB.nombreSucursal}`,
      resumen: `Comparativa operativa en ${res.rango.etiqueta}.`,
      comparacion: {
        izquierda: {
          titulo: res.sucursalA.nombreSucursal,
          metricas: construirMetricasSede(res.sucursalA),
        },
        derecha: {
          titulo: res.sucursalB.nombreSucursal,
          metricas: construirMetricasSede(res.sucursalB),
        },
      },
      columnas: [
        { key: 'indicador', label: 'Indicador', format: 'texto' },
        { key: 'sedeA', label: res.sucursalA.nombreSucursal, format: 'numero', align: 'right' },
        { key: 'sedeB', label: res.sucursalB.nombreSucursal, format: 'numero', align: 'right' },
      ],
      filas,
      metadatos: {
        rango: res.rango,
        totalRegistros: filas.length,
        filtrosAplicados: {
          sucursalA: res.sucursalA.nombreSucursal,
          sucursalB: res.sucursalB.nombreSucursal,
        },
      },
    };
  },
};
