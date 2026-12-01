import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  personalSucursalMcpSchema,
  type PersonalSucursalMcpDTO,
} from '@inventa/contracts';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData } from '../../presenters/index.ts';
import { resolverSucursal } from '../../resolvers/index.ts';

export interface ResumenPersonalPorSucursalMcp {
  sucursalId: number;
  sucursalNombre: string;
  total: number;
  activos: number;
  inactivos: number;
}

export interface ItemEmpleadoMcp {
  id: string;
  documento: string;
  nombre: string;
  cargo: string | null;
  areaNombre: string | null;
  sucursalId: number;
  sucursalNombre: string;
  estado: 'activo' | 'inactivo';
  fechaIngreso: string;
}

export interface ResultadoPersonalSucursalMcp {
  sucursalConsultada?: { id: number; nombre: string };
  estadoFiltro: 'todos' | 'activo' | 'inactivo';
  incluirLista: boolean;
  totalGeneral: number;
  totalActivos: number;
  totalInactivos: number;
  porSucursal: ResumenPersonalPorSucursalMcp[];
  empleados: ItemEmpleadoMcp[];
}

/**
 * Tool MCP: 'personal-sucursal' (B5 y E12).
 *
 * Consulta el personal por sucursal o a nivel global con conteo total, desglose de personal
 * activo vs. inactivo por sede y listado detallado opcional de empleados.
 * Delega completamente a `ListarEmpleadosUseCase` respetando RNF-ADM-04.
 */
export const personalSucursalTool: DefinicionToolMcp<
  PersonalSucursalMcpDTO,
  ResultadoPersonalSucursalMcp
> = {
  name: TOOL_NAMES.PERSONAL_SUCURSAL,
  description:
    'Consulta cuánto personal hay en una sucursal (por nombre o ID) o en todas las sucursales, ' +
    'incluyendo desglose de personal activo vs. inactivo por sede y el listado opcional de empleados.',
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: personalSucursalMcpSchema,

  handler: async (
    args: PersonalSucursalMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResultadoPersonalSucursalMcp, DomainError>> => {
    const criterioSucursal = args.sucursal ?? args.sucursalId;
    let sucursalResuelta: { id: number; nombre: string } | undefined;

    if (criterioSucursal !== undefined) {
      const res = await resolverSucursal(criterioSucursal, container, sessionContext);
      if (res.isFailure) return Result.fail(res.error);
      sucursalResuelta = { id: res.value.id, nombre: res.value.nombre };
    }

    const empleadosRes = await container.administracion.listarEmpleados.execute({
      usuarioId: sessionContext.usuarioId,
      sucursalId: sucursalResuelta?.id,
      cargo: args.cargo,
      busqueda: args.busqueda,
    });

    if (empleadosRes.isFailure) {
      return Result.fail(empleadosRes.error);
    }

    const todos = empleadosRes.value;
    const totalGeneral = todos.length;
    const totalActivos = todos.filter((e) => e.isActive).length;
    const totalInactivos = totalGeneral - totalActivos;

    // Agrupar desglose activo vs inactivo por sucursal
    const mapaSedes = new Map<number, ResumenPersonalPorSucursalMcp>();
    for (const emp of todos) {
      const actual = mapaSedes.get(emp.sucursalId) ?? {
        sucursalId: emp.sucursalId,
        sucursalNombre: emp.sucursalNombre || `Sucursal #${emp.sucursalId}`,
        total: 0,
        activos: 0,
        inactivos: 0,
      };
      actual.total += 1;
      if (emp.isActive) {
        actual.activos += 1;
      } else {
        actual.inactivos += 1;
      }
      mapaSedes.set(emp.sucursalId, actual);
    }

    const porSucursal = Array.from(mapaSedes.values()).sort((a, b) =>
      a.sucursalNombre.localeCompare(b.sucursalNombre),
    );

    const filtradosEstado = todos.filter((e) => {
      if (args.estado === 'activo') return e.isActive;
      if (args.estado === 'inactivo') return !e.isActive;
      return true;
    });

    const empleados: ItemEmpleadoMcp[] = args.incluirLista
      ? filtradosEstado.map((e) => ({
          id: e.id,
          documento: `${e.tipoDocumento} ${e.numeroDocumento}`.trim(),
          nombre: e.nombre,
          cargo: e.cargo,
          areaNombre: e.areaNombre,
          sucursalId: e.sucursalId,
          sucursalNombre: e.sucursalNombre,
          estado: e.isActive ? 'activo' : 'inactivo',
          fechaIngreso: e.fechaIngreso,
        }))
      : [];

    return Result.ok({
      sucursalConsultada: sucursalResuelta,
      estadoFiltro: args.estado,
      incluirLista: args.incluirLista,
      totalGeneral,
      totalActivos,
      totalInactivos,
      porSucursal,
      empleados,
    });
  },

  formateador: (res: ResultadoPersonalSucursalMcp): string => {
    const tituloSede = res.sucursalConsultada
      ? ` — ${res.sucursalConsultada.nombre}`
      : ' (Consolidado por Sucursal)';

    const lineas = [
      `### 👥 Personal${tituloSede}\n`,
      `- **Total personal:** ${res.totalGeneral}`,
      `- **Activos:** ${res.totalActivos} | **Inactivos:** ${res.totalInactivos}`,
      '',
    ];

    if (res.porSucursal.length > 0) {
      lineas.push('#### Desglose por sucursal:');
      for (const s of res.porSucursal) {
        lineas.push(
          `- **${s.sucursalNombre}** (ID: \`${s.sucursalId}\`): **${s.total}** total (${s.activos} activos / ${s.inactivos} inactivos)`,
        );
      }
      lineas.push('');
    }

    if (res.incluirLista) {
      if (res.empleados.length === 0) {
        lineas.push('No se encontraron empleados que coincidan con los filtros aplicados.');
      } else {
        lineas.push('#### Listado de colaboradores:');
        for (const emp of res.empleados) {
          const badge = emp.estado === 'activo' ? '🟢 Activo' : '⚪ Inactivo';
          lineas.push(
            `- **${emp.nombre}** (\`${emp.documento}\`) — ${badge}`,
            `  - **Sucursal:** ${emp.sucursalNombre} | **Cargo:** ${emp.cargo ?? 'Sin cargo'} | **Área:** ${emp.areaNombre ?? 'Sin área'}`,
          );
        }
      }
    }

    return lineas.join('\n');
  },

  estructurador: (res: ResultadoPersonalSucursalMcp): McpStructuredData => {
    const mostrarEmpleados = res.incluirLista && res.empleados.length > 0;

    return {
      tipo: 'tabla',
      titulo: res.sucursalConsultada
        ? `Personal de ${res.sucursalConsultada.nombre}`
        : 'Personal por sucursal',
      resumen: `${res.totalGeneral} empleado(s): ${res.totalActivos} activo(s) y ${res.totalInactivos} inactivo(s).`,
      metricas: [
        { key: 'totalGeneral', label: 'Total personal', valor: res.totalGeneral, format: 'numero' },
        { key: 'totalActivos', label: 'Activos', valor: res.totalActivos, format: 'numero' },
        { key: 'totalInactivos', label: 'Inactivos', valor: res.totalInactivos, format: 'numero' },
      ],
      columnas: mostrarEmpleados
        ? [
            { key: 'documento', label: 'Documento', format: 'codigo' },
            { key: 'nombre', label: 'Empleado', format: 'texto' },
            { key: 'cargo', label: 'Cargo', format: 'texto' },
            { key: 'areaNombre', label: 'Área', format: 'texto' },
            { key: 'sucursalNombre', label: 'Sucursal', format: 'texto' },
            { key: 'estado', label: 'Estado', format: 'estado', align: 'center' },
          ]
        : [
            { key: 'sucursalId', label: 'ID', format: 'codigo', align: 'center' },
            { key: 'sucursalNombre', label: 'Sucursal', format: 'texto' },
            { key: 'total', label: 'Total', format: 'numero', align: 'right' },
            { key: 'activos', label: 'Activos', format: 'numero', align: 'right' },
            { key: 'inactivos', label: 'Inactivos', format: 'numero', align: 'right' },
          ],
      filas: mostrarEmpleados
        ? res.empleados.map((e) => ({
            documento: e.documento,
            nombre: e.nombre,
            cargo: e.cargo ?? 'Sin cargo',
            areaNombre: e.areaNombre ?? 'Sin área',
            sucursalNombre: e.sucursalNombre,
            estado: e.estado === 'activo' ? 'Activo' : 'Inactivo',
          }))
        : res.porSucursal.map((s) => ({
            sucursalId: s.sucursalId,
            sucursalNombre: s.sucursalNombre,
            total: s.total,
            activos: s.activos,
            inactivos: s.inactivos,
          })),
      metadatos: {
        sucursalResuelta: res.sucursalConsultada ?? { id: 'todas', nombre: 'Todas las sucursales' },
        totalRegistros: mostrarEmpleados ? res.empleados.length : res.porSucursal.length,
        filtrosAplicados: {
          estado: res.estadoFiltro,
          incluirLista: res.incluirLista,
        },
      },
    };
  },
};
