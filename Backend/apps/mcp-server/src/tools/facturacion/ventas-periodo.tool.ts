import { z } from 'zod';
import { DomainError, Result } from '@inventa/shared-kernel';
import { PERMISSIONS, TOOL_NAMES, ventasPeriodoMcpSchema, type VentasPeriodoMcpDTO } from '@inventa/contracts';
import { FechaBogotaUtils } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';

export interface ResumenVentasPeriodoMcp {
  periodo: string;
  sucursalId: number | 'todas';
  rangoFechas: {
    desde?: string;
    hasta?: string;
  };
  totalFacturas: number;
  ingresosTotales: number;
  ticketPromedio: number;
  /** Solo visible si el usuario tiene PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS (RF-SA-I3) */
  datosFinancierosSensibles?: {
    costoTotal: number;
    gananciaNeta: number;
    margenPorcentaje: number;
  };
}

/**
 * Tool MCP: 'ventas-periodo' (RF-MCP-B1).
 *
 * Consulta ventas, ingresos brutos y transacciones emitidas en un rango temporal.
 * Respeta el principio de mínimo privilegio (RF-SA-I3): oculta costos y márgenes de ganancia
 * a menos que el usuario posea explícitamente el permiso `mcp:herramientas-financieras`.
 */
export const ventasPeriodoTool: DefinicionToolMcp<VentasPeriodoMcpDTO, ResumenVentasPeriodoMcp> = {
  name: TOOL_NAMES.VENTAS_PERIODO,
  description:
    'Consulta el balance comercial, volumen de ingresos y total de facturas emitidas en un período (hoy, ayer, semana, mes, año, últimos N días o personalizado).',
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: ventasPeriodoMcpSchema,

  handler: async (
    args: VentasPeriodoMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResumenVentasPeriodoMcp, DomainError>> => {
    const sucursalId = args.sucursalId ?? (sessionContext.esGlobal ? undefined : sessionContext.sucursalId ?? undefined);
    const rangoResult = FechaBogotaUtils.resolverRangoFlexible({
      periodo: args.periodo,
      ultimosDias: args.ultimosDias,
      fechaInicio: args.fechaInicio,
      fechaFin: args.fechaFin,
    });

    if (rangoResult.isFailure) {
      return Result.fail(rangoResult.error);
    }

    const { desde, hasta, desdeStr, hastaStr, etiqueta } = rangoResult.value;

    const resultado = await container.administracion.consultarMetricasGanancias.execute({
      usuarioId: sessionContext.usuarioId,
      sucursalId,
      desde,
      hasta,
    });

    if (resultado.isFailure) {
      return Result.fail(resultado.error);
    }

    const metricas = resultado.value;
    const puedeVerFinanzas = sessionContext.permisos.includes(PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS);

    const resumen: ResumenVentasPeriodoMcp = {
      periodo: args.periodo || etiqueta,
      sucursalId: sucursalId ?? 'todas',
      rangoFechas: {
        desde: desdeStr,
        hasta: hastaStr,
      },
      totalFacturas: metricas.totalFacturas,
      ingresosTotales: metricas.ingresosTotales,
      ticketPromedio: metricas.ticketPromedio,
      ...(puedeVerFinanzas
        ? {
            datosFinancierosSensibles: {
              costoTotal: metricas.costoTotal,
              gananciaNeta: metricas.gananciaNeta,
              margenPorcentaje: metricas.margenPorcentaje,
            },
          }
        : {}),
    };

    return Result.ok(resumen);
  },

  formateador: (resumen: ResumenVentasPeriodoMcp): string => {
    const lineas = [
      `### 📊 Resumen de Ventas e Ingresos (${resumen.periodo.toUpperCase()})\n`,
      `- **Sede:** ${resumen.sucursalId === 'todas' ? 'Consolidado Global (Todas las sedes)' : `Sucursal #${resumen.sucursalId}`}`,
      `- **Rango de Fechas:** ${resumen.rangoFechas.desde ?? 'Histórico'} al ${resumen.rangoFechas.hasta ?? 'Presente'}`,
      `- **Facturas Emitidas:** ${resumen.totalFacturas} comprobantes`,
      `- **Ingresos Totales:** $${resumen.ingresosTotales.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`,
      `- **Ticket Promedio:** $${resumen.ticketPromedio.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`,
    ];

    if (resumen.datosFinancierosSensibles) {
      const f = resumen.datosFinancierosSensibles;
      lineas.push(
        '',
        '#### 🔒 Desglose Financiero Corporativo (Autorizado):',
        `- **Costo Total Mercancía:** $${f.costoTotal.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`,
        `- **Ganancia Neta:** $${f.gananciaNeta.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`,
        `- **Margen de Utilidad:** ${f.margenPorcentaje.toFixed(2)}%`,
      );
    }

    return lineas.join('\n');
  },
};
