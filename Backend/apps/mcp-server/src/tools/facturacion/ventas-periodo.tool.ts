import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  ventasPeriodoMcpSchema,
  type VentasPeriodoMcpDTO,
} from '@inventa/contracts';
import { FechaBogotaUtils } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData, McpStructuredMetricItem } from '../../presenters/index.ts';
import { resolverSucursal } from '../../resolvers/index.ts';

export interface DesgloseVentasSucursalMcp {
  sucursalId: number;
  nombreSucursal: string;
  totalVentas: number;
  totalFacturas: number;
  ticketPromedio: number;
  /** Solo presente con PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS */
  gananciaNeta?: number;
}

export interface DesgloseVentasMetodoPagoMcp {
  medioPago: string;
  etiquetaMedioPago: string;
  monto: number;
  cantidadTransacciones: number;
  porcentaje: number;
}

export interface ResumenVentasPeriodoMcp {
  periodo: string;
  etiquetaRango: string;
  desglose: 'ninguno' | 'sucursal' | 'metodo-pago';
  sucursalId: number | 'todas';
  sucursalNombre: string;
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
  porSucursal?: DesgloseVentasSucursalMcp[];
  porMetodoPago?: DesgloseVentasMetodoPagoMcp[];
}

function formatearNombreMetodoPago(medioPago: string): string {
  const mapa: Record<string, string> = {
    efectivo: 'Efectivo',
    tarjeta: 'Tarjeta',
    transferencia: 'Transferencia',
    credito_corporativo: 'Crédito corporativo',
  };
  return mapa[medioPago] ?? medioPago;
}

/**
 * Tool MCP: 'ventas-periodo' (RF-MCP-B1, E1, E9).
 *
 * Consulta ventas, ingresos netos, ticket promedio y cantidad de facturas en un rango flexible,
 * con soporte de `desglose` opcional:
 * - `'ninguno'`: total consolidado (o de la sede filtrada).
 * - `'sucursal'` (E1): total y desglose de ventas por cada sucursal.
 * - `'metodo-pago'` (E9): total y desglose por método de pago (efectivo, tarjeta, transferencia, crédito).
 *
 * Respeta el principio de mínimo privilegio (RF-SA-I3): oculta costos y ganancias a menos que
 * el usuario posea explícitamente `mcp:herramientas-financieras`.
 */
export const ventasPeriodoTool: DefinicionToolMcp<VentasPeriodoMcpDTO, ResumenVentasPeriodoMcp> = {
  name: TOOL_NAMES.VENTAS_PERIODO,
  description:
    'Consulta cuánto se vendió hoy o en cualquier rango de fechas (ayer, semana, mes, año, últimos N días o personalizado), ' +
    "con opción de desglose por sucursal (desglose='sucursal', E1) o por método de pago (desglose='metodo-pago', E9).",
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: ventasPeriodoMcpSchema,

  handler: async (
    args: VentasPeriodoMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResumenVentasPeriodoMcp, DomainError>> => {
    const criterioSucursal = args.sucursal ?? args.sucursalId;
    let sucursalId: number | undefined;
    let sucursalNombre = 'Consolidado Global (Todas las sedes)';

    if (criterioSucursal !== undefined) {
      const sucRes = await resolverSucursal(criterioSucursal, container, sessionContext);
      if (sucRes.isFailure) return Result.fail(sucRes.error);
      sucursalId = sucRes.value.id;
      sucursalNombre = sucRes.value.nombre;
    } else if (!sessionContext.esGlobal && sessionContext.sucursalId !== null) {
      const permitidas = sessionContext.sucursalesPermitidas ?? [sessionContext.sucursalId];
      if (permitidas.length === 1) {
        sucursalId = permitidas[0];
        const sucRes = await resolverSucursal(sucursalId, container, sessionContext);
        sucursalNombre = sucRes.isSuccess ? sucRes.value.nombre : `Sucursal #${sucursalId}`;
      }
    }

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
    const desglose = args.desglose ?? 'ninguno';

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
    const puedeVerFinanzas = sessionContext.permisos.includes(
      PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS,
    );

    let porSucursal: DesgloseVentasSucursalMcp[] | undefined;
    let porMetodoPago: DesgloseVentasMetodoPagoMcp[] | undefined;

    if (desglose === 'sucursal') {
      const sedesRes = await container.administracion.consultarRendimientoSucursales.execute({
        usuarioId: sessionContext.usuarioId,
        sucursalIds: sucursalId !== undefined ? [sucursalId] : undefined,
        desde,
        hasta,
      });

      if (sedesRes.isFailure) {
        return Result.fail(sedesRes.error);
      }

      porSucursal = sedesRes.value.map((s) => ({
        sucursalId: s.sucursalId,
        nombreSucursal: s.nombreSucursal,
        totalVentas: s.totalVentas,
        totalFacturas: s.totalFacturas,
        ticketPromedio: s.ticketPromedio,
        ...(puedeVerFinanzas ? { gananciaNeta: s.gananciaNeta } : {}),
      }));
    } else if (desglose === 'metodo-pago') {
      const metodosRes = await container.administracion.consultarVentasPorMetodoPago.execute({
        usuarioId: sessionContext.usuarioId,
        sucursalId,
        desde,
        hasta,
      });

      if (metodosRes.isFailure) {
        return Result.fail(metodosRes.error);
      }

      porMetodoPago = metodosRes.value.map((m) => ({
        medioPago: m.medioPago,
        etiquetaMedioPago: formatearNombreMetodoPago(m.medioPago),
        monto: m.monto,
        cantidadTransacciones: m.cantidadTransacciones,
        porcentaje: m.porcentaje,
      }));
    }

    const resumen: ResumenVentasPeriodoMcp = {
      periodo: args.periodo || etiqueta,
      etiquetaRango: etiqueta,
      desglose,
      sucursalId: sucursalId ?? 'todas',
      sucursalNombre,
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
      ...(porSucursal ? { porSucursal } : {}),
      ...(porMetodoPago ? { porMetodoPago } : {}),
    };

    return Result.ok(resumen);
  },

  formateador: (resumen: ResumenVentasPeriodoMcp): string => {
    const lineas = [
      `### 📊 Resumen de Ventas e Ingresos (${resumen.periodo.toUpperCase()})\n`,
      `- **Sede:** ${resumen.sucursalId === 'todas' ? 'Consolidado Global (Todas las sedes)' : `${resumen.sucursalNombre} (ID: ${resumen.sucursalId})`}`,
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

    if (resumen.porSucursal) {
      lineas.push('', '#### 🏢 Desglose de Ventas por Sucursal:');
      if (resumen.porSucursal.length === 0) {
        lineas.push('No se registraron sucursales con movimientos en el período.');
      } else {
        for (const s of resumen.porSucursal) {
          lineas.push(
            `- **${s.nombreSucursal}** (ID: \`${s.sucursalId}\`): $${s.totalVentas.toLocaleString('es-CO', { minimumFractionDigits: 2 })} (${s.totalFacturas} facturas | Ticket prom.: $${s.ticketPromedio.toLocaleString('es-CO', { minimumFractionDigits: 2 })})${s.gananciaNeta !== undefined ? ` | Ganancia: $${s.gananciaNeta.toLocaleString('es-CO', { minimumFractionDigits: 2 })}` : ''}`,
          );
        }
      }
    }

    if (resumen.porMetodoPago) {
      lineas.push('', '#### 💳 Desglose por Método de Pago:');
      if (resumen.porMetodoPago.length === 0) {
        lineas.push('No se registraron pagos emitidos en el período.');
      } else {
        for (const m of resumen.porMetodoPago) {
          lineas.push(
            `- **${m.etiquetaMedioPago}:** $${m.monto.toLocaleString('es-CO', { minimumFractionDigits: 2 })} (${m.porcentaje.toFixed(1)}% · ${m.cantidadTransacciones} transacciones)`,
          );
        }
      }
    }

    return lineas.join('\n');
  },

  estructurador: (resumen: ResumenVentasPeriodoMcp): McpStructuredData => {
    const metricas: McpStructuredMetricItem[] = [
      { key: 'ingresosTotales', label: 'Ingresos totales', valor: resumen.ingresosTotales, format: 'moneda' },
      { key: 'totalFacturas', label: 'Facturas emitidas', valor: resumen.totalFacturas, format: 'numero' },
      { key: 'ticketPromedio', label: 'Ticket promedio', valor: resumen.ticketPromedio, format: 'moneda' },
    ];

    if (resumen.datosFinancierosSensibles) {
      metricas.push(
        {
          key: 'costoTotal',
          label: 'Costo mercancía',
          valor: resumen.datosFinancierosSensibles.costoTotal,
          format: 'moneda',
          esFinanciero: true,
        },
        {
          key: 'gananciaNeta',
          label: 'Ganancia neta',
          valor: resumen.datosFinancierosSensibles.gananciaNeta,
          format: 'moneda',
          esFinanciero: true,
        },
        {
          key: 'margenPorcentaje',
          label: 'Margen',
          valor: resumen.datosFinancierosSensibles.margenPorcentaje,
          format: 'porcentaje',
          esFinanciero: true,
        },
      );
    }

    const sucursalResuelta = {
      id: resumen.sucursalId,
      nombre: resumen.sucursalNombre,
    };

    const rango = {
      desde: resumen.rangoFechas.desde,
      hasta: resumen.rangoFechas.hasta,
      etiqueta: resumen.etiquetaRango,
    };

    if (resumen.desglose === 'sucursal' && resumen.porSucursal) {
      const columnas: McpStructuredData['columnas'] = [
        { key: 'nombreSucursal', label: 'Sucursal', format: 'texto' },
        { key: 'totalVentas', label: 'Ventas', format: 'moneda', align: 'right' },
        { key: 'totalFacturas', label: 'Facturas', format: 'numero', align: 'right' },
        { key: 'ticketPromedio', label: 'Ticket promedio', format: 'moneda', align: 'right' },
      ];
      if (resumen.datosFinancierosSensibles) {
        columnas.push({
          key: 'gananciaNeta',
          label: 'Ganancia neta',
          format: 'moneda',
          align: 'right',
          esFinanciero: true,
        });
      }

      return {
        tipo: 'tabla',
        titulo: `Ventas totales y por sucursal (${resumen.etiquetaRango})`,
        resumen: `${resumen.totalFacturas} factura(s) · $${resumen.ingresosTotales.toLocaleString('es-CO')} en ${resumen.porSucursal.length} sucursal(es).`,
        metricas,
        columnas,
        filas: resumen.porSucursal.map((s) => ({
          sucursalId: s.sucursalId,
          nombreSucursal: s.nombreSucursal,
          totalVentas: s.totalVentas,
          totalFacturas: s.totalFacturas,
          ticketPromedio: s.ticketPromedio,
          ...(s.gananciaNeta !== undefined ? { gananciaNeta: s.gananciaNeta } : {}),
        })),
        metadatos: {
          sucursalResuelta,
          rango,
          totalRegistros: resumen.porSucursal.length,
          filtrosAplicados: { desglose: 'sucursal' },
        },
      };
    }

    if (resumen.desglose === 'metodo-pago' && resumen.porMetodoPago) {
      return {
        tipo: 'tabla',
        titulo: `Ventas por método de pago — ${resumen.sucursalNombre}`,
        resumen: `${resumen.porMetodoPago.length} método(s) de pago con movimiento en ${resumen.etiquetaRango}.`,
        metricas,
        columnas: [
          { key: 'etiquetaMedioPago', label: 'Método de pago', format: 'texto' },
          { key: 'monto', label: 'Monto neto', format: 'moneda', align: 'right' },
          { key: 'cantidadTransacciones', label: 'Transacciones', format: 'numero', align: 'right' },
          { key: 'porcentaje', label: 'Participación', format: 'porcentaje', align: 'right' },
        ],
        filas: resumen.porMetodoPago.map((m) => ({
          medioPago: m.medioPago,
          etiquetaMedioPago: m.etiquetaMedioPago,
          monto: m.monto,
          cantidadTransacciones: m.cantidadTransacciones,
          porcentaje: m.porcentaje,
        })),
        metadatos: {
          sucursalResuelta,
          rango,
          totalRegistros: resumen.porMetodoPago.length,
          filtrosAplicados: { desglose: 'metodo-pago' },
        },
      };
    }

    return {
      tipo: 'metricas',
      titulo: `Resumen de ventas (${resumen.etiquetaRango})`,
      resumen: `Sede: ${resumen.sucursalNombre} · ${resumen.totalFacturas} factura(s) emitida(s).`,
      metricas,
      metadatos: {
        sucursalResuelta,
        rango,
        filtrosAplicados: { desglose: 'ninguno' },
      },
    };
  },
};
