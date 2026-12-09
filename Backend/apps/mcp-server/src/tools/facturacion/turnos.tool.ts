import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  turnosMcpSchema,
  type TurnosMcpDTO,
} from '@inventa/contracts';
import { FechaBogotaUtils } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData } from '../../presenters/index.ts';
import { resolverSucursal } from '../../resolvers/index.ts';

export interface ItemTurnoMcp {
  id: string;
  estado: 'abierto' | 'cerrado';
  sucursalId: number;
  sucursalNombre: string;
  cajeroNombre: string;
  cajeroEmail: string;
  fechaApertura: string;
  fechaCierre: string | null;
  /** Calculado en Core (TurnoCaja.calcularDuracionMinutos); las tools no recalculan */
  duracionMinutos: number;
  duracionLegible: string;
  cantidadVentas: number;
  totalVendido: number;
  fondoInicial: number;
  fondoFinal: number | null;
  diferencia: number | null;
  tipoCierre: 'normal' | 'administrativo' | null;
}

export interface ResultadoTurnosMcp {
  tipo: 'abiertos' | 'cerrados' | 'todos';
  sucursalConsultada: { id: number | 'todas'; nombre: string };
  rango?: { desde?: string; hasta?: string; etiqueta: string };
  soloConDiferencia: boolean;
  totalTurnos: number;
  totalAbiertos: number;
  totalCerrados: number;
  totalConDiferencia: number;
  duracionPromedioMinutos: number;
  turnos: ItemTurnoMcp[];
}

const LIMITE_PAGINA_TURNOS = 100;
const MAX_PAGINAS_TURNOS = 50;

function formatearDuracion(minutos: number): string {
  const m = Math.max(0, Math.round(minutos));
  const horas = Math.floor(m / 60);
  const resto = m % 60;
  if (horas === 0) return `${resto} min`;
  return `${horas}h ${String(resto).padStart(2, '0')}m (${m} min)`;
}

/**
 * Tool MCP: 'turnos' (B9, E4, E5).
 *
 * - B9: Duración del turno por sucursal en un día dado (todas las sucursales o una específica).
 * - E4: Turnos abiertos ahora mismo y en qué sucursales (`tipo: 'abiertos'`).
 * - E5: Diferencias de caja en los cierres de turno de una sucursal o un día (`soloConDiferencia: true`).
 *
 * Consume `duracionMinutos` directamente desde `ListarTurnosAbiertosUseCase` y
 * `ConsultarHistorialTurnosUseCase` (calculado una sola vez en Core).
 */
export const turnosTool: DefinicionToolMcp<TurnosMcpDTO, ResultadoTurnosMcp> = {
  name: TOOL_NAMES.TURNOS,
  description:
    'Consulta turnos de caja abiertos en este momento (E4), historial de turnos cerrados con su duración por sucursal en una fecha o rango (B9) ' +
    'y diferencias de caja en cierres de turno (E5). Acepta filtro opcional por sucursal (nombre o ID), fecha/rango y soloConDiferencia.',
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: turnosMcpSchema,

  handler: async (
    args: TurnosMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResultadoTurnosMcp, DomainError>> => {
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

    // Resolver rango de fechas si el usuario envió fecha, periodo, ultimosDias o fechaInicio/fechaFin
    const tieneFiltroTemporal = Boolean(
      args.fecha || args.periodo || args.ultimosDias !== undefined || args.fechaInicio || args.fechaFin,
    );

    let rangoResuelto: { desde: Date; hasta: Date; desdeStr: string; hastaStr: string; etiqueta: string } | undefined;

    if (tieneFiltroTemporal) {
      const rangoRes = FechaBogotaUtils.resolverRangoFlexible({
        periodo: args.fecha ?? args.periodo,
        ultimosDias: args.ultimosDias,
        fechaInicio: args.fecha ? args.fecha : args.fechaInicio,
        fechaFin: args.fecha ? args.fecha : args.fechaFin,
      });
      if (rangoRes.isFailure) {
        return Result.fail(rangoRes.error);
      }
      rangoResuelto = {
        desde: rangoRes.value.desde,
        hasta: rangoRes.value.hasta,
        desdeStr: rangoRes.value.desdeStr,
        hastaStr: rangoRes.value.hastaStr,
        etiqueta: rangoRes.value.etiqueta,
      };
    }

    const turnos: ItemTurnoMcp[] = [];
    let totalAbiertos = 0;
    let totalCerrados = 0;

    // 1. Turnos abiertos ahora (E4 / tipo: 'abiertos' o 'todos')
    if (args.tipo === 'abiertos' || args.tipo === 'todos') {
      const abiertosRes = await container.facturacion.listarTurnosAbiertos.execute({
        usuarioId: sessionContext.usuarioId,
        sucursalId: sucursalResuelta?.id,
      });

      if (abiertosRes.isFailure) {
        return Result.fail(abiertosRes.error);
      }

      for (const t of abiertosRes.value) {
        const durMin = t.duracionMinutos ?? 0;
        totalAbiertos++;
        turnos.push({
          id: t.id,
          estado: 'abierto',
          sucursalId: t.sucursalId,
          sucursalNombre: t.sucursalNombre ?? `Sucursal #${t.sucursalId}`,
          cajeroNombre: t.cajeroNombre ?? t.cajeroEmail,
          cajeroEmail: t.cajeroEmail,
          fechaApertura:
            t.fechaApertura instanceof Date
              ? t.fechaApertura.toISOString()
              : String(t.fechaApertura),
          fechaCierre: null,
          duracionMinutos: durMin,
          duracionLegible: formatearDuracion(durMin),
          cantidadVentas: t.cantidadVentas,
          totalVendido: t.totalVentas,
          fondoInicial: t.fondoInicial,
          fondoFinal: null,
          diferencia: null,
          tipoCierre: null,
        });
      }
    }

    // 2. Turnos cerrados / historial (B9 / E5 / tipo: 'cerrados' o 'todos')
    if (args.tipo === 'cerrados' || args.tipo === 'todos') {
      let page = 1;
      let totalPaginas = 1;

      while (page <= totalPaginas && page <= MAX_PAGINAS_TURNOS) {
        const histRes = await container.facturacion.consultarHistorialTurnos.execute({
          usuarioIdPeticion: sessionContext.usuarioId,
          sucursalId: sucursalResuelta?.id,
          desde: rangoResuelto?.desde.toISOString(),
          hasta: rangoResuelto?.hasta.toISOString(),
          conDiferencia: args.soloConDiferencia ? true : undefined,
          page,
          limite: LIMITE_PAGINA_TURNOS,
        });

        if (histRes.isFailure) {
          return Result.fail(histRes.error);
        }

        const pag = histRes.value;
        for (const item of pag.items) {
          const durMin = item.duracionMinutos ?? 0;
          totalCerrados++;
          turnos.push({
            id: item.id,
            estado: 'cerrado',
            sucursalId: item.sucursalId,
            sucursalNombre: item.sucursalNombre ?? `Sucursal #${item.sucursalId}`,
            cajeroNombre: item.cajeroNombre ?? item.cajeroEmail,
            cajeroEmail: item.cajeroEmail,
            fechaApertura: item.fechaApertura,
            fechaCierre: item.fechaCierre,
            duracionMinutos: durMin,
            duracionLegible: formatearDuracion(durMin),
            cantidadVentas: item.cantidadVentas,
            totalVendido: item.totalVendido,
            fondoInicial: item.fondoInicial,
            fondoFinal: item.fondoFinal,
            diferencia: item.diferencia,
            tipoCierre: item.tipoCierre,
          });
        }

        totalPaginas = pag.totalPaginas || 1;
        page++;
      }
    }

    const totalConDiferencia = turnos.filter(
      (t) => t.diferencia !== null && t.diferencia !== 0,
    ).length;
    const duracionPromedioMinutos =
      turnos.length > 0
        ? Math.round(turnos.reduce((acc, t) => acc + t.duracionMinutos, 0) / turnos.length)
        : 0;

    return Result.ok({
      tipo: args.tipo,
      sucursalConsultada: sucursalResuelta ?? { id: 'todas', nombre: 'Todas las sucursales' },
      ...(rangoResuelto
        ? {
            rango: {
              desde: rangoResuelto.desdeStr,
              hasta: rangoResuelto.hastaStr,
              etiqueta: rangoResuelto.etiqueta,
            },
          }
        : {}),
      soloConDiferencia: args.soloConDiferencia,
      totalTurnos: turnos.length,
      totalAbiertos,
      totalCerrados,
      totalConDiferencia,
      duracionPromedioMinutos,
      turnos,
    });
  },

  formateador: (res: ResultadoTurnosMcp): string => {
    const tituloTipo =
      res.tipo === 'abiertos'
        ? 'Turnos de Caja Abiertos'
        : res.soloConDiferencia
        ? 'Cierres de Turno con Diferencias de Caja'
        : res.tipo === 'todos'
        ? 'Turnos de Caja (Abiertos y Cerrados)'
        : 'Historial y Duración de Turnos de Caja';

    const lineas = [
      `### 🕒 ${tituloTipo} — ${res.sucursalConsultada.nombre}\n`,
      ...(res.rango
        ? [`- **Rango:** ${res.rango.etiqueta} (${res.rango.desde} al ${res.rango.hasta})`]
        : []),
      `- **Total turnos:** ${res.totalTurnos} (Abiertos: ${res.totalAbiertos} | Cerrados: ${res.totalCerrados})`,
      `- **Duración promedio:** ${formatearDuracion(res.duracionPromedioMinutos)}`,
      ...(res.totalConDiferencia > 0
        ? [`- **Turnos con diferencia de caja:** ${res.totalConDiferencia}`]
        : []),
      '',
    ];

    if (res.turnos.length === 0) {
      lineas.push('No se encontraron turnos de caja para los criterios indicados.');
      return lineas.join('\n');
    }

    for (const t of res.turnos) {
      const badge = t.estado === 'abierto' ? '🟢 ABIERTO' : '⚪ CERRADO';
      const difTexto =
        t.diferencia !== null
          ? ` | **Diferencia:** $${t.diferencia.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`
          : '';

      lineas.push(
        `- **${t.sucursalNombre}** — Cajero: **${t.cajeroNombre}** (${badge})`,
        `  - **Apertura:** ${t.fechaApertura}${t.fechaCierre ? ` | **Cierre:** ${t.fechaCierre}` : ' | **En curso**'}`,
        `  - **Duración:** ${t.duracionLegible}`,
        `  - **Ventas:** ${t.cantidadVentas} facturas ($${t.totalVendido.toLocaleString('es-CO', { minimumFractionDigits: 2 })})${difTexto}`,
        '',
      );
    }

    return lineas.join('\n');
  },

  estructurador: (res: ResultadoTurnosMcp): McpStructuredData => ({
    tipo: 'tabla',
    titulo:
      res.tipo === 'abiertos'
        ? `Turnos abiertos — ${res.sucursalConsultada.nombre}`
        : res.soloConDiferencia
        ? `Diferencias de caja — ${res.sucursalConsultada.nombre}`
        : `Turnos de caja — ${res.sucursalConsultada.nombre}`,
    resumen: `${res.totalTurnos} turno(s) · Duración promedio: ${formatearDuracion(res.duracionPromedioMinutos)}.`,
    metricas: [
      { key: 'totalTurnos', label: 'Total turnos', valor: res.totalTurnos, format: 'numero' },
      { key: 'totalAbiertos', label: 'Abiertos', valor: res.totalAbiertos, format: 'numero' },
      {
        key: 'duracionPromedio',
        label: 'Duración promedio',
        valor: formatearDuracion(res.duracionPromedioMinutos),
        format: 'texto',
      },
      { key: 'totalConDiferencia', label: 'Con diferencia', valor: res.totalConDiferencia, format: 'numero' },
    ],
    columnas: [
      { key: 'sucursalNombre', label: 'Sucursal', format: 'texto' },
      { key: 'cajeroNombre', label: 'Cajero', format: 'texto' },
      { key: 'estado', label: 'Estado', format: 'estado', align: 'center' },
      { key: 'fechaApertura', label: 'Apertura', format: 'fecha' },
      { key: 'fechaCierre', label: 'Cierre', format: 'fecha' },
      { key: 'duracionLegible', label: 'Duración', format: 'texto', align: 'right' },
      { key: 'totalVendido', label: 'Vendido', format: 'moneda', align: 'right' },
      { key: 'diferencia', label: 'Diferencia', format: 'moneda', align: 'right' },
    ],
    filas: res.turnos.map((t) => ({
      sucursalNombre: t.sucursalNombre,
      cajeroNombre: t.cajeroNombre,
      estado: t.estado === 'abierto' ? 'Abierto' : 'Cerrado',
      fechaApertura: t.fechaApertura,
      fechaCierre: t.fechaCierre ?? 'En curso',
      duracionMinutos: t.duracionMinutos,
      duracionLegible: t.duracionLegible,
      totalVendido: t.totalVendido,
      diferencia: t.diferencia ?? 0,
    })),
    metadatos: {
      sucursalResuelta: res.sucursalConsultada,
      ...(res.rango ? { rango: res.rango } : {}),
      totalRegistros: res.totalTurnos,
      filtrosAplicados: {
        tipo: res.tipo,
        soloConDiferencia: res.soloConDiferencia,
      },
    },
  }),
};
