import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  sucursalesActivasMcpSchema,
  type SucursalesActivasMcpDTO,
} from '@inventa/contracts';
import { SucursalFueraDeAlcanceError } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData } from '../../presenters/index.ts';
import { resolverSucursal, usuarioPermiteSucursal } from '../../resolvers/index.ts';

export interface ItemSucursalActivaMcp {
  id: number;
  nombre: string;
  direccion: string | null;
  contacto: string | null;
  isActive: boolean;
  totalUsuariosAsignados?: number;
  productosConStock?: number;
  totalUnidadesStock?: number;
  totalVentas?: number;
  montoTotalVentas?: number;
}

export interface ResultadoSucursalesActivasMcp {
  totalActivas: number;
  totalInactivas: number;
  totalMostradas: number;
  incluirDetalle: boolean;
  sucursalConsultada?: { id: number; nombre: string };
  sucursales: ItemSucursalActivaMcp[];
}

/**
 * Tool MCP: 'sucursales-activas' (B1).
 *
 * Lista las sucursales activas del sistema (o de la sede especificada) con conteo de sedes activas/inactivas
 * y, opcionalmente, métricas de detalle (usuarios, inventario y ventas) usando `ObtenerDetalleSucursalUseCase`.
 * Respeta RNF-ADM-04: un usuario no global únicamente puede visualizar sus sucursales autorizadas.
 */
export const sucursalesActivasTool: DefinicionToolMcp<
  SucursalesActivasMcpDTO,
  ResultadoSucursalesActivasMcp
> = {
  name: TOOL_NAMES.SUCURSALES_ACTIVAS,
  description:
    'Consulta cuántas sucursales activas existen y lista sus datos (nombre, dirección, contacto y estado). ' +
    'Opcionalmente permite consultar el detalle operativo de una sucursal específica por nombre o ID.',
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: sucursalesActivasMcpSchema,

  handler: async (
    args: SucursalesActivasMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResultadoSucursalesActivasMcp, DomainError>> => {
    const criterioSucursal = args.sucursal ?? args.sucursalId;
    let sucursalResuelta: { id: number; nombre: string } | undefined;

    if (criterioSucursal !== undefined) {
      const res = await resolverSucursal(criterioSucursal, container, sessionContext);
      if (res.isFailure) return Result.fail(res.error);
      sucursalResuelta = { id: res.value.id, nombre: res.value.nombre };
    }

    const listaRes = await container.administracion.listarSucursales.execute();
    if (listaRes.isFailure) {
      return Result.fail(listaRes.error);
    }

    // Filtrar estrictamente al alcance del usuario (RNF-ADM-04)
    const dentroDeAlcance = sessionContext.esGlobal
      ? listaRes.value
      : listaRes.value.filter((s) => usuarioPermiteSucursal(sessionContext, s.id));

    if (!sessionContext.esGlobal && dentroDeAlcance.length === 0) {
      return Result.fail(new SucursalFueraDeAlcanceError());
    }

    const totalActivas = dentroDeAlcance.filter((s) => s.isActive).length;
    const totalInactivas = dentroDeAlcance.length - totalActivas;

    let filtradas = dentroDeAlcance;
    if (sucursalResuelta) {
      filtradas = filtradas.filter((s) => s.id === sucursalResuelta!.id);
    } else if (!args.incluirInactivas) {
      filtradas = filtradas.filter((s) => s.isActive);
    }

    const incluirDetalle = Boolean(args.incluirDetalle || sucursalResuelta);
    const items: ItemSucursalActivaMcp[] = [];

    for (const s of filtradas) {
      const base: ItemSucursalActivaMcp = {
        id: s.id,
        nombre: s.nombre,
        direccion: s.direccion,
        contacto: s.contacto,
        isActive: s.isActive,
      };

      if (incluirDetalle && container.administracion.obtenerDetalleSucursal) {
        const detRes = await container.administracion.obtenerDetalleSucursal.execute({ id: s.id });
        if (detRes.isSuccess) {
          base.totalUsuariosAsignados = detRes.value.estadisticas.totalUsuariosAsignados;
          base.productosConStock = detRes.value.estadisticas.productosConStock;
          base.totalUnidadesStock = detRes.value.estadisticas.totalUnidadesStock;
          base.totalVentas = detRes.value.estadisticas.totalVentas;
          base.montoTotalVentas = detRes.value.estadisticas.montoTotalVentas;
        }
      }

      items.push(base);
    }

    return Result.ok({
      totalActivas,
      totalInactivas,
      totalMostradas: items.length,
      incluirDetalle,
      sucursalConsultada: sucursalResuelta,
      sucursales: items,
    });
  },

  formateador: (res: ResultadoSucursalesActivasMcp): string => {
    const lineas = [
      `### 🏢 Sucursales del Sistema\n`,
      `- **Sucursales activas:** ${res.totalActivas}`,
      ...(res.totalInactivas > 0 ? [`- **Sucursales inactivas:** ${res.totalInactivas}`] : []),
      '',
    ];

    if (res.sucursales.length === 0) {
      lineas.push('No se encontraron sucursales que coincidan con el criterio.');
      return lineas.join('\n');
    }

    for (const s of res.sucursales) {
      const badge = s.isActive ? '🟢 Activa' : '⚪ Inactiva';
      lineas.push(`- **${s.nombre}** (ID: \`${s.id}\`) — ${badge}`);
      if (s.direccion) lineas.push(`  - **Dirección:** ${s.direccion}`);
      if (s.contacto) lineas.push(`  - **Contacto:** ${s.contacto}`);
      if (s.totalUsuariosAsignados !== undefined) {
        lineas.push(
          `  - **Usuarios asignados:** ${s.totalUsuariosAsignados} | **Productos con stock:** ${s.productosConStock ?? 0} (${s.totalUnidadesStock ?? 0} uds)`,
        );
      }
      if (s.montoTotalVentas !== undefined) {
        lineas.push(
          `  - **Ventas registradas:** ${s.totalVentas ?? 0} facturas ($${s.montoTotalVentas.toLocaleString('es-CO', { minimumFractionDigits: 2 })})`,
        );
      }
      lineas.push('');
    }

    return lineas.join('\n');
  },

  estructurador: (res: ResultadoSucursalesActivasMcp): McpStructuredData => {
    const columnas: McpStructuredData['columnas'] = [
      { key: 'id', label: 'ID', format: 'codigo', align: 'center' },
      { key: 'nombre', label: 'Sucursal', format: 'texto' },
      { key: 'direccion', label: 'Dirección', format: 'texto' },
      { key: 'contacto', label: 'Contacto', format: 'texto' },
      { key: 'estado', label: 'Estado', format: 'estado', align: 'center' },
    ];

    if (res.incluirDetalle) {
      columnas.push(
        { key: 'totalUsuariosAsignados', label: 'Usuarios', format: 'numero', align: 'right' },
        { key: 'productosConStock', label: 'Productos c/ stock', format: 'numero', align: 'right' },
      );
    }

    return {
      tipo: 'tabla',
      titulo: res.sucursalConsultada
        ? `Detalle de ${res.sucursalConsultada.nombre}`
        : 'Sucursales Activas',
      resumen: `${res.totalActivas} sucursal(es) activa(s) y ${res.totalInactivas} inactiva(s).`,
      metricas: [
        { key: 'totalActivas', label: 'Sucursales activas', valor: res.totalActivas, format: 'numero' },
        { key: 'totalInactivas', label: 'Sucursales inactivas', valor: res.totalInactivas, format: 'numero' },
      ],
      columnas,
      filas: res.sucursales.map((s) => ({
        id: s.id,
        nombre: s.nombre,
        direccion: s.direccion ?? 'Sin dirección',
        contacto: s.contacto ?? 'Sin contacto',
        estado: s.isActive ? 'Activa' : 'Inactiva',
        ...(res.incluirDetalle
          ? {
              totalUsuariosAsignados: s.totalUsuariosAsignados ?? 0,
              productosConStock: s.productosConStock ?? 0,
            }
          : {}),
      })),
      metadatos: {
        sucursalResuelta: res.sucursalConsultada ?? { id: 'todas', nombre: 'Todas las sucursales' },
        totalRegistros: res.sucursales.length,
      },
    };
  },
};
