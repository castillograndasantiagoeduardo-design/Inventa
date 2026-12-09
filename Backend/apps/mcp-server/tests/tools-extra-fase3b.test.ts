import { assertEquals } from 'jsr:@std/assert@^1';
import { Result } from '@inventa/shared-kernel';
import { PERMISSIONS } from '@inventa/contracts';
import {
  SucursalFueraDeAlcanceError,
  SucursalesComparacionIgualesError,
} from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import {
  compararSucursalesTool,
  devolucionesAnulacionesTool,
  McpAuthorizationGateway,
  rankingVendedoresTool,
  ventasPeriodoTool,
  type DefinicionToolMcp,
  type McpSessionContext,
} from '../src/index.ts';

function crearSesion(opciones: {
  esGlobal?: boolean;
  sucursalId?: number | null;
  sucursalesPermitidas?: number[];
  permisos?: string[];
} = {}): McpSessionContext {
  const esGlobal = opciones.esGlobal ?? true;
  const sucursalId = opciones.sucursalId !== undefined ? opciones.sucursalId : (esGlobal ? null : 2);
  const permisos = opciones.permisos ?? [PERMISSIONS.MCP_CONSULTAR];
  const usuarioId = '22222222-2222-2222-2222-222222222222';

  return {
    usuarioId,
    rolId: esGlobal ? 1 : 2,
    sucursalId,
    sucursalesPermitidas: esGlobal
      ? undefined
      : (opciones.sucursalesPermitidas ?? (sucursalId !== null ? [sucursalId] : [])),
    esGlobal,
    permisos,
    sessionId: 'sess-fase3b',
    actor: { usuarioId, ip: null, permisos },
    createdAt: new Date(),
  };
}

function ejecutarTool(
  tool: DefinicionToolMcp,
  args: Record<string, unknown>,
  container: AppContainer,
  sessionContext: McpSessionContext,
) {
  return McpAuthorizationGateway.procesarTool({
    toolName: tool.name,
    permisoRequerido: tool.permisoRequerido,
    schema: tool.schema,
    args,
    sessionContext,
    container,
    handler: (argsValidados, ctx) => tool.handler(argsValidados, container, ctx),
    formateador: tool.formateador,
    estructurador: tool.estructurador,
  });
}

function crearMockContainerFase3B() {
  const llamadas: Record<string, any[]> = {
    consultarMetricasGanancias: [],
    consultarRendimientoSucursales: [],
    consultarVentasPorMetodoPago: [],
    consultarRankingVendedores: [],
    consultarDevolucionesAnulaciones: [],
    compararSucursales: [],
  };

  const sucursalesMock = [
    { id: 1, nombre: 'Sede Principal', direccion: 'Cra 1 #10', contacto: '300111', isActive: true },
    { id: 2, nombre: 'Sucursal Norte', direccion: 'Calle 80', contacto: '300222', isActive: true },
    { id: 3, nombre: 'Sucursal Norte Express', direccion: 'Calle 100', contacto: '300333', isActive: true },
  ];

  const container = {
    mcp: {
      registrarLog: {
        execute: () => Promise.resolve(Result.ok(undefined)),
      },
    },
    administracion: {
      listarSucursales: {
        execute: () => Promise.resolve(Result.ok(sucursalesMock)),
      },
      consultarMetricasGanancias: {
        execute: (req: any) => {
          llamadas.consultarMetricasGanancias.push(req);
          return Promise.resolve(
            Result.ok({
              ingresosTotales: 6400000,
              costoTotal: 3900000,
              gananciaNeta: 2500000,
              margenPorcentaje: 39.06,
              totalFacturas: 80,
              ticketPromedio: 80000,
            }),
          );
        },
      },
      consultarRendimientoSucursales: {
        execute: (req: any) => {
          llamadas.consultarRendimientoSucursales.push(req);
          return Promise.resolve(
            Result.ok([
              { sucursalId: 1, nombreSucursal: 'Sede Principal', totalVentas: 4000000, totalFacturas: 50, ticketPromedio: 80000, gananciaNeta: 1600000 },
              { sucursalId: 2, nombreSucursal: 'Sucursal Norte', totalVentas: 2400000, totalFacturas: 30, ticketPromedio: 80000, gananciaNeta: 900000 },
            ]),
          );
        },
      },
      consultarVentasPorMetodoPago: {
        execute: (req: any) => {
          llamadas.consultarVentasPorMetodoPago.push(req);
          return Promise.resolve(
            Result.ok([
              { medioPago: 'efectivo', monto: 3840000, cantidadTransacciones: 50, porcentaje: 60 },
              { medioPago: 'tarjeta', monto: 1920000, cantidadTransacciones: 20, porcentaje: 30 },
              { medioPago: 'transferencia', monto: 640000, cantidadTransacciones: 10, porcentaje: 10 },
            ]),
          );
        },
      },
      consultarRankingVendedores: {
        execute: (req: any) => {
          llamadas.consultarRankingVendedores.push(req);
          return Promise.resolve(
            Result.ok([
              {
                usuarioId: 'u-vend-1',
                nombre: 'Camila Torres',
                email: 'camila@inventa.local',
                sucursalId: req.sucursalId ?? 2,
                sucursalNombre: req.sucursalId === 1 ? 'Sede Principal' : 'Sucursal Norte',
                totalFacturas: 42,
                totalVentas: 3150000,
                ticketPromedio: 75000,
              },
              {
                usuarioId: 'u-vend-2',
                nombre: 'Mateo Silva',
                email: 'mateo@inventa.local',
                sucursalId: req.sucursalId ?? 2,
                sucursalNombre: 'Sucursal Norte',
                totalFacturas: 20,
                totalVentas: 1200000,
                ticketPromedio: 60000,
              },
            ]),
          );
        },
      },
      consultarDevolucionesAnulaciones: {
        execute: (req: any) => {
          llamadas.consultarDevolucionesAnulaciones.push(req);
          return Promise.resolve(
            Result.ok({
              totalDevoluciones: 1,
              montoTotalDevoluciones: 180000,
              totalAnuladas: 1,
              montoTotalAnuladas: 95000,
              devoluciones: [
                {
                  id: 'dev-10',
                  facturaId: 'fac-10',
                  consecutivoFactura: 501,
                  sucursalId: req.sucursalId ?? 2,
                  sucursalNombre: 'Sucursal Norte',
                  productoNombre: 'Pulidora Angular',
                  cantidad: 1,
                  montoReembolso: 180000,
                  motivo: 'Empaque averiado',
                  reingresaStock: true,
                  fecha: '2026-11-29T15:30:00.000Z',
                },
              ],
              anuladas: [
                {
                  id: 'fac-11',
                  consecutivo: 502,
                  sucursalId: req.sucursalId ?? 1,
                  sucursalNombre: 'Sede Principal',
                  total: 95000,
                  fecha: '2026-11-30T11:10:00.000Z',
                },
              ],
            }),
          );
        },
      },
      compararSucursales: {
        execute: (req: any) => {
          llamadas.compararSucursales.push(req);
          if (req.sucursalAId === req.sucursalBId) {
            return Promise.resolve(Result.fail(new SucursalesComparacionIgualesError()));
          }
          if (req.sucursalAId === 99 || req.sucursalBId === 99) {
            return Promise.resolve(Result.fail(new SucursalFueraDeAlcanceError()));
          }
          return Promise.resolve(
            Result.ok({
              sucursalA: {
                sucursalId: req.sucursalAId,
                nombreSucursal: req.sucursalANombre ?? 'Sede Principal',
                totalVentas: 4000000,
                totalFacturas: 50,
                ticketPromedio: 80000,
                gananciaNeta: 1600000,
                personalTotal: 8,
                personalActivo: 7,
                personalInactivo: 1,
                alertasStockBajo: 3,
                productosAgotados: 1,
              },
              sucursalB: {
                sucursalId: req.sucursalBId,
                nombreSucursal: req.sucursalBNombre ?? 'Sucursal Norte',
                totalVentas: 2400000,
                totalFacturas: 30,
                ticketPromedio: 80000,
                gananciaNeta: 900000,
                personalTotal: 5,
                personalActivo: 4,
                personalInactivo: 1,
                alertasStockBajo: 6,
                productosAgotados: 2,
              },
              diferencias: {
                diferenciaVentas: 1600000,
                diferenciaFacturas: 20,
                diferenciaTicketPromedio: 0,
                diferenciaPersonalActivo: 3,
                diferenciaAlertasStock: -3,
              },
            }),
          );
        },
      },
    },
  } as unknown as AppContainer;

  return { container, llamadas };
}

// ─── E1 y E9: ventas-periodo (refactor) ──────────────────────────────────────

Deno.test('Tool ventas-periodo (Fase 3B): soporta desglose sucursal (E1) y metodo-pago (E9), oculta finanzas sin permiso y valida ambigüedad/no encontrada/alcance', async () => {
  const { container, llamadas } = crearMockContainerFase3B();
  const sesionGlobal = crearSesion({ esGlobal: true, permisos: [PERMISSIONS.MCP_CONSULTAR] });

  // 1. E1 Desglose por sucursal sin permiso financiero -> oculta gananciaNeta
  const resSucursal = await ejecutarTool(
    ventasPeriodoTool,
    { periodo: 'últimos 15 días', desglose: 'sucursal' },
    container,
    sesionGlobal,
  );
  assertEquals(Boolean(resSucursal.isError), false);
  assertEquals(resSucursal.data?.tipo, 'tabla');
  assertEquals(resSucursal.data?.filas?.length, 2);
  assertEquals('gananciaNeta' in (resSucursal.data?.filas?.[0] ?? {}), false);

  // 2. E9 Desglose por método de pago
  const resMetodos = await ejecutarTool(
    ventasPeriodoTool,
    { periodo: 'hoy', desglose: 'metodo-pago', sucursal: 'Sucursal Norte' },
    container,
    sesionGlobal,
  );
  assertEquals(Boolean(resMetodos.isError), false);
  assertEquals(resMetodos.data?.tipo, 'tabla');
  assertEquals(resMetodos.data?.filas?.length, 3);
  assertEquals(resMetodos.data?.filas?.[0]['etiquetaMedioPago'], 'Efectivo');
  assertEquals(llamadas.consultarVentasPorMetodoPago[0].sucursalId, 2);

  // 3. Ambigüedad y no encontrada
  assertEquals((await ejecutarTool(ventasPeriodoTool, { sucursal: 'nort' }, container, sesionGlobal)).isError, true);
  assertEquals((await ejecutarTool(ventasPeriodoTool, { sucursal: 'Pasto Centro' }, container, sesionGlobal)).isError, true);

  // 4. Alcance usuario NO global de sede 2 intenta consultar Sede Principal -> forzado a sede 2
  llamadas.consultarMetricasGanancias.length = 0;
  await ejecutarTool(
    ventasPeriodoTool,
    { periodo: 'hoy', sucursal: 'Sede Principal', desglose: 'metodo-pago' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(llamadas.consultarMetricasGanancias[0].sucursalId, 2);
});

// ─── E7: ranking-vendedores ──────────────────────────────────────────────────

Deno.test('Tool ranking-vendedores (E7): obtiene mejor vendedor por sucursal/rango, detecta ambigüedad/no encontrada y protege alcance', async () => {
  const { container, llamadas } = crearMockContainerFase3B();
  const sesionGlobal = crearSesion({ esGlobal: true });

  // 1. Éxito por nombre de sucursal y rango libre
  const resOk = await ejecutarTool(
    rankingVendedoresTool,
    { sucursal: 'Sucursal Norte', periodo: 'últimos 7 días' },
    container,
    sesionGlobal,
  );
  assertEquals(Boolean(resOk.isError), false);
  assertEquals(resOk.data?.tipo, 'ranking');
  assertEquals(resOk.data?.filas?.[0]['nombre'], 'Camila Torres');
  assertEquals(llamadas.consultarRankingVendedores[0].sucursalId, 2);

  // 2. Ambigüedad y no encontrada
  assertEquals((await ejecutarTool(rankingVendedoresTool, { sucursal: 'nort' }, container, sesionGlobal)).isError, true);
  assertEquals((await ejecutarTool(rankingVendedoresTool, { sucursal: 'Inexistente' }, container, sesionGlobal)).isError, true);

  // 3. Alcance usuario NO global de sede 2 intenta consultar Sede Principal -> forzado a sede 2
  llamadas.consultarRankingVendedores.length = 0;
  await ejecutarTool(
    rankingVendedoresTool,
    { sucursal: 'Sede Principal' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(llamadas.consultarRankingVendedores[0].sucursalId, 2);
});

// ─── E10: devoluciones-anulaciones ───────────────────────────────────────────

Deno.test('Tool devoluciones-anulaciones (E10): lista devoluciones y anulaciones por rango, filtra tipo y protege alcance', async () => {
  const { container, llamadas } = crearMockContainerFase3B();
  const sesionGlobal = crearSesion({ esGlobal: true });

  // 1. Éxito ambos (1 devolución + 1 anulada = 2 filas)
  const resAmbos = await ejecutarTool(
    devolucionesAnulacionesTool,
    { periodo: 'últimos 30 días', tipo: 'ambos' },
    container,
    sesionGlobal,
  );
  assertEquals(Boolean(resAmbos.isError), false);
  assertEquals(resAmbos.data?.filas?.length, 2);

  // 2. Solo devoluciones
  const resDev = await ejecutarTool(
    devolucionesAnulacionesTool,
    { sucursal: 'Sucursal Norte', tipo: 'devoluciones' },
    container,
    sesionGlobal,
  );
  assertEquals(Boolean(resDev.isError), false);
  assertEquals(resDev.data?.filas?.length, 1);
  assertEquals(resDev.data?.filas?.[0]['tipoEvento'], 'Devolución');

  // 3. Ambigüedad y no encontrada
  assertEquals((await ejecutarTool(devolucionesAnulacionesTool, { sucursal: 'nort' }, container, sesionGlobal)).isError, true);
  assertEquals((await ejecutarTool(devolucionesAnulacionesTool, { sucursal: 'Fantasma' }, container, sesionGlobal)).isError, true);

  // 4. Alcance usuario NO global de sede 2 intenta consultar Sede Principal -> forzado a sede 2
  llamadas.consultarDevolucionesAnulaciones.length = 0;
  await ejecutarTool(
    devolucionesAnulacionesTool,
    { sucursal: 'Sede Principal' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(llamadas.consultarDevolucionesAnulaciones[0].sucursalId, 2);
});

// ─── E8: comparar-sucursales ─────────────────────────────────────────────────

Deno.test('Tool comparar-sucursales (E8): compara dos sedes por nombre, oculta finanzas sin permiso y bloquea ambigüedad/no encontrada/alcance', async () => {
  const { container } = crearMockContainerFase3B();

  // 1. Éxito SuperAdmin sin permiso financiero -> tipo 'comparacion' sin gananciaNeta
  const resComp = await ejecutarTool(
    compararSucursalesTool,
    { sucursalA: 'Sede Principal', sucursalB: 'Sucursal Norte', ultimosDias: 30 },
    container,
    crearSesion({ esGlobal: true, permisos: [PERMISSIONS.MCP_CONSULTAR] }),
  );
  assertEquals(Boolean(resComp.isError), false);
  assertEquals(resComp.data?.tipo, 'comparacion');
  assertEquals(resComp.data?.comparacion?.izquierda.titulo, 'Sede Principal');
  assertEquals(resComp.data?.comparacion?.derecha.titulo, 'Sucursal Norte');
  assertEquals(
    resComp.data?.comparacion?.izquierda.metricas.some((m) => m.key === 'gananciaNeta'),
    false,
  );

  // 2. Con permiso financiero -> incluye gananciaNeta
  const resFin = await ejecutarTool(
    compararSucursalesTool,
    { sucursalA: 1, sucursalB: 2 },
    container,
    crearSesion({
      esGlobal: true,
      permisos: [PERMISSIONS.MCP_CONSULTAR, PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS],
    }),
  );
  assertEquals(Boolean(resFin.isError), false);
  assertEquals(
    resFin.data?.comparacion?.izquierda.metricas.some((m) => m.key === 'gananciaNeta'),
    true,
  );

  // 3. Misma sucursal -> error de dominio SUCURSALES_COMPARACION_IGUALES
  const resIguales = await ejecutarTool(
    compararSucursalesTool,
    { sucursalA: 'Sucursal Norte', sucursalB: 2 },
    container,
    crearSesion({ esGlobal: true }),
  );
  assertEquals(resIguales.isError, true);

  // 4. Ambigüedad y no encontrada
  assertEquals(
    (await ejecutarTool(compararSucursalesTool, { sucursalA: 'nort', sucursalB: 'Sede Principal' }, container, crearSesion({ esGlobal: true }))).isError,
    true,
  );
  assertEquals(
    (await ejecutarTool(compararSucursalesTool, { sucursalA: 'Inexistente', sucursalB: 'Sucursal Norte' }, container, crearSesion({ esGlobal: true }))).isError,
    true,
  );

  // 5. Alcance: usuario NO global con acceso solo a sede 2 NO puede comparar con Sede Principal (sede 1)
  const resBloqueado = await ejecutarTool(
    compararSucursalesTool,
    { sucursalA: 'Sede Principal', sucursalB: 'Sucursal Norte' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(resBloqueado.isError, true);
  assertEquals(
    resBloqueado.content[0].text.includes('No cuentas con los permisos necesarios'),
    true,
  );
});
