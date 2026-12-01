import { assertEquals } from 'jsr:@std/assert@^1';
import { Result } from '@inventa/shared-kernel';
import { PERMISSIONS, TOOL_NAMES } from '@inventa/contracts';
import { SucursalFueraDeAlcanceError } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import {
  activosTool,
  consultaStockTool,
  McpAuthorizationGateway,
  personalSucursalTool,
  productosRankingTool,
  rankingSucursalesTool,
  stockBajoTool,
  sucursalesActivasTool,
  turnosTool,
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
  const usuarioId = '11111111-1111-1111-1111-111111111111';

  return {
    usuarioId,
    rolId: esGlobal ? 1 : 2,
    sucursalId,
    sucursalesPermitidas: esGlobal
      ? undefined
      : (opciones.sucursalesPermitidas ?? (sucursalId !== null ? [sucursalId] : [])),
    esGlobal,
    permisos,
    sessionId: 'sess-fase3a',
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

function crearMockContainerFase3A() {
  const llamadas: Record<string, any[]> = {
    listarStockSucursal: [],
    consultarAlertasStock: [],
    consultarRendimientoSucursales: [],
    listarEmpleados: [],
    listarActivos: [],
    listarMantenimientos: [],
    listarTurnosAbiertos: [],
    consultarHistorialTurnos: [],
    consultarRankingProductos: [],
  };

  const sucursalesMock = [
    { id: 1, nombre: 'Sede Principal', direccion: 'Cra 1 #10', contacto: '300111', isActive: true },
    { id: 2, nombre: 'Sucursal Norte', direccion: 'Calle 80', contacto: '300222', isActive: true },
    { id: 3, nombre: 'Sucursal Norte Express', direccion: 'Calle 100', contacto: '300333', isActive: true },
    { id: 4, nombre: 'Bodega Inactiva', direccion: 'Zona Franca', contacto: null, isActive: false },
  ];

  const productosMock = [
    { id: '11111111-1111-1111-1111-111111111101', sku: 'TAL-001', nombre: 'Taladro Percutor 500W', precioVenta: 220000, isActive: true },
    { id: '11111111-1111-1111-1111-111111111102', sku: 'TAL-002', nombre: 'Taladro Inalámbrico 20V', precioVenta: 340000, isActive: true },
    { id: '11111111-1111-1111-1111-111111111103', sku: 'MAR-001', nombre: 'Martillo Carpintero', precioVenta: 35000, isActive: true },
  ];

  const stockPorSucursal: Record<number, any[]> = {
    1: [
      { productoId: '11111111-1111-1111-1111-111111111101', sku: 'TAL-001', nombreProducto: 'Taladro Percutor 500W', sucursalId: 1, nombreSucursal: 'Sede Principal', stockActual: 12, stockMinimo: 5, alertaAbastecimiento: false },
      { productoId: '11111111-1111-1111-1111-111111111103', sku: 'MAR-001', nombreProducto: 'Martillo Carpintero', sucursalId: 1, nombreSucursal: 'Sede Principal', stockActual: 0, stockMinimo: 10, alertaAbastecimiento: true },
    ],
    2: [
      { productoId: '11111111-1111-1111-1111-111111111101', sku: 'TAL-001', nombreProducto: 'Taladro Percutor 500W', sucursalId: 2, nombreSucursal: 'Sucursal Norte', stockActual: 4, stockMinimo: 5, alertaAbastecimiento: true },
      { productoId: '11111111-1111-1111-1111-111111111103', sku: 'MAR-001', nombreProducto: 'Martillo Carpintero', sucursalId: 2, nombreSucursal: 'Sucursal Norte', stockActual: 25, stockMinimo: 10, alertaAbastecimiento: false },
    ],
    3: [],
  };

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
      obtenerDetalleSucursal: {
        execute: ({ id }: { id: number }) =>
          Promise.resolve(
            Result.ok({
              id,
              nombre: sucursalesMock.find((s) => s.id === id)?.nombre ?? `Sede ${id}`,
              estadisticas: {
                totalUsuariosAsignados: 4,
                productosConStock: 18,
                totalUnidadesStock: 240,
                totalVentas: 50,
                montoTotalVentas: 5000000,
              },
            }),
          ),
      },
      consultarAlertasStock: {
        execute: (req: any) => {
          llamadas.consultarAlertasStock.push(req);
          const pag1 = [
            { productoId: 'p1', sku: 'SKU-01', nombre: 'Cemento Gris', sucursalId: req.sucursalId ?? 1, sucursalNombre: req.sucursalId === 2 ? 'Sucursal Norte' : 'Sede Principal', stockActual: 0, stockMinimo: 10, faltante: 10 },
            { productoId: 'p2', sku: 'SKU-02', nombre: 'Lija 120', sucursalId: req.sucursalId ?? 2, sucursalNombre: 'Sucursal Norte', stockActual: 3, stockMinimo: 10, faltante: 7 },
          ];
          const pag2 = [
            { productoId: 'p3', sku: 'SKU-03', nombre: 'Brocha 2"', sucursalId: req.sucursalId ?? 2, sucursalNombre: 'Sucursal Norte', stockActual: 0, stockMinimo: 5, faltante: 5 },
          ];
          const items = req.page === 1 ? pag1 : pag2;
          return Promise.resolve(
            Result.ok({
              items,
              total: 3,
              page: req.page,
              limit: req.limit,
              totalPages: 2,
            }),
          );
        },
      },
      consultarRendimientoSucursales: {
        execute: (req: any) => {
          llamadas.consultarRendimientoSucursales.push(req);
          return Promise.resolve(
            Result.ok([
              { sucursalId: 1, nombreSucursal: 'Sede Principal', totalVentas: 8500000, totalFacturas: 100, ticketPromedio: 85000, gananciaNeta: 3200000 },
              { sucursalId: 2, nombreSucursal: 'Sucursal Norte', totalVentas: 2100000, totalFacturas: 35, ticketPromedio: 60000, gananciaNeta: 750000 },
            ]),
          );
        },
      },
      listarEmpleados: {
        execute: (req: any) => {
          llamadas.listarEmpleados.push(req);
          const todos = [
            { id: 'e1', tipoDocumento: 'CC', numeroDocumento: '101', nombre: 'Ana Gómez', cargo: 'Cajera', areaNombre: 'Caja', sucursalId: 2, sucursalNombre: 'Sucursal Norte', fechaIngreso: '2025-01-10', isActive: true },
            { id: 'e2', tipoDocumento: 'CC', numeroDocumento: '102', nombre: 'Luis Ruiz', cargo: 'Bodega', areaNombre: 'Inventario', sucursalId: 2, sucursalNombre: 'Sucursal Norte', fechaIngreso: '2025-02-15', isActive: false },
            { id: 'e3', tipoDocumento: 'CC', numeroDocumento: '103', nombre: 'Sofía Díaz', cargo: 'Admin', areaNombre: 'Gerencia', sucursalId: 1, sucursalNombre: 'Sede Principal', fechaIngreso: '2024-06-01', isActive: true },
          ];
          const filtrados = req.sucursalId !== undefined
            ? todos.filter((e) => e.sucursalId === req.sucursalId)
            : todos;
          return Promise.resolve(Result.ok(filtrados));
        },
      },
      consultarRankingProductos: {
        execute: (req: any) => {
          llamadas.consultarRankingProductos.push(req);
          if (req.orden === 'sin_movimiento') {
            return Promise.resolve(
              Result.ok([
                { productoId: 'p-old', sku: 'OLD-01', nombre: 'Sierra Manual Antigua', cantidadVendida: 0, totalRecaudado: 0, gananciaGenerada: 0, ultimoMovimiento: null },
              ]),
            );
          }
          return Promise.resolve(
            Result.ok([
              { productoId: '11111111-1111-1111-1111-111111111101', sku: 'TAL-001', nombre: 'Taladro Percutor 500W', cantidadVendida: 95, totalRecaudado: 20900000, gananciaGenerada: 6500000 },
            ]),
          );
        },
      },
    },
    inventario: {
      listarProductos: {
        execute: (req: any) => {
          const q = (req.texto ?? '').toLowerCase();
          const filtrados = q
            ? productosMock.filter((p) => p.sku.toLowerCase().includes(q) || p.nombre.toLowerCase().includes(q))
            : productosMock;
          return Promise.resolve(
            Result.ok({ items: filtrados, total: filtrados.length, page: 1, limit: 50, totalPages: 1 }),
          );
        },
      },
      listarStockSucursal: {
        execute: (req: any) => {
          llamadas.listarStockSucursal.push(req);
          return Promise.resolve(Result.ok(stockPorSucursal[req.sucursalId] ?? []));
        },
      },
    },
    logistica: {
      listarActivos: {
        execute: (req: any) => {
          llamadas.listarActivos.push(req);
          const todos = [
            {
              id: 'act-1',
              codigoActivo: 'ACT-001',
              nombre: 'Laptop Lenovo',
              categoriaActivoId: 1,
              categoriaNombre: 'Cómputo',
              sucursalId: 2,
              sucursalNombre: 'Sucursal Norte',
              estado: 'asignado',
              valorAdquisicion: 4000000,
              fechaAdquisicion: '2026-01-10',
              condicion: 'Excelente',
              isActive: true,
              empleadoNombre: 'Ana Gómez',
              areaNombre: 'Caja',
              asignadoPorNombre: 'Admin Norte',
            },
            {
              id: 'act-2',
              codigoActivo: 'ACT-002',
              nombre: 'Impresora Térmica',
              categoriaActivoId: 1,
              categoriaNombre: 'Cómputo',
              sucursalId: 1,
              sucursalNombre: 'Sede Principal',
              estado: 'mantenimiento',
              valorAdquisicion: 900000,
              fechaAdquisicion: '2025-05-01',
              condicion: 'En taller',
              isActive: true,
              empleadoNombre: null,
              areaNombre: 'Caja',
              asignadoPorNombre: 'SuperAdmin',
            },
            {
              id: 'act-3',
              codigoActivo: 'ACT-003',
              nombre: 'Escáner Código Barras',
              categoriaActivoId: 1,
              categoriaNombre: 'Cómputo',
              sucursalId: 2,
              sucursalNombre: 'Sucursal Norte',
              estado: 'disponible',
              valorAdquisicion: 350000,
              fechaAdquisicion: '2026-02-01',
              condicion: 'Nuevo',
              isActive: true,
              empleadoNombre: null,
              areaNombre: null,
              asignadoPorNombre: null,
            },
          ];
          const filtrados = todos.filter((a) => {
            if (req.sucursalId !== undefined && a.sucursalId !== req.sucursalId) return false;
            if (req.estado !== undefined && a.estado !== req.estado) return false;
            return true;
          });
          return Promise.resolve(
            Result.ok({
              items: filtrados,
              total: filtrados.length,
              page: 1,
              limit: 100,
              totalPages: 1,
              resumen: {
                total: 3,
                disponibles: 1,
                asignados: 1,
                enMantenimiento: 1,
                deBaja: 0,
                valorTotal: 5250000,
              },
            }),
          );
        },
      },
      listarMantenimientos: {
        execute: (req: any) => {
          llamadas.listarMantenimientos.push(req);
          return Promise.resolve(
            Result.ok({
              items: [
                {
                  id: 'mant-1',
                  activoId: 'act-2',
                  activoCodigo: 'ACT-002',
                  activoNombre: 'Impresora Térmica',
                  sucursalId: 1,
                  proveedorId: 10,
                  proveedorNombre: 'TecnoService SAS',
                  tipo: 'correctivo',
                  fecha: '2026-11-28',
                  fechaFin: null,
                  costo: 150000,
                  descripcion: 'Cambio de cabezal térmico',
                  enCurso: true,
                },
              ],
              total: 1,
              page: 1,
              limit: 100,
              totalPages: 1,
            }),
          );
        },
      },
    },
    facturacion: {
      listarTurnosAbiertos: {
        execute: (req: any) => {
          llamadas.listarTurnosAbiertos.push(req);
          return Promise.resolve(
            Result.ok([
              {
                id: 't-open-1',
                usuarioId: 'u-cajero-1',
                cajeroNombre: 'Ana Gómez',
                cajeroEmail: 'ana@inventa.local',
                sucursalId: req.sucursalId ?? 2,
                sucursalNombre: 'Sucursal Norte',
                fondoInicial: 100000,
                fechaApertura: new Date('2026-12-01T13:00:00.000Z'),
                duracionMinutos: 135,
                cantidadVentas: 12,
                totalVentas: 950000,
                efectivoEsperado: 500000,
              },
            ]),
          );
        },
      },
      consultarHistorialTurnos: {
        execute: (req: any) => {
          llamadas.consultarHistorialTurnos.push(req);
          if (req.sucursalId === 99) {
            return Promise.resolve(Result.fail(new SucursalFueraDeAlcanceError()));
          }
          return Promise.resolve(
            Result.ok({
              items: [
                {
                  id: 't-closed-1',
                  usuarioId: 'u-cajero-2',
                  cajeroNombre: 'Pedro Cajero',
                  cajeroEmail: 'pedro@inventa.local',
                  sucursalId: req.sucursalId ?? 1,
                  sucursalNombre: req.sucursalId === 2 ? 'Sucursal Norte' : 'Sede Principal',
                  fondoInicial: 50000,
                  fondoFinal: 45000,
                  diferencia: -5000,
                  fechaApertura: '2026-11-30T13:00:00.000Z',
                  fechaCierre: '2026-11-30T21:00:00.000Z',
                  duracionMinutos: 480,
                  tipoCierre: 'normal',
                  cerradoPor: null,
                  totalVendido: 1200000,
                  cantidadVentas: 20,
                  efectivoEsperado: 50000,
                },
              ],
              total: 1,
              totalPaginas: 1,
              page: 1,
              limite: 100,
            }),
          );
        },
      },
    },
  } as unknown as AppContainer;

  return { container, llamadas };
}

// ─── B1: sucursales-activas ──────────────────────────────────────────────────

Deno.test('Tool sucursales-activas: cuenta sedes activas, detecta ambigüedad/no encontrada y acota alcance', async () => {
  const { container } = crearMockContainerFase3A();

  // 1. Éxito SuperAdmin (3 activas, 1 inactiva)
  const resOk = await ejecutarTool(sucursalesActivasTool, {}, container, crearSesion({ esGlobal: true }));
  assertEquals(Boolean(resOk.isError), false);
  assertEquals(resOk.data?.filas?.length, 3);
  assertEquals(resOk.content[0].text.includes('**Sucursales activas:** 3'), true);

  // 2. Ambigüedad ("nort" coincide con Sucursal Norte y Sucursal Norte Express)
  const resAmb = await ejecutarTool(sucursalesActivasTool, { sucursal: 'nort' }, container, crearSesion({ esGlobal: true }));
  assertEquals(resAmb.isError, true);
  assertEquals(resAmb.data?.metadatos?.candidatosAmbiguedad?.length, 2);

  // 3. No encontrado
  const resNo = await ejecutarTool(sucursalesActivasTool, { sucursal: 'Cali Oeste' }, container, crearSesion({ esGlobal: true }));
  assertEquals(resNo.isError, true);

  // 4. Alcance usuario NO global (solo sede 2): no ve Sede Principal (1) ni Norte Express (3)
  const resLocal = await ejecutarTool(
    sucursalesActivasTool,
    { sucursal: 'Sede Principal' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(Boolean(resLocal.isError), false);
  assertEquals(resLocal.data?.filas?.length, 1);
  assertEquals(resLocal.data?.filas?.[0]['id'], 2);
});

// ─── B2 y B11: consulta-stock ────────────────────────────────────────────────

Deno.test('Tool consulta-stock: B2 inventario completo con listarStockSucursal y B11 producto sin categoría + ambigüedad y alcance', async () => {
  const { container, llamadas } = crearMockContainerFase3A();
  const sesionGlobal = crearSesion({ esGlobal: true });

  // 1. B2: Inventario completo de "sucursal norte" en 1 llamada a listarStockSucursal
  const resInv = await ejecutarTool(consultaStockTool, { sucursal: 'sucursal norte' }, container, sesionGlobal);
  assertEquals(Boolean(resInv.isError), false);
  assertEquals(llamadas.listarStockSucursal.length, 1);
  assertEquals(llamadas.listarStockSucursal[0].sucursalId, 2);
  assertEquals(resInv.data?.filas?.length, 2);
  assertEquals(resInv.data?.metadatos?.sucursalResuelta?.nombre, 'Sucursal Norte');

  // 2. B11: Producto específico por nombre/SKU sin categoría ("Martillo Carpintero" en "Sede Principal")
  const resProd = await ejecutarTool(
    consultaStockTool,
    { producto: 'Martillo Carpintero', sucursal: 'Sede Principal' },
    container,
    sesionGlobal,
  );
  assertEquals(Boolean(resProd.isError), false);
  assertEquals(resProd.data?.filas?.[0]['sku'], 'MAR-001');
  assertEquals(resProd.data?.filas?.[0]['stockActual'], 0);

  // 3. Ambigüedad de producto ("Taladro" coincide con TAL-001 y TAL-002)
  const resAmb = await ejecutarTool(consultaStockTool, { producto: 'Taladro', sucursal: 'Sucursal Norte' }, container, sesionGlobal);
  assertEquals(resAmb.isError, true);
  assertEquals(resAmb.data?.metadatos?.candidatosAmbiguedad?.length, 2);

  // 4. Producto no encontrado
  const resNo = await ejecutarTool(consultaStockTool, { producto: 'Sierra Láser XYZ' }, container, sesionGlobal);
  assertEquals(resNo.isError, true);

  // 5. Alcance: usuario NO global de sede 2 intenta consultar "Sede Principal" -> forzado a sede 2
  llamadas.listarStockSucursal.length = 0;
  const resLocal = await ejecutarTool(
    consultaStockTool,
    { sucursal: 'Sede Principal' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(Boolean(resLocal.isError), false);
  assertEquals(llamadas.listarStockSucursal[0].sucursalId, 2);
});

// ─── B3 y E2: stock-bajo ─────────────────────────────────────────────────────

Deno.test('Tool stock-bajo: itera todas las páginas, filtra nivel agotado/bajo y protege alcance', async () => {
  const { container, llamadas } = crearMockContainerFase3A();
  const sesionGlobal = crearSesion({ esGlobal: true });

  // 1. E2 global agotados -> itera 2 páginas y filtra solo stockActual === 0 (2 ítems: SKU-01 y SKU-03)
  const resAgotados = await ejecutarTool(stockBajoTool, { nivel: 'agotado' }, container, sesionGlobal);
  assertEquals(Boolean(resAgotados.isError), false);
  assertEquals(llamadas.consultarAlertasStock.length, 2); // Iteró página 1 y página 2
  assertEquals(resAgotados.data?.filas?.length, 2);

  // 2. B3 nivel bajo -> solo SKU-02 (stock 3 > 0)
  const resBajo = await ejecutarTool(stockBajoTool, { sucursal: 'Sucursal Norte', nivel: 'bajo' }, container, sesionGlobal);
  assertEquals(Boolean(resBajo.isError), false);
  assertEquals(resBajo.data?.filas?.length, 1);
  assertEquals(resBajo.data?.filas?.[0]['sku'], 'SKU-02');

  // 3. Sucursal ambigua y no encontrada
  const resAmb = await ejecutarTool(stockBajoTool, { sucursal: 'nort' }, container, sesionGlobal);
  assertEquals(resAmb.isError, true);
  const resNo = await ejecutarTool(stockBajoTool, { sucursal: 'No Existe' }, container, sesionGlobal);
  assertEquals(resNo.isError, true);

  // 4. Usuario NO global de sede 2 intenta ver Sede Principal -> forzado a sede 2
  llamadas.consultarAlertasStock.length = 0;
  await ejecutarTool(
    stockBajoTool,
    { sucursal: 'Sede Principal' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(llamadas.consultarAlertasStock[0].sucursalId, 2);
});

// ─── B4, E1 parcial y E11: ranking-sucursales ────────────────────────────────

Deno.test('Tool ranking-sucursales: ordena mejor/peor con rango flexible y oculta ganancia sin permiso financiero', async () => {
  const { container } = crearMockContainerFase3A();

  // 1. Sin permiso financiero: ve ventas y ticket promedio, NO gananciaNeta
  const resPeor = await ejecutarTool(
    rankingSucursalesTool,
    { orden: 'peor', periodo: 'últimos 15 días' },
    container,
    crearSesion({ esGlobal: true, permisos: [PERMISSIONS.MCP_CONSULTAR] }),
  );
  assertEquals(Boolean(resPeor.isError), false);
  assertEquals(resPeor.data?.tipo, 'ranking');
  assertEquals(resPeor.data?.filas?.[0]['nombreSucursal'], 'Sucursal Norte');
  assertEquals('gananciaNeta' in (resPeor.data?.filas?.[0] ?? {}), false);

  // 2. Con permiso financiero: orden 'mejor' incluye gananciaNeta
  const resMejor = await ejecutarTool(
    rankingSucursalesTool,
    { orden: 'mejor', ultimosDias: 15 },
    container,
    crearSesion({
      esGlobal: true,
      permisos: [PERMISSIONS.MCP_CONSULTAR, PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS],
    }),
  );
  assertEquals(Boolean(resMejor.isError), false);
  assertEquals(resMejor.data?.filas?.[0]['nombreSucursal'], 'Sede Principal');
  assertEquals(resMejor.data?.filas?.[0]['gananciaNeta'], 3200000);
});

// ─── B5 y E12: personal-sucursal ─────────────────────────────────────────────

Deno.test('Tool personal-sucursal: conteo activo vs inactivo, ambigüedad/no encontrada y alcance', async () => {
  const { container, llamadas } = crearMockContainerFase3A();
  const sesionGlobal = crearSesion({ esGlobal: true });

  // 1. Éxito por nombre ("Sucursal Norte": 2 empleados -> 1 activo, 1 inactivo)
  const resOk = await ejecutarTool(personalSucursalTool, { sucursal: 'Sucursal Norte' }, container, sesionGlobal);
  assertEquals(Boolean(resOk.isError), false);
  assertEquals(resOk.content[0].text.includes('**Activos:** 1 | **Inactivos:** 1'), true);
  assertEquals(resOk.data?.filas?.length, 2);

  // 2. Ambigüedad y no encontrada
  assertEquals((await ejecutarTool(personalSucursalTool, { sucursal: 'nort' }, container, sesionGlobal)).isError, true);
  assertEquals((await ejecutarTool(personalSucursalTool, { sucursal: 'Inexistente' }, container, sesionGlobal)).isError, true);

  // 3. Usuario NO global de sede 2 pide Sede Principal -> forzado a sede 2
  llamadas.listarEmpleados.length = 0;
  await ejecutarTool(
    personalSucursalTool,
    { sucursal: 'Sede Principal' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(llamadas.listarEmpleados[0].sucursalId, 2);
});

// ─── B6, B7, B8 y E6: activos ────────────────────────────────────────────────

Deno.test('Tool activos: B6 total, B7 asignados con empleado/asignadoPor, B8 mantenimiento enriquecido, E6 disponibles y alcance', async () => {
  const { container, llamadas } = crearMockContainerFase3A();
  const sesionGlobal = crearSesion({ esGlobal: true });

  // 1. B7 Asignados: incluye empleadoNombre y asignadoPorNombre
  const resAsig = await ejecutarTool(activosTool, { estado: 'asignado' }, container, sesionGlobal);
  assertEquals(Boolean(resAsig.isError), false);
  assertEquals(resAsig.data?.filas?.length, 1);
  assertEquals(resAsig.data?.filas?.[0]['custodio'], 'Ana Gómez');
  assertEquals(resAsig.data?.filas?.[0]['asignadoPor'], 'Admin Norte');

  // 2. B8 Mantenimiento: enriquece con listarMantenimientos (proveedor y tipo)
  const resMant = await ejecutarTool(activosTool, { estado: 'mantenimiento' }, container, sesionGlobal);
  assertEquals(Boolean(resMant.isError), false);
  assertEquals(llamadas.listarMantenimientos.length >= 1, true);
  assertEquals(resMant.data?.filas?.[0]['proveedorMantenimiento'], 'TecnoService SAS');

  // 3. E6 Disponibles
  const resDisp = await ejecutarTool(activosTool, { estado: 'disponible' }, container, sesionGlobal);
  assertEquals(Boolean(resDisp.isError), false);
  assertEquals(resDisp.data?.filas?.[0]['codigoActivo'], 'ACT-003');

  // 4. Ambigüedad y no encontrada
  assertEquals((await ejecutarTool(activosTool, { sucursal: 'nort' }, container, sesionGlobal)).isError, true);
  assertEquals((await ejecutarTool(activosTool, { sucursal: 'Fantasma' }, container, sesionGlobal)).isError, true);

  // 5. Alcance usuario NO global sede 2 pide Sede Principal -> forzado a sede 2
  llamadas.listarActivos.length = 0;
  await ejecutarTool(
    activosTool,
    { sucursal: 'Sede Principal' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(llamadas.listarActivos[0].sucursalId, 2);
});

// ─── B9, E4 y E5: turnos ─────────────────────────────────────────────────────

Deno.test('Tool turnos: B9 duración en fecha dada, E4 abiertos, E5 diferencias de caja y alcance', async () => {
  const { container, llamadas } = crearMockContainerFase3A();
  const sesionGlobal = crearSesion({ esGlobal: true });

  // 1. E4 Turnos abiertos usando duracionMinutos de core (135 min = 2h 15m)
  const resAbiertos = await ejecutarTool(turnosTool, { tipo: 'abiertos' }, container, sesionGlobal);
  assertEquals(Boolean(resAbiertos.isError), false);
  assertEquals(resAbiertos.data?.filas?.[0]['duracionMinutos'], 135);
  assertEquals(resAbiertos.data?.filas?.[0]['duracionLegible'], '2h 15m (135 min)');

  // 2. B9 y E5 Turnos cerrados con diferencia en una fecha específica
  const resCerrados = await ejecutarTool(
    turnosTool,
    { tipo: 'cerrados', fecha: '2026-11-30', soloConDiferencia: true },
    container,
    sesionGlobal,
  );
  assertEquals(Boolean(resCerrados.isError), false);
  assertEquals(resCerrados.data?.filas?.[0]['duracionMinutos'], 480);
  assertEquals(resCerrados.data?.filas?.[0]['diferencia'], -5000);
  assertEquals(llamadas.consultarHistorialTurnos[0].conDiferencia, true);

  // 3. Ambigüedad y no encontrada
  assertEquals((await ejecutarTool(turnosTool, { sucursal: 'nort' }, container, sesionGlobal)).isError, true);
  assertEquals((await ejecutarTool(turnosTool, { sucursal: 'Desconocida' }, container, sesionGlobal)).isError, true);

  // 4. Alcance usuario NO global de sede 2 pide Sede Principal -> forzado a sede 2
  llamadas.consultarHistorialTurnos.length = 0;
  await ejecutarTool(
    turnosTool,
    { tipo: 'cerrados', sucursal: 'Sede Principal' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(llamadas.consultarHistorialTurnos[0].sucursalId, 2);
});

// ─── B10 y E3: productos-ranking ─────────────────────────────────────────────

Deno.test('Tool productos-ranking: B10 más vendidos (ocultando ganancia sin permiso), E3 sin movimiento y alcance', async () => {
  const { container, llamadas } = crearMockContainerFase3A();

  // 1. B10 sin permiso financiero -> no incluye gananciaGenerada
  const resTop = await ejecutarTool(
    productosRankingTool,
    { orden: 'mas_vendidos', sucursal: 'Sucursal Norte' },
    container,
    crearSesion({ esGlobal: true, permisos: [PERMISSIONS.MCP_CONSULTAR] }),
  );
  assertEquals(Boolean(resTop.isError), false);
  assertEquals(resTop.data?.tipo, 'ranking');
  assertEquals(resTop.data?.filas?.[0]['sku'], 'TAL-001');
  assertEquals('gananciaGenerada' in (resTop.data?.filas?.[0] ?? {}), false);

  // 2. E3 sin movimiento en 30 días
  const resSinMov = await ejecutarTool(
    productosRankingTool,
    { orden: 'sin_movimiento', ultimosDias: 30 },
    container,
    crearSesion({ esGlobal: true }),
  );
  assertEquals(Boolean(resSinMov.isError), false);
  assertEquals(resSinMov.data?.tipo, 'tabla');
  assertEquals(resSinMov.data?.filas?.[0]['sku'], 'OLD-01');

  // 3. Ambigüedad y no encontrada
  assertEquals((await ejecutarTool(productosRankingTool, { sucursal: 'nort' }, container, crearSesion({ esGlobal: true }))).isError, true);
  assertEquals((await ejecutarTool(productosRankingTool, { sucursal: 'No Existe' }, container, crearSesion({ esGlobal: true }))).isError, true);

  // 4. Alcance usuario NO global de sede 2 pide Sede Principal -> forzado a sede 2
  llamadas.consultarRankingProductos.length = 0;
  await ejecutarTool(
    productosRankingTool,
    { orden: 'mas_vendidos', sucursal: 'Sede Principal' },
    container,
    crearSesion({ esGlobal: false, sucursalId: 2, sucursalesPermitidas: [2] }),
  );
  assertEquals(llamadas.consultarRankingProductos[0].sucursalId, 2);
});
