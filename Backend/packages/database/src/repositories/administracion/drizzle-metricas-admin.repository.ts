import { and, asc, desc, eq, gte, inArray, isNull, lte, sql, type SQL } from 'drizzle-orm';
import { Database } from '../../client.ts';
import { empleados, sucursales } from '../../schema/administracion.schema.ts';
import { facturas, factura_items, factura_pagos, devoluciones_ventas } from '../../schema/facturacion.schema.ts';
import { categorias, inventario_sucursal, movimientos_inventario, productos } from '../../schema/inventario.schema.ts';
import { usuarios } from '../../schema/autenticacion.schema.ts';
import type {
  ExistenciaSucursalItem,
  FiltroComparativoInventario,
  FiltroDevolucionesAnulaciones,
  FiltroMetricasGanancias,
  FiltroRankingProductos,
  FiltroRankingVendedores,
  FiltroRendimientoSucursales,
  FiltroTendenciasVentas,
  FiltroVentasMetodoPago,
  IMetricasAdminRepository,
  IResumenOrganizacionRepository,
  ItemComparativoInventario,
  ItemDevolucionRango,
  ItemFacturaAnuladaRango,
  ItemRankingProducto,
  ItemRankingVendedor,
  ItemVentaMetodoPago,
  MetricasGanancias,
  PuntoTendenciaVenta,
  RendimientoSucursal,
  ResumenDevolucionesAnulaciones,
  ResumenOrganizacion,
} from '@inventa/core';

export class DrizzleMetricasAdminRepository
  implements IMetricasAdminRepository, IResumenOrganizacionRepository {
  constructor(private readonly db: Database) {}

  public async obtenerMetricasGanancias(filtro: FiltroMetricasGanancias): Promise<MetricasGanancias> {
    const condicionesFacturas: SQL[] = [
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
    ];

    if (filtro.sucursalId !== undefined) {
      condicionesFacturas.push(eq(facturas.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condicionesFacturas.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condicionesFacturas.push(lte(facturas.fecha, filtro.hasta));
    }

    // 1. Ingresos totales y cantidad de facturas emitidas
    const [facturasAgg] = await this.db
      .select({
        ingresosTotales: sql<string>`COALESCE(SUM(${facturas.total}), '0.00')`,
        totalFacturas: sql<number>`COUNT(${facturas.id_factura})`,
      })
      .from(facturas)
      .where(and(...condicionesFacturas));

    // 2. Reembolsos por devoluciones de venta en el período y sucursal vinculadas a facturas emitidas
    const condicionesDevoluciones: SQL[] = [
      isNull(devoluciones_ventas.deleted_at),
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
    ];
    if (filtro.sucursalId !== undefined) {
      condicionesDevoluciones.push(eq(facturas.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condicionesDevoluciones.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condicionesDevoluciones.push(lte(facturas.fecha, filtro.hasta));
    }

    const [devolucionesAgg] = await this.db
      .select({
        totalDevoluciones: sql<string>`COALESCE(SUM(${devoluciones_ventas.monto_reembolso}), '0.00')`,
      })
      .from(devoluciones_ventas)
      .innerJoin(facturas, eq(devoluciones_ventas.factura_id, facturas.id_factura))
      .where(and(...condicionesDevoluciones));

    // 3. Costo total de los productos vendidos
    const condicionesItems: SQL[] = [
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
      isNull(factura_items.deleted_at),
    ];
    if (filtro.sucursalId !== undefined) {
      condicionesItems.push(eq(facturas.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condicionesItems.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condicionesItems.push(lte(facturas.fecha, filtro.hasta));
    }

    const [costoAgg] = await this.db
      .select({
        costoTotal: sql<string>`COALESCE(SUM(${factura_items.cantidad} * ${productos.precio_compra}), '0.00')`,
      })
      .from(factura_items)
      .innerJoin(facturas, eq(factura_items.factura_id, facturas.id_factura))
      .innerJoin(productos, eq(factura_items.producto_id, productos.id_producto))
      .where(and(...condicionesItems));

    // 4. Costo de mercancía restituida por devoluciones con reingreso de stock
    const [costoDevolucionesAgg] = await this.db
      .select({
        costoDevuelto: sql<string>`COALESCE(SUM(${devoluciones_ventas.cantidad} * ${productos.precio_compra}), '0.00')`,
      })
      .from(devoluciones_ventas)
      .innerJoin(facturas, eq(devoluciones_ventas.factura_id, facturas.id_factura))
      .innerJoin(factura_items, eq(devoluciones_ventas.factura_item_id, factura_items.id_factura_item))
      .innerJoin(productos, eq(factura_items.producto_id, productos.id_producto))
      .where(and(...condicionesDevoluciones, eq(devoluciones_ventas.reingresa_stock, 1)));

    const ingresosBrutos = Number(Number(facturasAgg?.ingresosTotales ?? 0).toFixed(2));
    const totalDevoluciones = Number(Number(devolucionesAgg?.totalDevoluciones ?? 0).toFixed(2));
    const ingresosTotales = Math.max(0, Number((ingresosBrutos - totalDevoluciones).toFixed(2)));

    const costoBruto = Number(Number(costoAgg?.costoTotal ?? 0).toFixed(2));
    const costoDevuelto = Number(Number(costoDevolucionesAgg?.costoDevuelto ?? 0).toFixed(2));
    const costoTotal = Math.max(0, Number((costoBruto - costoDevuelto).toFixed(2)));

    const gananciaNeta = Number((ingresosTotales - costoTotal).toFixed(2));
    const margenPorcentaje = ingresosTotales > 0
      ? Number(((gananciaNeta / ingresosTotales) * 100).toFixed(2))
      : 0;
    const totalFacturas = Number(facturasAgg?.totalFacturas ?? 0);
    const ticketPromedio = totalFacturas > 0
      ? Number((ingresosTotales / totalFacturas).toFixed(2))
      : 0;

    return {
      ingresosTotales,
      costoTotal,
      gananciaNeta,
      margenPorcentaje,
      totalFacturas,
      ticketPromedio,
    };
  }

  public async obtenerTendenciasVentas(filtro: FiltroTendenciasVentas): Promise<PuntoTendenciaVenta[]> {
    const formatoSql = filtro.agrupacion === 'dia'
      ? sql`DATE_FORMAT(${facturas.fecha}, '%Y-%m-%d')`
      : filtro.agrupacion === 'mes'
      ? sql`DATE_FORMAT(${facturas.fecha}, '%Y-%m')`
      : sql`CONCAT(YEAR(${facturas.fecha}), '-W', LPAD(WEEK(${facturas.fecha}, 1), 2, '0'))`;

    const formatoDevolucionesSql = filtro.agrupacion === 'dia'
      ? sql`DATE_FORMAT(${devoluciones_ventas.fecha}, '%Y-%m-%d')`
      : filtro.agrupacion === 'mes'
      ? sql`DATE_FORMAT(${devoluciones_ventas.fecha}, '%Y-%m')`
      : sql`CONCAT(YEAR(${devoluciones_ventas.fecha}), '-W', LPAD(WEEK(${devoluciones_ventas.fecha}, 1), 2, '0'))`;

    const condiciones: SQL[] = [
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
      isNull(factura_items.deleted_at),
    ];
    if (filtro.sucursalId !== undefined) {
      condiciones.push(eq(facturas.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condiciones.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condiciones.push(lte(facturas.fecha, filtro.hasta));
    }

    const rows = await this.db
      .select({
        periodo: sql<string>`${formatoSql}`,
        totalVentas: sql<string>`COALESCE(SUM(${factura_items.subtotal}), '0.00')`,
        costoTotal: sql<string>`COALESCE(SUM(${factura_items.cantidad} * ${productos.precio_compra}), '0.00')`,
        cantidadFacturas: sql<number>`COUNT(DISTINCT ${facturas.id_factura})`,
      })
      .from(facturas)
      .innerJoin(factura_items, eq(facturas.id_factura, factura_items.factura_id))
      .innerJoin(productos, eq(factura_items.producto_id, productos.id_producto))
      .where(and(...condiciones))
      .groupBy(sql`${formatoSql}`)
      .orderBy(asc(sql`${formatoSql}`));

    // Devoluciones agrupadas por el mismo período de la factura emitida
    const condicionesDevoluciones: SQL[] = [
      isNull(devoluciones_ventas.deleted_at),
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
    ];
    if (filtro.sucursalId !== undefined) {
      condicionesDevoluciones.push(eq(facturas.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condicionesDevoluciones.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condicionesDevoluciones.push(lte(facturas.fecha, filtro.hasta));
    }

    const devolucionesRows = await this.db
      .select({
        periodo: sql<string>`${formatoSql}`,
        totalDevuelto: sql<string>`COALESCE(SUM(${devoluciones_ventas.monto_reembolso}), '0.00')`,
      })
      .from(devoluciones_ventas)
      .innerJoin(facturas, eq(devoluciones_ventas.factura_id, facturas.id_factura))
      .where(and(...condicionesDevoluciones))
      .groupBy(sql`${formatoSql}`);

    const mapaDevoluciones = new Map<string, number>();
    for (const d of devolucionesRows) {
      mapaDevoluciones.set(d.periodo, Number(d.totalDevuelto));
    }

    return rows.map((r) => {
      const ventasBrutas = Number(Number(r.totalVentas).toFixed(2));
      const devuelto = mapaDevoluciones.get(r.periodo) ?? 0;
      const ventas = Math.max(0, Number((ventasBrutas - devuelto).toFixed(2)));
      const costo = Number(Number(r.costoTotal).toFixed(2));
      return {
        periodo: r.periodo,
        totalVentas: ventas,
        totalGanancias: Number((ventas - costo).toFixed(2)),
        cantidadFacturas: Number(r.cantidadFacturas),
      };
    });
  }

  public async obtenerRendimientoSucursales(filtro: FiltroRendimientoSucursales): Promise<RendimientoSucursal[]> {
    const condicionesSucursales: SQL[] = [
      eq(sucursales.is_active, 1),
    ];
    if (filtro.sucursalIds && filtro.sucursalIds.length > 0) {
      condicionesSucursales.push(inArray(sucursales.id_sucursal, filtro.sucursalIds));
    }

    const condicionesJoinFacturas: SQL[] = [
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
    ];
    if (filtro.desde !== undefined) {
      condicionesJoinFacturas.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condicionesJoinFacturas.push(lte(facturas.fecha, filtro.hasta));
    }

    const rows = await this.db
      .select({
        sucursalId: sucursales.id_sucursal,
        nombreSucursal: sucursales.nombre,
        totalVentas: sql<string>`COALESCE(SUM(${facturas.total}), '0.00')`,
        totalFacturas: sql<number>`COUNT(${facturas.id_factura})`,
      })
      .from(sucursales)
      .leftJoin(
        facturas,
        and(
          eq(sucursales.id_sucursal, facturas.sucursal_id),
          ...condicionesJoinFacturas,
        ),
      )
      .where(and(...condicionesSucursales))
      .groupBy(sucursales.id_sucursal, sucursales.nombre)
      .orderBy(desc(sql`SUM(${facturas.total})`));

    // Costo bruto de mercancía vendida por sucursal
    const condicionesCostoSedes: SQL[] = [
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
      isNull(factura_items.deleted_at),
    ];
    if (filtro.sucursalIds && filtro.sucursalIds.length > 0) {
      condicionesCostoSedes.push(inArray(facturas.sucursal_id, filtro.sucursalIds));
    }
    if (filtro.desde !== undefined) {
      condicionesCostoSedes.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condicionesCostoSedes.push(lte(facturas.fecha, filtro.hasta));
    }

    const costoSedes = await this.db
      .select({
        sucursalId: facturas.sucursal_id,
        costoTotal: sql<string>`COALESCE(SUM(${factura_items.cantidad} * ${productos.precio_compra}), '0.00')`,
      })
      .from(factura_items)
      .innerJoin(facturas, eq(factura_items.factura_id, facturas.id_factura))
      .innerJoin(productos, eq(factura_items.producto_id, productos.id_producto))
      .where(and(...condicionesCostoSedes))
      .groupBy(facturas.sucursal_id);

    const mapaCostoSedes = new Map<number, number>();
    for (const c of costoSedes) {
      mapaCostoSedes.set(c.sucursalId, Number(c.costoTotal));
    }

    // Devoluciones por sucursal en el período vinculadas a facturas emitidas
    const condicionesDevolucionesSedes: SQL[] = [
      isNull(devoluciones_ventas.deleted_at),
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
    ];
    if (filtro.sucursalIds && filtro.sucursalIds.length > 0) {
      condicionesDevolucionesSedes.push(inArray(facturas.sucursal_id, filtro.sucursalIds));
    }
    if (filtro.desde !== undefined) {
      condicionesDevolucionesSedes.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condicionesDevolucionesSedes.push(lte(facturas.fecha, filtro.hasta));
    }

    const devolucionesSedes = await this.db
      .select({
        sucursalId: facturas.sucursal_id,
        totalDevuelto: sql<string>`COALESCE(SUM(${devoluciones_ventas.monto_reembolso}), '0.00')`,
      })
      .from(devoluciones_ventas)
      .innerJoin(facturas, eq(devoluciones_ventas.factura_id, facturas.id_factura))
      .where(and(...condicionesDevolucionesSedes))
      .groupBy(facturas.sucursal_id);

    const mapaDevolucionesSedes = new Map<number, number>();
    for (const d of devolucionesSedes) {
      mapaDevolucionesSedes.set(d.sucursalId, Number(d.totalDevuelto));
    }

    // Costo de mercancía restituida por devoluciones con reingreso de stock por sucursal
    const costoDevolucionesSedes = await this.db
      .select({
        sucursalId: facturas.sucursal_id,
        costoDevuelto: sql<string>`COALESCE(SUM(${devoluciones_ventas.cantidad} * ${productos.precio_compra}), '0.00')`,
      })
      .from(devoluciones_ventas)
      .innerJoin(facturas, eq(devoluciones_ventas.factura_id, facturas.id_factura))
      .innerJoin(factura_items, eq(devoluciones_ventas.factura_item_id, factura_items.id_factura_item))
      .innerJoin(productos, eq(factura_items.producto_id, productos.id_producto))
      .where(and(...condicionesDevolucionesSedes, eq(devoluciones_ventas.reingresa_stock, 1)))
      .groupBy(facturas.sucursal_id);

    const mapaCostoDevolucionesSedes = new Map<number, number>();
    for (const cd of costoDevolucionesSedes) {
      mapaCostoDevolucionesSedes.set(cd.sucursalId, Number(cd.costoDevuelto));
    }

    return rows.map((r) => {
      const ventasBrutas = Number(Number(r.totalVentas).toFixed(2));
      const totalDevuelto = mapaDevolucionesSedes.get(r.sucursalId) ?? 0;
      const totalVentas = Math.max(0, Number((ventasBrutas - totalDevuelto).toFixed(2)));
      const costoBruto = Number((mapaCostoSedes.get(r.sucursalId) ?? 0).toFixed(2));
      const costoDevuelto = Number((mapaCostoDevolucionesSedes.get(r.sucursalId) ?? 0).toFixed(2));
      const costoTotal = Math.max(0, Number((costoBruto - costoDevuelto).toFixed(2)));
      const totalFacturas = Number(r.totalFacturas);
      return {
        sucursalId: r.sucursalId,
        nombreSucursal: r.nombreSucursal,
        totalVentas,
        totalFacturas,
        ticketPromedio: totalFacturas > 0 ? Number((totalVentas / totalFacturas).toFixed(2)) : 0,
        gananciaNeta: Number((totalVentas - costoTotal).toFixed(2)),
      };
    });
  }

  public async obtenerRankingProductos(filtro: FiltroRankingProductos): Promise<ItemRankingProducto[]> {
    const condicionesFacturas: SQL[] = [
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
    ];
    if (filtro.sucursalId !== undefined) {
      condicionesFacturas.push(eq(facturas.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condicionesFacturas.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condicionesFacturas.push(lte(facturas.fecha, filtro.hasta));
    }

    const orderDirection = filtro.orden === 'mas_vendidos' ? desc : asc;
    const esSinMovimiento = filtro.orden === 'sin_movimiento';

    const condicionesMovimientos: SQL[] = [];
    if (filtro.sucursalId !== undefined) {
      condicionesMovimientos.push(eq(movimientos_inventario.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condicionesMovimientos.push(gte(movimientos_inventario.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condicionesMovimientos.push(lte(movimientos_inventario.fecha, filtro.hasta));
    }

    if (esSinMovimiento) {
      const queryBase = this.db
        .select({
          productoId: productos.id_producto,
          sku: productos.sku,
          nombre: productos.nombre,
          cantidadVendida: sql<number>`COALESCE(SUM(${factura_items.cantidad}), 0)`,
          totalMovimientos: sql<number>`COUNT(DISTINCT ${movimientos_inventario.id_movimiento_inventario})`,
          ultimoMovimiento: sql<string | null>`MAX(${movimientos_inventario.fecha})`,
        })
        .from(productos)
        .leftJoin(
          factura_items,
          and(
            eq(productos.id_producto, factura_items.producto_id),
            isNull(factura_items.deleted_at),
          ),
        )
        .leftJoin(
          facturas,
          and(
            eq(factura_items.factura_id, facturas.id_factura),
            ...condicionesFacturas,
          ),
        )
        .leftJoin(
          movimientos_inventario,
          and(
            eq(productos.id_producto, movimientos_inventario.producto_id),
            ...condicionesMovimientos,
          ),
        )
        .where(eq(productos.is_active, 1))
        .groupBy(productos.id_producto, productos.sku, productos.nombre)
        .having(
          sql`COALESCE(SUM(${factura_items.cantidad}), 0) = 0 AND COUNT(DISTINCT ${movimientos_inventario.id_movimiento_inventario}) = 0`,
        )
        .orderBy(asc(productos.nombre))
        .limit(filtro.limite ?? 25);

      const rowsSinMov = await queryBase;

      return rowsSinMov.map((r) => ({
        productoId: r.productoId,
        sku: r.sku,
        nombre: r.nombre,
        cantidadVendida: 0,
        totalRecaudado: 0,
        gananciaGenerada: 0,
        ultimoMovimiento: r.ultimoMovimiento ? String(r.ultimoMovimiento) : null,
      }));
    }

    const rows = await this.db
      .select({
        productoId: productos.id_producto,
        sku: productos.sku,
        nombre: productos.nombre,
        cantidadVendida: sql<number>`COALESCE(SUM(${factura_items.cantidad}), 0)`,
        totalRecaudado: sql<string>`COALESCE(SUM(${factura_items.subtotal}), '0.00')`,
        costoTotal: sql<string>`COALESCE(SUM(${factura_items.cantidad} * ${productos.precio_compra}), '0.00')`,
      })
      .from(productos)
      .leftJoin(
        factura_items,
        and(
          eq(productos.id_producto, factura_items.producto_id),
          isNull(factura_items.deleted_at),
        ),
      )
      .leftJoin(
        facturas,
        and(
          eq(factura_items.factura_id, facturas.id_factura),
          ...condicionesFacturas,
        ),
      )
      .where(eq(productos.is_active, 1))
      .groupBy(productos.id_producto, productos.sku, productos.nombre)
      .orderBy(orderDirection(sql`SUM(${factura_items.cantidad})`), orderDirection(sql`SUM(${factura_items.subtotal})`))
      .limit(filtro.limite ?? 10);

    return rows.map((r) => {
      const totalRecaudado = Number(Number(r.totalRecaudado).toFixed(2));
      const costoTotal = Number(Number(r.costoTotal).toFixed(2));
      return {
        productoId: r.productoId,
        sku: r.sku,
        nombre: r.nombre,
        cantidadVendida: Number(r.cantidadVendida),
        totalRecaudado,
        gananciaGenerada: Number((totalRecaudado - costoTotal).toFixed(2)),
      };
    });
  }

  public async obtenerComparativoInventario(filtro: FiltroComparativoInventario): Promise<ItemComparativoInventario[]> {
    const condicionesProductos: SQL[] = [
      eq(productos.is_active, 1),
    ];
    if (filtro.productoId) {
      condicionesProductos.push(eq(productos.id_producto, filtro.productoId));
    }
    if (filtro.categoriaId) {
      condicionesProductos.push(eq(productos.categoria_id, filtro.categoriaId));
    }

    const condicionesSucursales: SQL[] = [
      eq(sucursales.is_active, 1),
    ];
    if (filtro.sucursalIds && filtro.sucursalIds.length > 0) {
      condicionesSucursales.push(inArray(sucursales.id_sucursal, filtro.sucursalIds));
    }

    // 1. Obtener sucursales activas involucradas
    const sedes = await this.db
      .select({
        id: sucursales.id_sucursal,
        nombre: sucursales.nombre,
      })
      .from(sucursales)
      .where(and(...condicionesSucursales))
      .orderBy(asc(sucursales.id_sucursal));

    if (sedes.length === 0) {
      return [];
    }

    // 2. Obtener productos con categorías
    const prods = await this.db
      .select({
        productoId: productos.id_producto,
        sku: productos.sku,
        nombre: productos.nombre,
        categoriaNombre: categorias.nombre,
      })
      .from(productos)
      .leftJoin(categorias, eq(productos.categoria_id, categorias.id_categoria))
      .where(and(...condicionesProductos))
      .orderBy(asc(productos.nombre));

    if (prods.length === 0) {
      return [];
    }

    // 3. Obtener existencias actuales en inventario_sucursal
    const existenciasRows = await this.db
      .select({
        productoId: inventario_sucursal.producto_id,
        sucursalId: inventario_sucursal.sucursal_id,
        stockActual: inventario_sucursal.stock_actual,
        stockMinimo: inventario_sucursal.stock_minimo,
      })
      .from(inventario_sucursal)
      .where(inArray(inventario_sucursal.sucursal_id, sedes.map((s) => s.id)));

    const mapaExistencias = new Map<string, { stockActual: number; stockMinimo: number }>();
    for (const row of existenciasRows) {
      mapaExistencias.set(`${row.productoId}-${row.sucursalId}`, {
        stockActual: Number(row.stockActual),
        stockMinimo: Number(row.stockMinimo),
      });
    }

    const resultado: ItemComparativoInventario[] = [];

    for (const prod of prods) {
      const existenciasPorSucursal: ExistenciaSucursalItem[] = [];
      let stockTotal = 0;
      let tieneStockBajo = false;

      for (const sede of sedes) {
        const itemStock = mapaExistencias.get(`${prod.productoId}-${sede.id}`) ?? { stockActual: 0, stockMinimo: 0 };
        const actual = itemStock.stockActual;
        const minimo = itemStock.stockMinimo;
        stockTotal += actual;

        let estadoStock: 'critico' | 'bajo' | 'optimo' = 'optimo';
        if (actual <= 0) {
          estadoStock = 'critico';
          tieneStockBajo = true;
        } else if (actual <= minimo) {
          estadoStock = 'bajo';
          tieneStockBajo = true;
        }

        existenciasPorSucursal.push({
          sucursalId: sede.id,
          nombreSucursal: sede.nombre,
          stockActual: actual,
          stockMinimo: minimo,
          estadoStock,
        });
      }

      if (filtro.soloConStockBajo && !tieneStockBajo) {
        continue;
      }

      resultado.push({
        productoId: prod.productoId,
        sku: prod.sku,
        nombre: prod.nombre,
        categoriaNombre: prod.categoriaNombre ?? undefined,
        existenciasPorSucursal,
        stockTotal,
      });
    }

    return resultado;
  }

  public async obtenerResumenOrganizacion(): Promise<ResumenOrganizacion> {
    const [sedes] = await this.db
      .select({
        total: sql<number>`COUNT(*)`,
        activas: sql<number>`COALESCE(SUM(${sucursales.is_active} = 1), 0)`,
      })
      .from(sucursales);

    const [cuentas] = await this.db
      .select({
        total: sql<number>`COUNT(*)`,
        activas: sql<number>`COALESCE(SUM(${usuarios.is_active} = 1), 0)`,
      })
      .from(usuarios);

    return {
      totalSucursales: Number(sedes?.total ?? 0),
      sucursalesActivas: Number(sedes?.activas ?? 0),
      usuariosTotales: Number(cuentas?.total ?? 0),
      usuariosActivos: Number(cuentas?.activas ?? 0),
    };
  }

  public async obtenerRankingVendedores(filtro: FiltroRankingVendedores): Promise<ItemRankingVendedor[]> {
    const condiciones: SQL[] = [
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
    ];
    if (filtro.sucursalId !== undefined) {
      condiciones.push(eq(facturas.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condiciones.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condiciones.push(lte(facturas.fecha, filtro.hasta));
    }

    const rows = await this.db
      .select({
        usuarioId: facturas.usuario_id,
        nombreEmpleado: empleados.nombre,
        email: usuarios.email,
        sucursalId: facturas.sucursal_id,
        sucursalNombre: sucursales.nombre,
        totalFacturas: sql<number>`COUNT(${facturas.id_factura})`,
        totalBruto: sql<string>`COALESCE(SUM(${facturas.total}), '0.00')`,
      })
      .from(facturas)
      .innerJoin(usuarios, eq(facturas.usuario_id, usuarios.id_usuario))
      .leftJoin(empleados, eq(usuarios.empleado_id, empleados.id_empleado))
      .leftJoin(sucursales, eq(facturas.sucursal_id, sucursales.id_sucursal))
      .where(and(...condiciones))
      .groupBy(
        facturas.usuario_id,
        empleados.nombre,
        usuarios.email,
        facturas.sucursal_id,
        sucursales.nombre,
      )
      .orderBy(desc(sql`SUM(${facturas.total})`))
      .limit(filtro.limite ?? 15);

    // Deducción de devoluciones sobre facturas emitidas por vendedor y sucursal
    const devRows = await this.db
      .select({
        usuarioId: facturas.usuario_id,
        sucursalId: facturas.sucursal_id,
        totalDevuelto: sql<string>`COALESCE(SUM(${devoluciones_ventas.monto_reembolso}), '0.00')`,
      })
      .from(devoluciones_ventas)
      .innerJoin(facturas, eq(devoluciones_ventas.factura_id, facturas.id_factura))
      .where(and(...condiciones, isNull(devoluciones_ventas.deleted_at)))
      .groupBy(facturas.usuario_id, facturas.sucursal_id);

    const mapaDev = new Map<string, number>();
    for (const d of devRows) {
      mapaDev.set(`${d.usuarioId}-${d.sucursalId}`, Number(d.totalDevuelto));
    }

    return rows
      .map((r) => {
        const bruto = Number(Number(r.totalBruto).toFixed(2));
        const devuelto = mapaDev.get(`${r.usuarioId}-${r.sucursalId}`) ?? 0;
        const totalVentas = Math.max(0, Number((bruto - devuelto).toFixed(2)));
        const totalFacturas = Number(r.totalFacturas);
        return {
          usuarioId: r.usuarioId,
          nombre: r.nombreEmpleado ?? r.email.split('@')[0],
          email: r.email,
          sucursalId: r.sucursalId,
          sucursalNombre: r.sucursalNombre ?? null,
          totalFacturas,
          totalVentas,
          ticketPromedio: totalFacturas > 0 ? Number((totalVentas / totalFacturas).toFixed(2)) : 0,
        };
      })
      .sort((a, b) => b.totalVentas - a.totalVentas || b.totalFacturas - a.totalFacturas);
  }

  public async obtenerVentasPorMetodoPago(filtro: FiltroVentasMetodoPago): Promise<ItemVentaMetodoPago[]> {
    const condicionesFacturas: SQL[] = [
      eq(facturas.estado, 'emitida'),
      isNull(facturas.deleted_at),
    ];
    if (filtro.sucursalId !== undefined) {
      condicionesFacturas.push(eq(facturas.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condicionesFacturas.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condicionesFacturas.push(lte(facturas.fecha, filtro.hasta));
    }

    const devolucionesPorFacturaRows = await this.db
      .select({
        facturaId: devoluciones_ventas.factura_id,
        montoDevuelto: sql<string>`COALESCE(SUM(${devoluciones_ventas.monto_reembolso}), '0.00')`,
      })
      .from(devoluciones_ventas)
      .innerJoin(facturas, eq(devoluciones_ventas.factura_id, facturas.id_factura))
      .where(and(...condicionesFacturas, isNull(devoluciones_ventas.deleted_at)))
      .groupBy(devoluciones_ventas.factura_id);

    const mapaDevPorFactura = new Map<string, number>();
    for (const row of devolucionesPorFacturaRows) {
      mapaDevPorFactura.set(row.facturaId, Number(row.montoDevuelto));
    }

    const pagosRows = await this.db
      .select({
        facturaId: facturas.id_factura,
        totalFactura: facturas.total,
        medioPago: factura_pagos.medio_pago,
        monto: factura_pagos.monto,
      })
      .from(factura_pagos)
      .innerJoin(facturas, eq(factura_pagos.factura_id, facturas.id_factura))
      .where(and(...condicionesFacturas));

    const acumuladoMetodos = new Map<string, { monto: number; cantidadTransacciones: number }>();
    let totalVendido = 0;

    for (const p of pagosRows) {
      const totalFac = Number(p.totalFactura);
      const devFac = mapaDevPorFactura.get(p.facturaId) ?? 0;
      const factorNeto = totalFac > 0 ? Math.max(0, totalFac - devFac) / totalFac : 1;
      const montoNeto = Number((Number(p.monto) * factorNeto).toFixed(2));
      totalVendido = Number((totalVendido + montoNeto).toFixed(2));

      const actual = acumuladoMetodos.get(p.medioPago) ?? { monto: 0, cantidadTransacciones: 0 };
      actual.monto = Number((actual.monto + montoNeto).toFixed(2));
      actual.cantidadTransacciones += 1;
      acumuladoMetodos.set(p.medioPago, actual);
    }

    return Array.from(acumuladoMetodos.entries())
      .sort((a, b) => b[1].monto - a[1].monto)
      .map(([medioPago, info]) => {
        const monto = Number(info.monto.toFixed(2));
        const porcentaje = totalVendido > 0 ? Number(((monto / totalVendido) * 100).toFixed(1)) : 0;
        return {
          medioPago,
          monto,
          cantidadTransacciones: info.cantidadTransacciones,
          porcentaje,
        };
      });
  }

  public async obtenerDevolucionesAnulaciones(
    filtro: FiltroDevolucionesAnulaciones,
  ): Promise<ResumenDevolucionesAnulaciones> {
    const limite = filtro.limite ?? 50;

    // 1. Devoluciones de venta en el rango
    const condDevoluciones: SQL[] = [
      isNull(devoluciones_ventas.deleted_at),
      isNull(facturas.deleted_at),
    ];
    if (filtro.sucursalId !== undefined) {
      condDevoluciones.push(eq(facturas.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condDevoluciones.push(gte(devoluciones_ventas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condDevoluciones.push(lte(devoluciones_ventas.fecha, filtro.hasta));
    }

    const [devAgg] = await this.db
      .select({
        total: sql<number>`COUNT(${devoluciones_ventas.id_devolucion_venta})`,
        montoTotal: sql<string>`COALESCE(SUM(${devoluciones_ventas.monto_reembolso}), '0.00')`,
      })
      .from(devoluciones_ventas)
      .innerJoin(facturas, eq(devoluciones_ventas.factura_id, facturas.id_factura))
      .where(and(...condDevoluciones));

    const devRows = await this.db
      .select({
        id: devoluciones_ventas.id_devolucion_venta,
        facturaId: devoluciones_ventas.factura_id,
        consecutivoFactura: facturas.consecutivo,
        sucursalId: facturas.sucursal_id,
        sucursalNombre: sucursales.nombre,
        productoId: factura_items.producto_id,
        productoNombre: productos.nombre,
        cantidad: devoluciones_ventas.cantidad,
        montoReembolso: devoluciones_ventas.monto_reembolso,
        motivo: devoluciones_ventas.motivo,
        reingresaStock: devoluciones_ventas.reingresa_stock,
        fecha: devoluciones_ventas.fecha,
      })
      .from(devoluciones_ventas)
      .innerJoin(facturas, eq(devoluciones_ventas.factura_id, facturas.id_factura))
      .leftJoin(sucursales, eq(facturas.sucursal_id, sucursales.id_sucursal))
      .leftJoin(factura_items, eq(devoluciones_ventas.factura_item_id, factura_items.id_factura_item))
      .leftJoin(productos, eq(factura_items.producto_id, productos.id_producto))
      .where(and(...condDevoluciones))
      .orderBy(desc(devoluciones_ventas.fecha))
      .limit(limite);

    // 2. Facturas anuladas en el rango
    const condAnuladas: SQL[] = [
      eq(facturas.estado, 'anulada'),
      isNull(facturas.deleted_at),
    ];
    if (filtro.sucursalId !== undefined) {
      condAnuladas.push(eq(facturas.sucursal_id, filtro.sucursalId));
    }
    if (filtro.desde !== undefined) {
      condAnuladas.push(gte(facturas.fecha, filtro.desde));
    }
    if (filtro.hasta !== undefined) {
      condAnuladas.push(lte(facturas.fecha, filtro.hasta));
    }

    const [anuladasAgg] = await this.db
      .select({
        total: sql<number>`COUNT(${facturas.id_factura})`,
        montoTotal: sql<string>`COALESCE(SUM(${facturas.total}), '0.00')`,
      })
      .from(facturas)
      .where(and(...condAnuladas));

    const anuladasRows = await this.db
      .select({
        id: facturas.id_factura,
        consecutivo: facturas.consecutivo,
        sucursalId: facturas.sucursal_id,
        sucursalNombre: sucursales.nombre,
        total: facturas.total,
        fecha: facturas.fecha,
      })
      .from(facturas)
      .leftJoin(sucursales, eq(facturas.sucursal_id, sucursales.id_sucursal))
      .where(and(...condAnuladas))
      .orderBy(desc(facturas.fecha))
      .limit(limite);

    const devoluciones: ItemDevolucionRango[] = devRows.map((d) => ({
      id: d.id,
      facturaId: d.facturaId,
      consecutivoFactura: Number(d.consecutivoFactura),
      sucursalId: d.sucursalId,
      sucursalNombre: d.sucursalNombre ?? null,
      productoId: d.productoId ?? undefined,
      productoNombre: d.productoNombre ?? null,
      cantidad: Number(d.cantidad),
      montoReembolso: Number(Number(d.montoReembolso).toFixed(2)),
      motivo: d.motivo,
      reingresaStock: Number(d.reingresaStock) === 1,
      fecha: d.fecha instanceof Date ? d.fecha.toISOString() : String(d.fecha),
    }));

    const anuladas: ItemFacturaAnuladaRango[] = anuladasRows.map((a) => ({
      id: a.id,
      consecutivo: Number(a.consecutivo),
      sucursalId: a.sucursalId,
      sucursalNombre: a.sucursalNombre ?? null,
      total: Number(Number(a.total).toFixed(2)),
      fecha: a.fecha instanceof Date ? a.fecha.toISOString() : String(a.fecha),
    }));

    return {
      totalDevoluciones: Number(devAgg?.total ?? 0),
      montoTotalDevoluciones: Number(Number(devAgg?.montoTotal ?? 0).toFixed(2)),
      totalAnuladas: Number(anuladasAgg?.total ?? 0),
      montoTotalAnuladas: Number(Number(anuladasAgg?.montoTotal ?? 0).toFixed(2)),
      devoluciones,
      anuladas,
    };
  }
}
