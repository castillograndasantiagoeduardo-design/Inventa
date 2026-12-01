import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  devolucionesAnulacionesMcpSchema,
  type DevolucionesAnulacionesMcpDTO,
} from '@inventa/contracts';
import { FechaBogotaUtils } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData } from '../../presenters/index.ts';
import { resolverSucursal } from '../../resolvers/index.ts';

export interface ItemEventoDevolucionAnulacionMcp {
  id: string;
  categoria: 'devolucion' | 'anulada';
  consecutivoFactura: number;
  sucursalId: number;
  sucursalNombre: string;
  detalle: string;
  monto: number;
  fecha: string;
}

export interface ResultadoDevolucionesAnulacionesMcp {
  tipoFiltro: 'ambos' | 'devoluciones' | 'anuladas';
  sucursalConsultada: { id: number | 'todas'; nombre: string };
  rango: {
    desde: string;
    hasta: string;
    etiqueta: string;
  };
  totalDevoluciones: number;
  montoTotalDevoluciones: number;
  totalAnuladas: number;
  montoTotalAnuladas: number;
  eventos: ItemEventoDevolucionAnulacionMcp[];
}

/**
 * Tool MCP: 'devoluciones-anulaciones' (E10).
 *
 * Consulta el resumen y detalle de devoluciones de venta y facturas anuladas dentro de un rango
 * de fechas flexible, tanto de forma global como acotado a una sucursal (por nombre o ID).
 * Delega a `ConsultarDevolucionesAnulacionesUseCase` respetando RNF-ADM-04.
 */
export const devolucionesAnulacionesTool: DefinicionToolMcp<
  DevolucionesAnulacionesMcpDTO,
  ResultadoDevolucionesAnulacionesMcp
> = {
  name: TOOL_NAMES.DEVOLUCIONES_ANULACIONES,
  description:
    'Consulta las devoluciones de productos vendidos y las facturas anuladas en un rango de fechas (hoy, ayer, semana, mes, últimos N días o personalizado), ' +
    'a nivel global o por sucursal (por nombre o ID).',
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: devolucionesAnulacionesMcpSchema,

  handler: async (
    args: DevolucionesAnulacionesMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResultadoDevolucionesAnulacionesMcp, DomainError>> => {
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

    const consultaRes = await container.administracion.consultarDevolucionesAnulaciones.execute({
      usuarioId: sessionContext.usuarioId,
      sucursalId: sucursalResuelta?.id,
      desde,
      hasta,
      limite: args.limite,
    });

    if (consultaRes.isFailure) {
      return Result.fail(consultaRes.error);
    }

    const datos = consultaRes.value;
    const eventos: ItemEventoDevolucionAnulacionMcp[] = [];

    if (args.tipo === 'ambos' || args.tipo === 'devoluciones') {
      for (const d of datos.devoluciones) {
        const descProd = d.productoNombre ? `${d.cantidad}x ${d.productoNombre}` : `${d.cantidad} ud(s)`;
        eventos.push({
          id: d.id,
          categoria: 'devolucion',
          consecutivoFactura: d.consecutivoFactura,
          sucursalId: d.sucursalId,
          sucursalNombre: d.sucursalNombre ?? sucursalResuelta?.nombre ?? `Sucursal #${d.sucursalId}`,
          detalle: `${descProd} — ${d.motivo}${d.reingresaStock ? ' (reingresó a stock)' : ''}`,
          monto: d.montoReembolso,
          fecha: d.fecha,
        });
      }
    }

    if (args.tipo === 'ambos' || args.tipo === 'anuladas') {
      for (const a of datos.anuladas) {
        eventos.push({
          id: a.id,
          categoria: 'anulada',
          consecutivoFactura: a.consecutivo,
          sucursalId: a.sucursalId,
          sucursalNombre: a.sucursalNombre ?? sucursalResuelta?.nombre ?? `Sucursal #${a.sucursalId}`,
          detalle: 'Factura anulada completa',
          monto: a.total,
          fecha: a.fecha,
        });
      }
    }

    eventos.sort((x, y) => y.fecha.localeCompare(x.fecha));

    return Result.ok({
      tipoFiltro: args.tipo,
      sucursalConsultada: sucursalResuelta ?? { id: 'todas', nombre: 'Todas las sucursales' },
      rango: { desde: desdeStr, hasta: hastaStr, etiqueta },
      totalDevoluciones: datos.totalDevoluciones,
      montoTotalDevoluciones: datos.montoTotalDevoluciones,
      totalAnuladas: datos.totalAnuladas,
      montoTotalAnuladas: datos.montoTotalAnuladas,
      eventos: eventos.slice(0, args.limite),
    });
  },

  formateador: (res: ResultadoDevolucionesAnulacionesMcp): string => {
    const lineas = [
      `### ↩️ Devoluciones y Anulaciones — ${res.sucursalConsultada.nombre}\n`,
      `- **Período:** ${res.rango.etiqueta} (${res.rango.desde} al ${res.rango.hasta})`,
      `- **Devoluciones de venta:** ${res.totalDevoluciones} ($${res.montoTotalDevoluciones.toLocaleString('es-CO', { minimumFractionDigits: 2 })})`,
      `- **Facturas anuladas:** ${res.totalAnuladas} ($${res.montoTotalAnuladas.toLocaleString('es-CO', { minimumFractionDigits: 2 })})`,
      '',
    ];

    if (res.eventos.length === 0) {
      lineas.push('✅ No se registraron devoluciones ni facturas anuladas en el período consultado.');
      return lineas.join('\n');
    }

    for (const ev of res.eventos) {
      const etiqueta = ev.categoria === 'devolucion' ? '🟡 DEVOLUCIÓN' : '🔴 FACTURA ANULADA';
      lineas.push(
        `- **${etiqueta}** · Factura \`#${ev.consecutivoFactura}\` — ${ev.sucursalNombre}`,
        `  - **Detalle:** ${ev.detalle}`,
        `  - **Monto:** $${ev.monto.toLocaleString('es-CO', { minimumFractionDigits: 2 })} | **Fecha:** ${ev.fecha}`,
        '',
      );
    }

    return lineas.join('\n');
  },

  estructurador: (res: ResultadoDevolucionesAnulacionesMcp): McpStructuredData => ({
    tipo: 'tabla',
    titulo: `Devoluciones y anulaciones — ${res.sucursalConsultada.nombre}`,
    resumen: `${res.totalDevoluciones} devolución(es) y ${res.totalAnuladas} factura(s) anulada(s) en ${res.rango.etiqueta}.`,
    metricas: [
      { key: 'totalDevoluciones', label: 'Devoluciones', valor: res.totalDevoluciones, format: 'numero' },
      { key: 'montoTotalDevoluciones', label: 'Monto devuelto', valor: res.montoTotalDevoluciones, format: 'moneda' },
      { key: 'totalAnuladas', label: 'Facturas anuladas', valor: res.totalAnuladas, format: 'numero' },
      { key: 'montoTotalAnuladas', label: 'Monto anulado', valor: res.montoTotalAnuladas, format: 'moneda' },
    ],
    columnas: [
      { key: 'tipoEvento', label: 'Tipo', format: 'estado', align: 'center' },
      { key: 'consecutivoFactura', label: 'Factura #', format: 'codigo', align: 'center' },
      { key: 'sucursalNombre', label: 'Sucursal', format: 'texto' },
      { key: 'detalle', label: 'Detalle / Motivo', format: 'texto' },
      { key: 'monto', label: 'Monto', format: 'moneda', align: 'right' },
      { key: 'fecha', label: 'Fecha', format: 'fecha' },
    ],
    filas: res.eventos.map((ev) => ({
      tipoEvento: ev.categoria === 'devolucion' ? 'Devolución' : 'Anulada',
      consecutivoFactura: `#${ev.consecutivoFactura}`,
      sucursalNombre: ev.sucursalNombre,
      detalle: ev.detalle,
      monto: ev.monto,
      fecha: ev.fecha,
    })),
    metadatos: {
      sucursalResuelta: res.sucursalConsultada,
      rango: res.rango,
      totalRegistros: res.eventos.length,
      filtrosAplicados: { tipo: res.tipoFiltro },
    },
  }),
};
