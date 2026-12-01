import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  rankingVendedoresMcpSchema,
  type RankingVendedoresMcpDTO,
} from '@inventa/contracts';
import { FechaBogotaUtils } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData } from '../../presenters/index.ts';
import { resolverSucursal } from '../../resolvers/index.ts';

export interface ItemVendedorRankingMcp {
  posicion: number;
  usuarioId: string;
  nombre: string;
  email: string;
  sucursalId: number;
  sucursalNombre: string;
  totalFacturas: number;
  totalVentas: number;
  ticketPromedio: number;
}

export interface ResultadoRankingVendedoresMcp {
  sucursalConsultada: { id: number | 'todas'; nombre: string };
  rango: {
    desde: string;
    hasta: string;
    etiqueta: string;
  };
  totalVendedores: number;
  mejorVendedor?: {
    nombre: string;
    totalVentas: number;
    totalFacturas: number;
  };
  vendedores: ItemVendedorRankingMcp[];
}

/**
 * Tool MCP: 'ranking-vendedores' (E7).
 *
 * Obtiene el mejor vendedor o cajero (y el ranking completo) de una sucursal (por nombre o ID)
 * o a nivel global en un rango de fechas flexible.
 * Delega a `ConsultarRankingVendedoresUseCase` respetando RNF-ADM-04.
 */
export const rankingVendedoresTool: DefinicionToolMcp<
  RankingVendedoresMcpDTO,
  ResultadoRankingVendedoresMcp
> = {
  name: TOOL_NAMES.RANKING_VENDEDORES,
  description:
    'Consulta el mejor vendedor o cajero y el ranking de personal por volumen de ventas netas, cantidad de facturas y ticket promedio, ' +
    'en una sucursal específica (por nombre o ID) o a nivel global dentro de un rango de fechas flexible.',
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: rankingVendedoresMcpSchema,

  handler: async (
    args: RankingVendedoresMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResultadoRankingVendedoresMcp, DomainError>> => {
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

    const rankingRes = await container.administracion.consultarRankingVendedores.execute({
      usuarioId: sessionContext.usuarioId,
      sucursalId: sucursalResuelta?.id,
      desde,
      hasta,
      limite: args.limite,
    });

    if (rankingRes.isFailure) {
      return Result.fail(rankingRes.error);
    }

    const vendedores: ItemVendedorRankingMcp[] = rankingRes.value.map((v, idx) => ({
      posicion: idx + 1,
      usuarioId: v.usuarioId,
      nombre: v.nombre,
      email: v.email,
      sucursalId: v.sucursalId,
      sucursalNombre: v.sucursalNombre ?? sucursalResuelta?.nombre ?? `Sucursal #${v.sucursalId}`,
      totalFacturas: v.totalFacturas,
      totalVentas: v.totalVentas,
      ticketPromedio: v.ticketPromedio,
    }));

    const primero = vendedores[0];

    return Result.ok({
      sucursalConsultada: sucursalResuelta ?? { id: 'todas', nombre: 'Todas las sucursales' },
      rango: { desde: desdeStr, hasta: hastaStr, etiqueta },
      totalVendedores: vendedores.length,
      ...(primero
        ? {
            mejorVendedor: {
              nombre: primero.nombre,
              totalVentas: primero.totalVentas,
              totalFacturas: primero.totalFacturas,
            },
          }
        : {}),
      vendedores,
    });
  },

  formateador: (res: ResultadoRankingVendedoresMcp): string => {
    const lineas = [
      `### 🥇 Ranking de Vendedores y Cajeros — ${res.sucursalConsultada.nombre}\n`,
      `- **Período:** ${res.rango.etiqueta} (${res.rango.desde} al ${res.rango.hasta})`,
      `- **Vendedores con ventas:** ${res.totalVendedores}`,
      ...(res.mejorVendedor
        ? [
            `- **Mejor desempeño:** **${res.mejorVendedor.nombre}** ($${res.mejorVendedor.totalVentas.toLocaleString('es-CO', { minimumFractionDigits: 2 })} en ${res.mejorVendedor.totalFacturas} facturas)`,
          ]
        : []),
      '',
    ];

    if (res.vendedores.length === 0) {
      lineas.push('No se encontraron ventas registradas por cajeros o vendedores en este período.');
      return lineas.join('\n');
    }

    for (const v of res.vendedores) {
      lineas.push(
        `- **#${v.posicion} ${v.nombre}** (${v.email}) — ${v.sucursalNombre}`,
        `  - **Ventas netas:** $${v.totalVentas.toLocaleString('es-CO', { minimumFractionDigits: 2 })} | **Facturas:** ${v.totalFacturas} | **Ticket promedio:** $${v.ticketPromedio.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`,
        '',
      );
    }

    return lineas.join('\n');
  },

  estructurador: (res: ResultadoRankingVendedoresMcp): McpStructuredData => ({
    tipo: 'ranking',
    titulo: `Ranking de vendedores — ${res.sucursalConsultada.nombre}`,
    resumen: res.mejorVendedor
      ? `Líder: ${res.mejorVendedor.nombre} con $${res.mejorVendedor.totalVentas.toLocaleString('es-CO')} (${res.rango.etiqueta}).`
      : `Sin ventas registradas en ${res.rango.etiqueta}.`,
    metricas: [
      { key: 'totalVendedores', label: 'Vendedores activos', valor: res.totalVendedores, format: 'numero' },
      ...(res.mejorVendedor
        ? [
            {
              key: 'mejorVendedorVentas',
              label: `Líder (${res.mejorVendedor.nombre})`,
              valor: res.mejorVendedor.totalVentas,
              format: 'moneda' as const,
            },
          ]
        : []),
    ],
    columnas: [
      { key: 'posicion', label: '#', format: 'numero', align: 'center' },
      { key: 'nombre', label: 'Vendedor / Cajero', format: 'texto' },
      { key: 'sucursalNombre', label: 'Sucursal', format: 'texto' },
      { key: 'totalFacturas', label: 'Facturas', format: 'numero', align: 'right' },
      { key: 'totalVentas', label: 'Ventas netas', format: 'moneda', align: 'right' },
      { key: 'ticketPromedio', label: 'Ticket promedio', format: 'moneda', align: 'right' },
    ],
    filas: res.vendedores.map((v) => ({
      posicion: v.posicion,
      nombre: v.nombre,
      email: v.email,
      sucursalNombre: v.sucursalNombre,
      totalFacturas: v.totalFacturas,
      totalVentas: v.totalVentas,
      ticketPromedio: v.ticketPromedio,
    })),
    metadatos: {
      sucursalResuelta: res.sucursalConsultada,
      rango: res.rango,
      orden: 'mayor_venta',
      totalRegistros: res.totalVendedores,
    },
  }),
};
