import { assertEquals } from 'jsr:@std/assert';
import {
  AlertaStock,
  CompararSucursalesUseCase,
  ConsultarAlertasStockUseCase,
  ConsultarDevolucionesAnulacionesUseCase,
  ConsultarRankingVendedoresUseCase,
  ConsultarRendimientoSucursalesUseCase,
  ConsultarVentasPorMetodoPagoUseCase,
  Empleado,
  IAlertaStockRepository,
  IEmpleadoRepository,
  IMetricasAdminRepository,
  IRolRepository,
  ISucursalesAutorizadasRepository,
  IUsuarioRepository,
  ListarEmpleadosUseCase,
  PERMISO_ALCANCE_GLOBAL,
  ResolverAlcanceSucursalUseCase,
  Usuario,
} from '../../mod.ts';

function crearContextoFase2(opciones: { global: boolean; sucursales: number[] }) {
  const usuario = new Usuario('u-1', 'admin@inventa.local', 'hash', 2, true, false, null);

  const usuarios: IUsuarioRepository = {
    findByEmail: () => Promise.resolve(usuario),
    findById: () => Promise.resolve(usuario),
  };

  const roles: IRolRepository = {
    obtenerPermisosDeRol: () =>
      Promise.resolve(opciones.global ? [PERMISO_ALCANCE_GLOBAL] : ['administracion:ver-metricas-sucursal']),
  };

  const autorizadas: ISucursalesAutorizadasRepository = {
    obtenerIdsAutorizados: () => Promise.resolve(opciones.sucursales),
  };

  const llamadasVendedores: any[] = [];
  const llamadasMetodoPago: any[] = [];
  const llamadasDevoluciones: any[] = [];

  const metricasRepo: IMetricasAdminRepository = {
    obtenerMetricasGanancias: () =>
      Promise.resolve({
        ingresosTotales: 0,
        costoTotal: 0,
        gananciaNeta: 0,
        margenPorcentaje: 0,
        totalFacturas: 0,
        ticketPromedio: 0,
      }),
    obtenerTendenciasVentas: () => Promise.resolve([]),
    obtenerRendimientoSucursales: () =>
      Promise.resolve([
        {
          sucursalId: 1,
          nombreSucursal: 'Sede Principal',
          totalVentas: 2000000,
          totalFacturas: 40,
          ticketPromedio: 50000,
          gananciaNeta: 800000,
        },
        {
          sucursalId: 2,
          nombreSucursal: 'Sucursal Norte',
          totalVentas: 1200000,
          totalFacturas: 30,
          ticketPromedio: 40000,
          gananciaNeta: 450000,
        },
      ]),
    obtenerRankingProductos: () => Promise.resolve([]),
    obtenerComparativoInventario: () => Promise.resolve([]),
    obtenerRankingVendedores: (f) => {
      llamadasVendedores.push(f);
      return Promise.resolve([
        {
          usuarioId: 'usr-v1',
          nombre: 'Sofía Vendedora',
          email: 'sofia@inventa.local',
          sucursalId: f.sucursalId ?? 1,
          sucursalNombre: 'Sede Principal',
          totalFacturas: 25,
          totalVentas: 1500000,
          ticketPromedio: 60000,
        },
      ]);
    },
    obtenerVentasPorMetodoPago: (f) => {
      llamadasMetodoPago.push(f);
      return Promise.resolve([
        { medioPago: 'efectivo', monto: 900000, cantidadTransacciones: 20, porcentaje: 60 },
        { medioPago: 'tarjeta', monto: 600000, cantidadTransacciones: 10, porcentaje: 40 },
      ]);
    },
    obtenerDevolucionesAnulaciones: (f) => {
      llamadasDevoluciones.push(f);
      return Promise.resolve({
        totalDevoluciones: 2,
        montoTotalDevoluciones: 150000,
        totalAnuladas: 1,
        montoTotalAnuladas: 80000,
        devoluciones: [
          {
            id: 'dev-1',
            facturaId: 'fac-1',
            consecutivoFactura: 101,
            sucursalId: f.sucursalId ?? 1,
            sucursalNombre: 'Sede Principal',
            productoNombre: 'Taladro 500W',
            cantidad: 1,
            montoReembolso: 150000,
            motivo: 'Defecto de fábrica',
            reingresaStock: false,
            fecha: '2026-10-15T14:00:00.000Z',
          },
        ],
        anuladas: [
          {
            id: 'fac-2',
            consecutivo: 102,
            sucursalId: f.sucursalId ?? 1,
            sucursalNombre: 'Sede Principal',
            total: 80000,
            fecha: '2026-10-16T10:00:00.000Z',
          },
        ],
      });
    },
  };

  const empleadoRepo: IEmpleadoRepository = {
    listar: (f) => {
      const todos = [
        new Empleado('e-1', 'CC', '1001', 'Ana', null, null, 'Cajera', null, null, 1, 'Sede Principal', '2025-01-01', 1500000, true),
        new Empleado('e-2', 'CC', '1002', 'Luis', null, null, 'Bodega', null, null, 1, 'Sede Principal', '2025-01-01', 1500000, false),
        new Empleado('e-3', 'CC', '1003', 'Pedro', null, null, 'Cajero', null, null, 2, 'Sucursal Norte', '2025-01-01', 1500000, true),
      ];
      return Promise.resolve(
        todos.filter((e) => (f?.sucursalId !== undefined ? e.sucursalId === f.sucursalId : true)),
      );
    },
    findById: () => Promise.resolve(null),
    actualizarDatos: () => Promise.resolve(null as any),
  };

  const alertaStockRepo: IAlertaStockRepository = {
    listar: (f) => {
      const todas = [
        new AlertaStock('p-1', 'SKU-1', 'Martillo', 1, 'Sede Principal', 0, 5),
        new AlertaStock('p-2', 'SKU-2', 'Destornillador', 1, 'Sede Principal', 2, 5),
        new AlertaStock('p-3', 'SKU-3', 'Alicate', 2, 'Sucursal Norte', 1, 5),
      ];
      const filtradas = todas.filter((a) =>
        f.sucursalIds ? f.sucursalIds.includes(a.sucursalId) : true,
      );
      return Promise.resolve({
        items: filtradas,
        total: filtradas.length,
        page: 1,
        limit: 500,
        totalPages: 1,
      });
    },
  };

  const resolverAlcance = new ResolverAlcanceSucursalUseCase(usuarios, roles, autorizadas);
  const rankingVendedores = new ConsultarRankingVendedoresUseCase(resolverAlcance, metricasRepo);
  const ventasMetodoPago = new ConsultarVentasPorMetodoPagoUseCase(resolverAlcance, metricasRepo);
  const devolucionesAnulaciones = new ConsultarDevolucionesAnulacionesUseCase(
    resolverAlcance,
    metricasRepo,
  );
  const rendimiento = new ConsultarRendimientoSucursalesUseCase(resolverAlcance, metricasRepo);
  const listarEmpleados = new ListarEmpleadosUseCase(empleadoRepo, resolverAlcance);
  const alertasStock = new ConsultarAlertasStockUseCase(resolverAlcance, alertaStockRepo);
  const compararSucursales = new CompararSucursalesUseCase(
    resolverAlcance,
    rendimiento,
    listarEmpleados,
    alertasStock,
  );

  return {
    rankingVendedores,
    ventasMetodoPago,
    devolucionesAnulaciones,
    compararSucursales,
    llamadasVendedores,
    llamadasMetodoPago,
    llamadasDevoluciones,
  };
}

// ─── 1. Ranking de Vendedores (E7) ───────────────────────────────────────────

Deno.test('ConsultarRankingVendedoresUseCase: SuperAdmin consulta global o por sede; usuario local queda acotado a su sede', async () => {
  const globalCtx = crearContextoFase2({ global: true, sucursales: [1] });
  const resGlobal = await globalCtx.rankingVendedores.execute({ usuarioId: 'u-1' });
  assertEquals(resGlobal.isSuccess, true);
  assertEquals(resGlobal.value[0].nombre, 'Sofía Vendedora');
  assertEquals(globalCtx.llamadasVendedores[0].sucursalId, undefined);

  // Usuario local (sede 2): aunque no pase sucursalId se fuerza a 2, y si pide sede 1 falla
  const localCtx = crearContextoFase2({ global: false, sucursales: [2] });
  const resLocal = await localCtx.rankingVendedores.execute({ usuarioId: 'u-1' });
  assertEquals(resLocal.isSuccess, true);
  assertEquals(localCtx.llamadasVendedores[0].sucursalId, 2);

  const resProhibida = await localCtx.rankingVendedores.execute({ usuarioId: 'u-1', sucursalId: 1 });
  assertEquals(resProhibida.isFailure, true);
  assertEquals(resProhibida.error.code, 'SUCURSAL_FUERA_DE_ALCANCE');
});

// ─── 2. Ventas por Método de Pago (E9) ───────────────────────────────────────

Deno.test('ConsultarVentasPorMetodoPagoUseCase: retorna desglose neto y bloquea acceso a sede ajena en usuario no global', async () => {
  const localCtx = crearContextoFase2({ global: false, sucursales: [1] });
  const resOk = await localCtx.ventasMetodoPago.execute({ usuarioId: 'u-1' });
  assertEquals(resOk.isSuccess, true);
  assertEquals(resOk.value.length, 2);
  assertEquals(localCtx.llamadasMetodoPago[0].sucursalId, 1);

  const resAjena = await localCtx.ventasMetodoPago.execute({ usuarioId: 'u-1', sucursalId: 2 });
  assertEquals(resAjena.isFailure, true);
  assertEquals(resAjena.error.code, 'SUCURSAL_FUERA_DE_ALCANCE');
});

// ─── 3. Devoluciones y Anulaciones por Rango (E10) ───────────────────────────

Deno.test('ConsultarDevolucionesAnulacionesUseCase: consulta resumen y bloquea sede fuera de alcance', async () => {
  const localCtx = crearContextoFase2({ global: false, sucursales: [1] });
  const resOk = await localCtx.devolucionesAnulaciones.execute({ usuarioId: 'u-1' });
  assertEquals(resOk.isSuccess, true);
  assertEquals(resOk.value.totalDevoluciones, 2);
  assertEquals(resOk.value.totalAnuladas, 1);
  assertEquals(localCtx.llamadasDevoluciones[0].sucursalId, 1);

  const resAjena = await localCtx.devolucionesAnulaciones.execute({ usuarioId: 'u-1', sucursalId: 3 });
  assertEquals(resAjena.isFailure, true);
  assertEquals(resAjena.error.code, 'SUCURSAL_FUERA_DE_ALCANCE');
});

// ─── 4. Comparar Sucursales Componiendo Casos de Uso (E8) ────────────────────

Deno.test('CompararSucursalesUseCase: compone rendimiento, personal y alertas de stock, y bloquea a usuarios sin acceso a ambas sedes', async () => {
  const globalCtx = crearContextoFase2({ global: true, sucursales: [1] });
  const resComp = await globalCtx.compararSucursales.execute({
    usuarioId: 'u-1',
    sucursalAId: 1,
    sucursalBId: 2,
  });

  assertEquals(resComp.isSuccess, true);
  assertEquals(resComp.value.sucursalA.nombreSucursal, 'Sede Principal');
  assertEquals(resComp.value.sucursalA.personalTotal, 2);
  assertEquals(resComp.value.sucursalA.personalActivo, 1);
  assertEquals(resComp.value.sucursalA.personalInactivo, 1);
  assertEquals(resComp.value.sucursalA.alertasStockBajo, 2);
  assertEquals(resComp.value.sucursalA.productosAgotados, 1);

  assertEquals(resComp.value.sucursalB.nombreSucursal, 'Sucursal Norte');
  assertEquals(resComp.value.sucursalB.personalActivo, 1);
  assertEquals(resComp.value.sucursalB.alertasStockBajo, 1);
  assertEquals(resComp.value.diferencias.diferenciaVentas, 800000);

  // Usuario no global con acceso solo a sede 1 intenta comparar sede 1 con sede 2 -> SUCURSAL_FUERA_DE_ALCANCE
  const localCtx = crearContextoFase2({ global: false, sucursales: [1] });
  const resBloqueado = await localCtx.compararSucursales.execute({
    usuarioId: 'u-1',
    sucursalAId: 1,
    sucursalBId: 2,
  });
  assertEquals(resBloqueado.isFailure, true);
  assertEquals(resBloqueado.error.code, 'SUCURSAL_FUERA_DE_ALCANCE');
});
