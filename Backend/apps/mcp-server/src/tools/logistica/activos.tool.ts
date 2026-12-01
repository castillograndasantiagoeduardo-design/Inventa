import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  activosMcpSchema,
  type ActivosMcpDTO,
} from '@inventa/contracts';
import type { EstadoActivo, MantenimientoActivoDetallado } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData } from '../../presenters/index.ts';
import { resolverSucursal } from '../../resolvers/index.ts';

export interface ItemActivoMcp {
  id: string;
  codigoActivo: string;
  nombre: string;
  categoriaNombre: string | null;
  sucursalId: number;
  sucursalNombre: string;
  estado: EstadoActivo;
  empleadoNombre: string | null;
  areaNombre: string | null;
  asignadoPorNombre: string | null;
  condicion: string | null;
  /** Campos enriquecidos desde ListarMantenimientosUseCase si el activo está en mantenimiento */
  tipoMantenimiento?: string | null;
  fechaInicioMantenimiento?: string | null;
  proveedorMantenimiento?: string | null;
  descripcionMantenimiento?: string | null;
}

export interface ResultadoActivosMcp {
  estadoFiltro: 'todos' | 'asignado' | 'mantenimiento' | 'disponible' | 'baja';
  sucursalConsultada: { id: number | 'todas'; nombre: string };
  puedeVerFinanzas: boolean;
  resumen: {
    total: number;
    disponibles: number;
    asignados: number;
    enMantenimiento: number;
    deBaja: number;
    valorTotal?: number;
  };
  totalFiltrados: number;
  activos: ItemActivoMcp[];
}

const LIMITE_PAGINA_ACTIVOS = 100;
const MAX_PAGINAS_ACTIVOS = 50;

/**
 * Tool MCP: 'activos' (B6, B7, B8, E6).
 *
 * Reemplaza el antiguo stub 'consulta-activo'.
 * Delega a `ListarActivosUseCase` (y se apoya en `ListarMantenimientosUseCase` para
 * detalles de mantenimientos en curso), respetando RNF-ADM-04.
 * Devuelve el resumen de unidades por estado y el detalle con activo, empleado/área custodio,
 * quién lo asignó ("asignado por") y sucursal.
 */
export const activosTool: DefinicionToolMcp<ActivosMcpDTO, ResultadoActivosMcp> = {
  name: TOOL_NAMES.ACTIVOS,
  description:
    'Consulta los activos fijos del sistema: total de activos y unidades por estado, activos asignados ' +
    '(con empleado/área custodio, quién los asignó y sucursal), activos en mantenimiento (con detalle de mantenimiento en curso) ' +
    'y activos disponibles/sin asignar. Acepta filtro opcional por sucursal (nombre o ID), estado y búsqueda.',
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: activosMcpSchema,

  handler: async (
    args: ActivosMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResultadoActivosMcp, DomainError>> => {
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

    const estadoConsulta: EstadoActivo | undefined =
      args.estado === 'todos' ? undefined : args.estado;

    const activosCrudos: Array<{
      id: string;
      codigoActivo: string;
      nombre: string;
      categoriaNombre: string | null;
      sucursalId: number;
      sucursalNombre: string | null;
      estado: EstadoActivo;
      empleadoNombre: string | null;
      areaNombre: string | null;
      asignadoPorNombre: string | null;
      condicion: string | null;
      valorAdquisicion: number | null;
    }> = [];

    let resumenRepo:
      | {
          total: number;
          disponibles: number;
          asignados: number;
          enMantenimiento: number;
          deBaja: number;
          valorTotal: number;
        }
      | undefined;

    let page = 1;
    let totalPages = 1;

    while (page <= totalPages && page <= MAX_PAGINAS_ACTIVOS) {
      const resPag = await container.logistica.listarActivos.execute({
        usuarioId: sessionContext.usuarioId,
        sucursalId: sucursalResuelta?.id,
        estado: estadoConsulta,
        busqueda: args.busqueda,
        page,
        limit: LIMITE_PAGINA_ACTIVOS,
      });

      if (resPag.isFailure) {
        return Result.fail(resPag.error);
      }

      if (page === 1 && resPag.value.resumen) {
        resumenRepo = resPag.value.resumen;
      }

      for (const a of resPag.value.items) {
        activosCrudos.push(a);
      }

      totalPages = resPag.value.totalPages || 1;
      page++;
    }

    // Enriquecer con detalles de mantenimiento en curso si aplica (B8)
    const hayEnMantenimiento =
      args.estado === 'mantenimiento' ||
      activosCrudos.some((a) => a.estado === 'mantenimiento');

    const mapaMantenimiento = new Map<string, MantenimientoActivoDetallado>();

    if (hayEnMantenimiento && container.logistica.listarMantenimientos) {
      const mantRes = await container.logistica.listarMantenimientos.execute({
        usuarioId: sessionContext.usuarioId,
        sucursalId: sucursalResuelta?.id,
        estado: 'en_curso',
        page: 1,
        limit: 100,
      });

      if (mantRes.isSuccess) {
        for (const m of mantRes.value.items) {
          if (!mapaMantenimiento.has(m.activoId)) {
            mapaMantenimiento.set(m.activoId, m);
          }
        }
      }
    }

    const puedeVerFinanzas = sessionContext.permisos.includes(
      PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS,
    );

    const activos: ItemActivoMcp[] = activosCrudos.map((a) => {
      const mant = mapaMantenimiento.get(a.id);
      return {
        id: a.id,
        codigoActivo: a.codigoActivo,
        nombre: a.nombre,
        categoriaNombre: a.categoriaNombre,
        sucursalId: a.sucursalId,
        sucursalNombre: a.sucursalNombre ?? `Sucursal #${a.sucursalId}`,
        estado: a.estado,
        empleadoNombre: a.empleadoNombre,
        areaNombre: a.areaNombre,
        asignadoPorNombre: a.asignadoPorNombre,
        condicion: a.condicion,
        ...(mant
          ? {
              tipoMantenimiento: mant.tipo,
              fechaInicioMantenimiento: mant.fecha,
              proveedorMantenimiento: mant.proveedorNombre,
              descripcionMantenimiento: mant.descripcion,
            }
          : {}),
      };
    });

    const resumenBase = resumenRepo ?? {
      total: activos.length,
      disponibles: activos.filter((a) => a.estado === 'disponible').length,
      asignados: activos.filter((a) => a.estado === 'asignado').length,
      enMantenimiento: activos.filter((a) => a.estado === 'mantenimiento').length,
      deBaja: activos.filter((a) => a.estado === 'baja').length,
      valorTotal: activosCrudos.reduce((acc, a) => acc + (a.valorAdquisicion ?? 0), 0),
    };

    return Result.ok({
      estadoFiltro: args.estado,
      sucursalConsultada: sucursalResuelta ?? { id: 'todas', nombre: 'Todas las sucursales' },
      puedeVerFinanzas,
      resumen: {
        total: resumenBase.total,
        disponibles: resumenBase.disponibles,
        asignados: resumenBase.asignados,
        enMantenimiento: resumenBase.enMantenimiento,
        deBaja: resumenBase.deBaja,
        ...(puedeVerFinanzas ? { valorTotal: resumenBase.valorTotal } : {}),
      },
      totalFiltrados: activos.length,
      activos,
    });
  },

  formateador: (res: ResultadoActivosMcp): string => {
    const titulosEstado: Record<ResultadoActivosMcp['estadoFiltro'], string> = {
      todos: 'Inventario de Activos Fijos',
      asignado: 'Activos Fijos Asignados',
      mantenimiento: 'Activos Fijos en Mantenimiento',
      disponible: 'Activos Fijos Disponibles (Sin Asignar)',
      baja: 'Activos Fijos Dados de Baja',
    };

    const lineas = [
      `### 🏷️ ${titulosEstado[res.estadoFiltro]} — ${res.sucursalConsultada.nombre}\n`,
      `- **Total activos en alcance:** ${res.resumen.total} (Disponibles: ${res.resumen.disponibles} | Asignados: ${res.resumen.asignados} | Mantenimiento: ${res.resumen.enMantenimiento} | Baja: ${res.resumen.deBaja})`,
      `- **Mostrando (según filtro):** ${res.totalFiltrados} activo(s)`,
      ...(res.puedeVerFinanzas && res.resumen.valorTotal !== undefined
        ? [
            `- **Valor total activos vigentes:** $${res.resumen.valorTotal.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`,
          ]
        : []),
      '',
    ];

    if (res.activos.length === 0) {
      lineas.push('No se encontraron activos que coincidan con los criterios especificados.');
      return lineas.join('\n');
    }

    for (const a of res.activos) {
      const custodio = a.empleadoNombre
        ? `${a.empleadoNombre}${a.areaNombre ? ` (${a.areaNombre})` : ''}`
        : a.areaNombre
        ? `Área: ${a.areaNombre}`
        : 'Sin asignar';

      lineas.push(
        `- **${a.nombre}** (Código: \`${a.codigoActivo}\`) — **${a.estado.toUpperCase()}**`,
        `  - **Sucursal:** ${a.sucursalNombre} (ID: ${a.sucursalId})${a.categoriaNombre ? ` | **Categoría:** ${a.categoriaNombre}` : ''}`,
        `  - **Custodio / Empleado:** ${custodio}${a.asignadoPorNombre ? ` | **Asignado por:** ${a.asignadoPorNombre}` : ''}`,
      );

      if (a.tipoMantenimiento || a.descripcionMantenimiento) {
        lineas.push(
          `  - **Mantenimiento en curso:** ${a.tipoMantenimiento ?? 'N/A'} desde ${a.fechaInicioMantenimiento ?? 'N/A'}${a.proveedorMantenimiento ? ` | **Proveedor:** ${a.proveedorMantenimiento}` : ''}${a.descripcionMantenimiento ? ` — ${a.descripcionMantenimiento}` : ''}`,
        );
      }

      lineas.push('');
    }

    return lineas.join('\n');
  },

  estructurador: (res: ResultadoActivosMcp): McpStructuredData => {
    const columnas: McpStructuredData['columnas'] = [
      { key: 'codigoActivo', label: 'Código', format: 'codigo' },
      { key: 'nombre', label: 'Activo', format: 'texto' },
      { key: 'sucursalNombre', label: 'Sucursal', format: 'texto' },
      { key: 'estado', label: 'Estado', format: 'estado', align: 'center' },
      { key: 'custodio', label: 'Empleado / Área', format: 'texto' },
      { key: 'asignadoPor', label: 'Asignado por', format: 'texto' },
    ];

    if (res.estadoFiltro === 'mantenimiento') {
      columnas.push(
        { key: 'tipoMantenimiento', label: 'Tipo mant.', format: 'texto' },
        { key: 'proveedorMantenimiento', label: 'Proveedor', format: 'texto' },
      );
    }

    return {
      tipo: 'tabla',
      titulo:
        res.estadoFiltro === 'todos'
          ? `Activos fijos — ${res.sucursalConsultada.nombre}`
          : `Activos (${res.estadoFiltro}) — ${res.sucursalConsultada.nombre}`,
      resumen: `${res.totalFiltrados} activo(s) listado(s) de un total de ${res.resumen.total}.`,
      metricas: [
        { key: 'total', label: 'Total activos', valor: res.resumen.total, format: 'numero' },
        { key: 'asignados', label: 'Asignados', valor: res.resumen.asignados, format: 'numero' },
        { key: 'disponibles', label: 'Disponibles', valor: res.resumen.disponibles, format: 'numero' },
        { key: 'enMantenimiento', label: 'En mantenimiento', valor: res.resumen.enMantenimiento, format: 'numero' },
      ],
      columnas,
      filas: res.activos.map((a) => ({
        codigoActivo: a.codigoActivo,
        nombre: a.nombre,
        sucursalNombre: a.sucursalNombre,
        estado: a.estado,
        custodio: a.empleadoNombre ?? a.areaNombre ?? 'Sin asignar',
        asignadoPor: a.asignadoPorNombre ?? '—',
        ...(res.estadoFiltro === 'mantenimiento'
          ? {
              tipoMantenimiento: a.tipoMantenimiento ?? '—',
              proveedorMantenimiento: a.proveedorMantenimiento ?? '—',
            }
          : {}),
      })),
      metadatos: {
        sucursalResuelta: res.sucursalConsultada,
        totalRegistros: res.totalFiltrados,
        filtrosAplicados: { estado: res.estadoFiltro },
      },
    };
  },
};
