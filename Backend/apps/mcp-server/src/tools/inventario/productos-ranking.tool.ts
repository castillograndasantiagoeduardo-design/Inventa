import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  productosRankingMcpSchema,
  type ProductosRankingMcpDTO,
} from '@inventa/contracts';
import { FechaBogotaUtils } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData } from '../../presenters/index.ts';
import { resolverSucursal } from '../../resolvers/index.ts';

export interface ItemProductoRankingMcp {
  posicion: number;
  productoId: string;
  sku: string;
  nombre: string;
  cantidadVendida: number;
  totalRecaudado: number;
  /** Solo presente con PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS */
  gananciaGenerada?: number;
  ultimoMovimiento?: string | null;
}

export interface ResultadoProductosRankingMcp {
  orden: 'mas_vendidos' | 'menos_vendidos' | 'sin_movimiento';
  sucursalConsultada: { id: number | 'todas'; nombre: string };
  rango?: { desde?: string; hasta?: string; etiqueta: string };
  puedeVerFinanzas: boolean;
  totalProductos: number;
  productos: ItemProductoRankingMcp[];
}

/**
 * Tool MCP: 'productos-ranking' (B10 y E3).
 *
 * - B10: Producto(s) más vendido(s) (o menos vendidos) global y por sucursal con rango opcional.
 * - E3: Productos que no han tenido ventas ni movimientos de inventario en los últimos N días (`orden: 'sin_movimiento'`).
 *
 * Delega a `ConsultarRankingProductosUseCase` y oculta la ganancia si el usuario no posee
 * `PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS`.
 */
export const productosRankingTool: DefinicionToolMcp<
  ProductosRankingMcpDTO,
  ResultadoProductosRankingMcp
> = {
  name: TOOL_NAMES.PRODUCTOS_RANKING,
  description:
    'Consulta el ranking de productos más vendidos, menos vendidos (B10) o productos sin movimiento en los últimos N días (E3), ' +
    'de forma global o acotado a una sucursal (por nombre o ID) y con rango de fechas opcional.',
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: productosRankingMcpSchema,

  handler: async (
    args: ProductosRankingMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResultadoProductosRankingMcp, DomainError>> => {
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

    let desde: Date | undefined;
    let hasta: Date | undefined;
    let rangoMeta: { desde?: string; hasta?: string; etiqueta: string } | undefined;

    if (tieneFiltroTemporal || args.orden === 'sin_movimiento') {
      const rangoRes = FechaBogotaUtils.resolverRangoFlexible(
        tieneFiltroTemporal
          ? {
              periodo: args.periodo,
              ultimosDias: args.ultimosDias,
              fechaInicio: args.fechaInicio,
              fechaFin: args.fechaFin,
            }
          : { ultimosDias: 30 },
      );

      if (rangoRes.isFailure) {
        return Result.fail(rangoRes.error);
      }

      desde = rangoRes.value.desde;
      hasta = rangoRes.value.hasta;
      rangoMeta = {
        desde: rangoRes.value.desdeStr,
        hasta: rangoRes.value.hastaStr,
        etiqueta: rangoRes.value.etiqueta,
      };
    }

    const rankingRes = await container.administracion.consultarRankingProductos.execute({
      usuarioId: sessionContext.usuarioId,
      orden: args.orden,
      limite: args.limite,
      sucursalId: sucursalResuelta?.id,
      desde,
      hasta,
    });

    if (rankingRes.isFailure) {
      return Result.fail(rankingRes.error);
    }

    const puedeVerFinanzas = sessionContext.permisos.includes(
      PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS,
    );

    const productos: ItemProductoRankingMcp[] = rankingRes.value.map((p, idx) => ({
      posicion: idx + 1,
      productoId: p.productoId,
      sku: p.sku,
      nombre: p.nombre,
      cantidadVendida: p.cantidadVendida,
      totalRecaudado: p.totalRecaudado,
      ...(puedeVerFinanzas ? { gananciaGenerada: p.gananciaGenerada } : {}),
      ...(p.ultimoMovimiento !== undefined ? { ultimoMovimiento: p.ultimoMovimiento } : {}),
    }));

    return Result.ok({
      orden: args.orden,
      sucursalConsultada: sucursalResuelta ?? { id: 'todas', nombre: 'Todas las sucursales' },
      ...(rangoMeta ? { rango: rangoMeta } : {}),
      puedeVerFinanzas,
      totalProductos: productos.length,
      productos,
    });
  },

  formateador: (res: ResultadoProductosRankingMcp): string => {
    const titulos: Record<ResultadoProductosRankingMcp['orden'], string> = {
      mas_vendidos: 'Productos Más Vendidos',
      menos_vendidos: 'Productos Menos Vendidos',
      sin_movimiento: 'Productos Sin Movimiento',
    };

    const lineas = [
      `### 📊 ${titulos[res.orden]} — ${res.sucursalConsultada.nombre}\n`,
      ...(res.rango
        ? [`- **Rango:** ${res.rango.etiqueta} (${res.rango.desde} al ${res.rango.hasta})`]
        : ['- **Rango:** Histórico completo']),
      `- **Productos encontrados:** ${res.totalProductos}`,
      '',
    ];

    if (res.productos.length === 0) {
      lineas.push('No se encontraron productos para el criterio y período indicados.');
      return lineas.join('\n');
    }

    for (const p of res.productos) {
      if (res.orden === 'sin_movimiento') {
        lineas.push(
          `- **${p.nombre}** (SKU: \`${p.sku}\`)`,
          `  - **Unidades vendidas en período:** 0 | **Último movimiento:** ${p.ultimoMovimiento ?? 'Sin registros en el rango'}`,
          '',
        );
      } else {
        lineas.push(
          `- **#${p.posicion} ${p.nombre}** (SKU: \`${p.sku}\`)`,
          `  - **Unidades vendidas:** ${p.cantidadVendida} | **Recaudado:** $${p.totalRecaudado.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`,
          ...(res.puedeVerFinanzas && p.gananciaGenerada !== undefined
            ? [`  - **Ganancia generada:** $${p.gananciaGenerada.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`]
            : []),
          '',
        );
      }
    }

    return lineas.join('\n');
  },

  estructurador: (res: ResultadoProductosRankingMcp): McpStructuredData => {
    if (res.orden === 'sin_movimiento') {
      return {
        tipo: 'tabla',
        titulo: `Productos sin movimiento — ${res.sucursalConsultada.nombre}`,
        resumen: `${res.totalProductos} producto(s) sin ventas ni movimientos en ${res.rango?.etiqueta ?? 'el rango'}.`,
        columnas: [
          { key: 'sku', label: 'SKU', format: 'codigo' },
          { key: 'nombre', label: 'Producto', format: 'texto' },
          { key: 'ultimoMovimiento', label: 'Último movimiento', format: 'fecha' },
        ],
        filas: res.productos.map((p) => ({
          sku: p.sku,
          nombre: p.nombre,
          ultimoMovimiento: p.ultimoMovimiento ?? 'Sin movimiento en período',
        })),
        metadatos: {
          sucursalResuelta: res.sucursalConsultada,
          ...(res.rango ? { rango: res.rango } : {}),
          orden: res.orden,
          totalRegistros: res.totalProductos,
        },
      };
    }

    const columnas: McpStructuredData['columnas'] = [
      { key: 'posicion', label: '#', format: 'numero', align: 'center' },
      { key: 'sku', label: 'SKU', format: 'codigo' },
      { key: 'nombre', label: 'Producto', format: 'texto' },
      { key: 'cantidadVendida', label: 'Unidades', format: 'numero', align: 'right' },
      { key: 'totalRecaudado', label: 'Recaudado', format: 'moneda', align: 'right' },
    ];

    if (res.puedeVerFinanzas) {
      columnas.push({
        key: 'gananciaGenerada',
        label: 'Ganancia',
        format: 'moneda',
        align: 'right',
        esFinanciero: true,
      });
    }

    return {
      tipo: 'ranking',
      titulo:
        res.orden === 'mas_vendidos'
          ? `Productos más vendidos — ${res.sucursalConsultada.nombre}`
          : `Productos menos vendidos — ${res.sucursalConsultada.nombre}`,
      resumen: `Top ${res.totalProductos} producto(s) (${res.rango?.etiqueta ?? 'Histórico'}).`,
      columnas,
      filas: res.productos.map((p) => ({
        posicion: p.posicion,
        sku: p.sku,
        nombre: p.nombre,
        cantidadVendida: p.cantidadVendida,
        totalRecaudado: p.totalRecaudado,
        ...(res.puedeVerFinanzas && p.gananciaGenerada !== undefined
          ? { gananciaGenerada: p.gananciaGenerada }
          : {}),
      })),
      metadatos: {
        sucursalResuelta: res.sucursalConsultada,
        ...(res.rango ? { rango: res.rango } : {}),
        orden: res.orden,
        totalRegistros: res.totalProductos,
      },
    };
  },
};
