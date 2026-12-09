import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  consultaStockMcpSchema,
  type ConsultaStockMcpDTO,
} from '@inventa/contracts';
import {
  CategoriaNoEncontradaError,
  SucursalFueraDeAlcanceError,
  SucursalNoEncontradaError,
} from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';
import type { McpStructuredData } from '../../presenters/index.ts';
import {
  resolverProducto,
  resolverSucursal,
  type ProductoResueltoMcp,
} from '../../resolvers/index.ts';

/**
 * Registro estructurado de existencias retornado por la Tool consulta-stock.
 */
export interface DetalleStockProductoMcp {
  productoId: string;
  sku: string;
  nombre: string;
  categoria?: string;
  sucursalId: number;
  nombreSucursal: string;
  stockActual: number;
  stockMinimo: number;
  alertaAbastecimiento: boolean;
  precioVenta?: number;
  /** Solo presente con PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS */
  precioCompra?: number;
  valorInventario?: number;
}

export interface ResultadoConsultaStockMcp {
  modo: 'producto' | 'inventario_completo';
  sucursalConsultada?: { id: number; nombre: string };
  productoConsultado?: { id: string; sku: string; nombre: string };
  categoriaConsultada?: string;
  totalProductos: number;
  totalUnidades: number;
  enAlerta: number;
  agotados: number;
  /** Valor total del inventario a costo de compra; solo con PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS */
  valorTotalInventario?: number;
  items: DetalleStockProductoMcp[];
}

/**
 * Tool MCP: 'consulta-stock' (B2 y B11).
 *
 * - B2 (Inventario completo de la sucursal X): consulta todo el stock de la sede mediante una sola
 *   invocación a `ListarStockSucursalUseCase` (evitando el patrón N×M `listarProductos × consultarStockSucursal`).
 * - B11 (Unidades de un producto en la sucursal X): resuelve el producto por nombre, SKU o UUID usando
 *   `resolverProducto` (sin exigir categoría) y reporta sus unidades exactas en la(s) sucursal(es).
 * - Respeta RNF-ADM-04 sin fallbacks silenciosos a sucursal 1.
 */
export const consultaStockTool: DefinicionToolMcp<
  ConsultaStockMcpDTO,
  ResultadoConsultaStockMcp
> = {
  name: TOOL_NAMES.CONSULTA_STOCK,
  description:
    'Consulta el inventario completo de una sucursal (por nombre o ID) o las unidades exactas de un producto específico ' +
    '(por nombre, SKU o UUID, sin requerir categoría). Para usuarios de sucursal se aplica automáticamente su sede asignada.',
  permisoRequerido: PERMISSIONS.MCP_CONSULTAR,
  schema: consultaStockMcpSchema,

  handler: async (
    args: ConsultaStockMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<ResultadoConsultaStockMcp, DomainError>> => {
    // 1. Determinar sucursal(es) objetivo validando alcance (sin fallbacks silenciosos a sede 1)
    const criterioSucursal = args.sucursal ?? args.sucursalId;
    let sucursalUnicaResuelta: { id: number; nombre: string } | undefined;
    let sucursalesObjetivo: Array<{ id: number; nombre: string }> = [];

    if (criterioSucursal !== undefined) {
      const sucRes = await resolverSucursal(criterioSucursal, container, sessionContext);
      if (sucRes.isFailure) return Result.fail(sucRes.error);
      sucursalUnicaResuelta = { id: sucRes.value.id, nombre: sucRes.value.nombre };
      sucursalesObjetivo = [sucursalUnicaResuelta];
    } else if (!sessionContext.esGlobal) {
      const permitidas =
        sessionContext.sucursalesPermitidas ??
        (sessionContext.sucursalId !== null ? [sessionContext.sucursalId] : []);

      if (permitidas.length === 0) {
        return Result.fail(new SucursalFueraDeAlcanceError());
      }

      for (const id of permitidas) {
        const res = await resolverSucursal(id, container, sessionContext);
        if (res.isSuccess) {
          sucursalesObjetivo.push({ id: res.value.id, nombre: res.value.nombre });
        }
      }

      if (sucursalesObjetivo.length === 1) {
        sucursalUnicaResuelta = sucursalesObjetivo[0];
      }
    } else {
      // SuperAdmin sin sucursal específica -> todas las sucursales activas
      if (!container.administracion?.listarSucursales) {
        return Result.fail(new SucursalNoEncontradaError());
      }
      const sedesRes = await container.administracion.listarSucursales.execute();
      if (sedesRes.isFailure) return Result.fail(sedesRes.error);

      sucursalesObjetivo = sedesRes.value
        .filter((s) => s.isActive)
        .map((s) => ({ id: s.id, nombre: s.nombre }));

      if (sucursalesObjetivo.length === 0) {
        return Result.fail(new SucursalNoEncontradaError());
      }
    }

    const puedeVerFinanzas = sessionContext.permisos.includes(
      PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS,
    );

    // 2. Verificar si se busca un producto específico (B11: por nombre, SKU o UUID, sin categoría)
    const tieneCriterioProducto = Boolean(
      args.producto || args.productoId || args.sku || args.nombre,
    );

    if (tieneCriterioProducto) {
      const prodRes = await resolverProducto(
        {
          producto: args.producto,
          productoId: args.productoId,
          sku: args.sku,
          nombre: args.nombre,
        },
        container,
        sessionContext,
      );

      if (prodRes.isFailure) {
        return Result.fail(prodRes.error);
      }

      const prod: ProductoResueltoMcp = prodRes.value;
      const detalles: DetalleStockProductoMcp[] = [];

      for (const sede of sucursalesObjetivo) {
        if (container.inventario.listarStockSucursal) {
          const stockSedeRes = await container.inventario.listarStockSucursal.execute({
            sucursalId: sede.id,
            actor: sessionContext.actor,
          });
          if (stockSedeRes.isFailure) {
            return Result.fail(stockSedeRes.error);
          }
          const encontrado = stockSedeRes.value.find((row) => row.productoId === prod.id);
          const stockActual = encontrado?.stockActual ?? 0;
          const precioCompra = puedeVerFinanzas ? encontrado?.precioCompra : undefined;
          detalles.push({
            productoId: prod.id,
            sku: prod.sku,
            nombre: prod.nombre,
            sucursalId: sede.id,
            nombreSucursal: encontrado?.nombreSucursal ?? sede.nombre,
            stockActual,
            stockMinimo: encontrado?.stockMinimo ?? 0,
            alertaAbastecimiento: encontrado ? encontrado.alertaAbastecimiento : true,
            precioVenta: prod.precioVenta ?? encontrado?.precioVenta,
            ...(precioCompra !== undefined
              ? {
                  precioCompra,
                  valorInventario: Number((Math.max(0, stockActual) * precioCompra).toFixed(2)),
                }
              : {}),
          });
        } else if (container.inventario.consultarStockSucursal) {
          const stockRes = await container.inventario.consultarStockSucursal.execute({
            productoId: prod.id,
            sucursalId: sede.id,
            actor: sessionContext.actor,
          });
          if (stockRes.isSuccess) {
            const d = stockRes.value;
            detalles.push({
              productoId: prod.id,
              sku: prod.sku,
              nombre: prod.nombre,
              sucursalId: d.sucursalId,
              nombreSucursal: d.nombreSucursal,
              stockActual: d.stockActual,
              stockMinimo: d.stockMinimo,
              alertaAbastecimiento: d.alertaAbastecimiento,
              precioVenta: prod.precioVenta,
            });
          }
        }
      }

      const totalUnidades = detalles.reduce((acc, d) => acc + d.stockActual, 0);
      const tieneValorizacion =
        puedeVerFinanzas && detalles.some((d) => d.valorInventario !== undefined);
      const valorTotalInventario = tieneValorizacion
        ? Number(detalles.reduce((acc, d) => acc + (d.valorInventario ?? 0), 0).toFixed(2))
        : undefined;

      return Result.ok({
        modo: 'producto',
        sucursalConsultada: sucursalUnicaResuelta,
        productoConsultado: { id: prod.id, sku: prod.sku, nombre: prod.nombre },
        totalProductos: detalles.length,
        totalUnidades,
        enAlerta: detalles.filter((d) => d.alertaAbastecimiento).length,
        agotados: detalles.filter((d) => d.stockActual <= 0).length,
        ...(valorTotalInventario !== undefined ? { valorTotalInventario } : {}),
        items: detalles,
      });
    }

    // 3. Modo inventario completo de la sucursal (B2) usando listarStockSucursal (1 consulta por sede)
    // Si opcionalmente pidieron filtrar por categoría, resolvemos los productoIds paginando internamente
    let idsCategoriaPermitidos: Set<string> | undefined;
    let categoriaNombreDetectado: string | undefined;

    if (args.categoriaId !== undefined || args.categoria) {
      let resolvedCategoriaId: number | undefined = args.categoriaId;
      if (resolvedCategoriaId === undefined && args.categoria) {
        const catTrim = args.categoria.trim();
        if (/^\d+$/.test(catTrim)) {
          resolvedCategoriaId = Number(catTrim);
        } else if (container.inventario.listarCategorias) {
          const catRes = await container.inventario.listarCategorias.execute({
            busqueda: catTrim,
            page: 1,
            limit: 10,
            isActive: true,
          });
          if (catRes.isSuccess && catRes.value.items.length > 0) {
            const exacta = catRes.value.items.find(
              (c) => c.nombre.toLowerCase() === catTrim.toLowerCase(),
            );
            const cat = exacta ?? catRes.value.items[0];
            resolvedCategoriaId = cat.id;
            categoriaNombreDetectado = cat.nombre;
          } else {
            return Result.fail(new CategoriaNoEncontradaError());
          }
        }
      }

      if (resolvedCategoriaId !== undefined && container.inventario.listarProductos) {
        idsCategoriaPermitidos = new Set<string>();
        let page = 1;
        let totalPages = 1;
        while (page <= totalPages && page <= 50) {
          const pRes = await container.inventario.listarProductos.execute({
            categoriaId: resolvedCategoriaId,
            page,
            limit: 100,
            actor: sessionContext.actor,
          });
          if (pRes.isFailure) return Result.fail(pRes.error);
          for (const item of pRes.value.items) {
            idsCategoriaPermitidos.add(item.id);
          }
          totalPages = pRes.value.totalPages || 1;
          page++;
        }
      }
    }

    const items: DetalleStockProductoMcp[] = [];

    for (const sede of sucursalesObjetivo) {
      const stockSedeRes = await container.inventario.listarStockSucursal.execute({
        sucursalId: sede.id,
        actor: sessionContext.actor,
      });

      if (stockSedeRes.isFailure) {
        return Result.fail(stockSedeRes.error);
      }

      for (const row of stockSedeRes.value) {
        if (idsCategoriaPermitidos && !idsCategoriaPermitidos.has(row.productoId)) {
          continue;
        }
        const precioCompra = puedeVerFinanzas ? row.precioCompra : undefined;
        items.push({
          productoId: row.productoId,
          sku: row.sku,
          nombre: row.nombreProducto,
          categoria: categoriaNombreDetectado,
          sucursalId: row.sucursalId,
          nombreSucursal: row.nombreSucursal || sede.nombre,
          stockActual: row.stockActual,
          stockMinimo: row.stockMinimo,
          alertaAbastecimiento: row.alertaAbastecimiento,
          ...(row.precioVenta !== undefined ? { precioVenta: row.precioVenta } : {}),
          ...(precioCompra !== undefined
            ? {
                precioCompra,
                valorInventario: Number((Math.max(0, row.stockActual) * precioCompra).toFixed(2)),
              }
            : {}),
        });
      }
    }

    const totalProductos = items.length;
    const totalUnidades = items.reduce((acc, d) => acc + d.stockActual, 0);
    const enAlerta = items.filter((d) => d.alertaAbastecimiento).length;
    const agotados = items.filter((d) => d.stockActual <= 0).length;
    const tieneValorizacion =
      puedeVerFinanzas && items.some((d) => d.valorInventario !== undefined);
    const valorTotalInventario = tieneValorizacion
      ? Number(items.reduce((acc, d) => acc + (d.valorInventario ?? 0), 0).toFixed(2))
      : undefined;
    const itemsFinales = args.limite ? items.slice(0, args.limite) : items;

    return Result.ok({
      modo: 'inventario_completo',
      sucursalConsultada: sucursalUnicaResuelta,
      categoriaConsultada: categoriaNombreDetectado,
      totalProductos,
      totalUnidades,
      enAlerta,
      agotados,
      ...(valorTotalInventario !== undefined ? { valorTotalInventario } : {}),
      items: itemsFinales,
    });
  },

  formateador: (res: ResultadoConsultaStockMcp): string => {
    if (res.items.length === 0) {
      return 'No se encontraron existencias registradas para los criterios proporcionados.';
    }

    const encabezado = res.productoConsultado
      ? `### 📦 Existencias de ${res.productoConsultado.nombre} (\`${res.productoConsultado.sku}\`)`
      : res.sucursalConsultada
      ? `### 📦 Inventario de ${res.sucursalConsultada.nombre}`
      : '### 📦 Inventario Global por Sucursal';

    const lineas = [
      `${encabezado}${res.categoriaConsultada ? ` — Categoría: ${res.categoriaConsultada}` : ''}\n`,
      `- **Total registros:** ${res.totalProductos} | **Unidades totales:** ${res.totalUnidades}`,
      `- **En alerta de stock:** ${res.enAlerta} | **Agotados (0 uds):** ${res.agotados}`,
      ...(res.valorTotalInventario !== undefined
        ? [`- **Valor total del inventario (costo):** $${res.valorTotalInventario.toLocaleString('es-CO', { minimumFractionDigits: 2 })}`]
        : []),
      '',
    ];

    for (const d of res.items) {
      const estadoAlerta =
        d.stockActual <= 0
          ? '🔴 **AGOTADO (0 uds)**'
          : d.alertaAbastecimiento
          ? '⚠️ **STOCK BAJO**'
          : '✅ **ÓPTIMO**';

      lineas.push(
        `- **${d.nombre}** (SKU: \`${d.sku}\`)`,
        `  - **Sucursal:** ${d.nombreSucursal} (ID: ${d.sucursalId})`,
        `  - **Stock actual:** ${d.stockActual} unidades | **Mínimo:** ${d.stockMinimo} unidades`,
        ...(d.precioVenta !== undefined ? [`  - **Precio de venta:** $${d.precioVenta.toFixed(2)}`] : []),
        `  - **Estado:** ${estadoAlerta}`,
        '',
      );
    }

    return lineas.join('\n');
  },

  estructurador: (res: ResultadoConsultaStockMcp): McpStructuredData => ({
    tipo: 'tabla',
    titulo: res.productoConsultado
      ? `Stock de ${res.productoConsultado.nombre}`
      : res.sucursalConsultada
      ? `Inventario de ${res.sucursalConsultada.nombre}`
      : 'Inventario consolidado',
    resumen: `${res.totalProductos} registro(s), ${res.totalUnidades} unidad(es) en stock (${res.agotados} agotado(s)).`,
    metricas: [
      { key: 'totalProductos', label: 'Registros', valor: res.totalProductos, format: 'numero' },
      { key: 'totalUnidades', label: 'Unidades totales', valor: res.totalUnidades, format: 'numero' },
      { key: 'enAlerta', label: 'En alerta', valor: res.enAlerta, format: 'numero' },
      { key: 'agotados', label: 'Agotados', valor: res.agotados, format: 'numero' },
      ...(res.valorTotalInventario !== undefined
        ? [
            {
              key: 'valorTotalInventario',
              label: 'Valor inventario (costo)',
              valor: res.valorTotalInventario,
              format: 'moneda' as const,
              esFinanciero: true,
            },
          ]
        : []),
    ],
    columnas: [
      { key: 'sku', label: 'SKU', format: 'codigo' },
      { key: 'nombre', label: 'Producto', format: 'texto' },
      { key: 'nombreSucursal', label: 'Sucursal', format: 'texto' },
      { key: 'stockActual', label: 'Stock actual', format: 'numero', align: 'right' },
      { key: 'stockMinimo', label: 'Stock mínimo', format: 'numero', align: 'right' },
      { key: 'estadoStock', label: 'Estado', format: 'estado', align: 'center' },
    ],
    filas: res.items.map((d) => ({
      sku: d.sku,
      nombre: d.nombre,
      nombreSucursal: d.nombreSucursal,
      stockActual: d.stockActual,
      stockMinimo: d.stockMinimo,
      estadoStock:
        d.stockActual <= 0 ? 'Agotado' : d.alertaAbastecimiento ? 'Stock bajo' : 'Óptimo',
    })),
    metadatos: {
      sucursalResuelta: res.sucursalConsultada ?? { id: 'todas', nombre: 'Todas las sucursales' },
      totalRegistros: res.totalProductos,
      filtrosAplicados: {
        modo: res.modo,
        ...(res.productoConsultado ? { producto: res.productoConsultado.nombre } : {}),
        ...(res.categoriaConsultada ? { categoria: res.categoriaConsultada } : {}),
      },
    },
  }),
};
