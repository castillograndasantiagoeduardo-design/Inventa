import { assertEquals } from 'jsr:@std/assert@^1';
import { Hono } from 'hono';
import { Result } from '@inventa/shared-kernel';
import { PERMISSIONS, TOOL_NAMES } from '@inventa/contracts';
import type { AppContainer } from '@inventa/composition';
import {
  ConfirmarOperacionMcpUseCase,
  EjecutarConsultaRapidaMcpUseCase,
} from '@inventa/core';
import { McpHttpClient } from '@inventa/platform';
import { createAsistenteRoutes } from '../../api/src/routes/asistente.routes.ts';
import { createMcpHttpServer } from '../src/server.ts';
import { SessionManager } from '../src/session/session-manager.ts';

function crearContainerIntegracion() {
  const sucursales = [
    { id: 1, nombre: 'Sucursal Norte', isActive: true },
    { id: 2, nombre: 'Sucursal Sur', isActive: true },
  ];

  const stockPorSucursal: Record<number, Array<Record<string, unknown>>> = {
    1: [{ productoId: 'p-1', nombreProducto: 'Taladro Norte', sku: 'SKU-N1', sucursalId: 1, nombreSucursal: 'Sucursal Norte', stockActual: 12, stockMinimo: 5, precioVenta: 250000 }],
    2: [{ productoId: 'p-2', nombreProducto: 'Sierra Sur', sku: 'SKU-S2', sucursalId: 2, nombreSucursal: 'Sucursal Sur', stockActual: 8, stockMinimo: 3, precioVenta: 420000 }],
  };

  const container = {
    autenticacion: {
      validarPermiso: {
        execute: (req: { accessToken: string; permisoRequerido?: string | string[] }) => {
          const esSuperAdmin = req.accessToken === 'jwt-superadmin';
          const permisos: string[] = esSuperAdmin
            ? [
                PERMISSIONS.MCP_CONSULTAR,
                PERMISSIONS.MCP_EJECUTAR_HERRAMIENTAS,
                PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS,
                PERMISSIONS.INVENTARIO_LEER,
                PERMISSIONS.INVENTARIO_ESCRIBIR,
                PERMISSIONS.ADMIN_VER_METRICAS_GLOBALES,
              ]
            : [
                PERMISSIONS.MCP_CONSULTAR,
                PERMISSIONS.INVENTARIO_LEER,
              ];

          const reqPerm = req.permisoRequerido;
          if (typeof reqPerm === 'string' && !permisos.includes(reqPerm)) {
            return Promise.resolve(Result.fail({ code: 'PERMISO_DENEGADO', message: 'Sin permiso' } as never));
          }

          return Promise.resolve(
            Result.ok({
              usuarioId: esSuperAdmin ? 'admin-global' : 'op-norte-1',
              rolId: esSuperAdmin ? 1 : 2,
              permisos,
            }),
          );
        },
      },
      resolverAlcanceSucursal: {
        execute: (req: { usuarioId?: string; actor?: { usuarioId: string }; sucursalIdSolicitada?: number | null }) => {
          const uid = req.usuarioId ?? req.actor?.usuarioId;
          if (uid === 'admin-global') {
            return Promise.resolve(
              Result.ok({
                esGlobal: true,
                sucursalIdEfectiva: req.sucursalIdSolicitada ?? null,
                sucursalesPermitidas: () => undefined,
              }),
            );
          }
          // Usuario no global acotado estrictamente a Sucursal 1
          return Promise.resolve(
            Result.ok({
              esGlobal: false,
              sucursalIdEfectiva: 1,
              sucursalesPermitidas: () => [1],
            }),
          );
        },
      },
    },
    administracion: {
      listarSucursales: {
        execute: () => Promise.resolve(Result.ok(sucursales)),
      },
    },
    inventario: {
      listarStockSucursal: {
        execute: (req: { sucursalId: number; page?: number }) => {
          const items = stockPorSucursal[req.sucursalId] ?? [];
          if (req.page !== undefined) {
            return Promise.resolve(
              Result.ok({
                items,
                total: items.length,
                totalPaginas: 1,
                pagina: req.page,
                limite: 100,
              }),
            );
          }
          return Promise.resolve(Result.ok(items));
        },
      },
      crearProducto: {
        execute: (req: { nombre: string; sku: string; precioVenta: number; precioCompra: number; categoriaId: number; proveedorId: number }) =>
          Promise.resolve(
            Result.ok({
              id: 'prod-nuevo-1',
              nombre: req.nombre,
              sku: req.sku,
              precioVenta: req.precioVenta,
              precioCompra: req.precioCompra,
              categoriaId: req.categoriaId,
              proveedorId: req.proveedorId,
              isActive: true,
            }),
          ),
      },
    },
    mcp: {
      registrarLog: {
        execute: () => Promise.resolve(Result.ok(undefined)),
      },
    },
  } as unknown as AppContainer;

  return container;
}

Deno.test('Integración E2E: /tools, /execute (límite body/JSON), apps/api y aislamiento por sucursal', async () => {
  const container = crearContainerIntegracion();
  const mcpServer = createMcpHttpServer(container, {
    port: 0,
    host: '127.0.0.1',
    corsOrigenes: 'http://localhost:3000',
    maxBodyBytes: 512,
  });

  await new Promise<void>((resolve) => mcpServer.listen(0, '127.0.0.1', () => resolve()));
  const { port } = mcpServer.address() as { port: number };
  const mcpBaseUrl = `http://127.0.0.1:${port}`;

  try {
    // Cablear apps/api con McpHttpClient apuntando al servidor HTTP MCP real
    const mcpClient = new McpHttpClient(mcpBaseUrl);
    (container as unknown as Record<string, unknown>).asistente = {
      conversar: { execute: () => Promise.resolve(Result.ok({ respuesta: 'ok', toolsEjecutadas: [] })) },
      confirmarOperacion: new ConfirmarOperacionMcpUseCase(mcpClient),
      ejecutarConsultaRapida: new EjecutarConsultaRapidaMcpUseCase(mcpClient),
    };

    const apiApp = new Hono();
    apiApp.route('/asistente', createAsistenteRoutes(container));

    // 1. GET /tools: usuario no global no ve tools de escritura ni financieras
    const toolsOpRes = await fetch(`${mcpBaseUrl}/tools`, {
      headers: { Authorization: 'Bearer jwt-operador-norte' },
    });
    assertEquals(toolsOpRes.status, 200);
    const toolsOpJson = await toolsOpRes.json() as { tools: Array<{ name: string; requiereConfirmacion: boolean }> };
    assertEquals(toolsOpJson.tools.some((t) => t.name === TOOL_NAMES.CONSULTA_STOCK), true);
    assertEquals(toolsOpJson.tools.some((t) => t.name === TOOL_NAMES.CREAR_PRODUCTO), false);
    assertEquals(toolsOpJson.tools.some((t) => t.name === TOOL_NAMES.METRICAS_GLOBALES), false);

    // SuperAdmin sí ve crear-producto con requiereConfirmacion=true
    const toolsSaRes = await fetch(`${mcpBaseUrl}/tools`, {
      headers: { Authorization: 'Bearer jwt-superadmin' },
    });
    assertEquals(toolsSaRes.status, 200);
    const toolsSaJson = await toolsSaRes.json() as { tools: Array<{ name: string; requiereConfirmacion: boolean }> };
    const crearProdDef = toolsSaJson.tools.find((t) => t.name === TOOL_NAMES.CREAR_PRODUCTO);
    assertEquals(crearProdDef?.requiereConfirmacion, true);

    // 2. POST /execute: rechaza body > maxBodyBytes (413) y JSON inválido (400)
    const bodyGrande = JSON.stringify({ tool: 'consulta-stock', arguments: { padding: 'x'.repeat(700) } });
    const res413 = await fetch(`${mcpBaseUrl}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-superadmin' },
      body: bodyGrande,
    });
    assertEquals(res413.status, 413);
    await res413.body?.cancel();

    const res400 = await fetch(`${mcpBaseUrl}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer jwt-superadmin' },
      body: '{json-roto',
    });
    assertEquals(res400.status, 400);
    await res400.body?.cancel();

    // 3. Aislamiento de sucursal E2E vía apps/api -> McpHttpClient -> mcp-server:
    // Operador de Sucursal Norte (id=1) intenta pedir "Sucursal Sur" (id=2)
    const resAlcance = await apiApp.request('/asistente/consulta-rapida', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer jwt-operador-norte',
      },
      body: JSON.stringify({
        tool: TOOL_NAMES.CONSULTA_STOCK,
        argumentos: { sucursal: 'Sucursal Sur' },
      }),
    });
    assertEquals(resAlcance.status, 200);
    const jsonAlcance = await resAlcance.json() as { respuesta: string; data?: { filas?: Array<Record<string, unknown>> } };
    assertEquals(jsonAlcance.respuesta.includes('Taladro Norte'), true);
    assertEquals(jsonAlcance.respuesta.includes('Sierra Sur'), false);

    // 4. POST /asistente/consulta-rapida rechaza crear-producto (422), POST /asistente/confirmar lo ejecuta (200)
    const resRapidaEscritura = await apiApp.request('/asistente/consulta-rapida', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer jwt-superadmin',
      },
      body: JSON.stringify({
        tool: TOOL_NAMES.CREAR_PRODUCTO,
        argumentos: { sku: 'SKU-NEW', nombre: 'Lijadora', categoriaId: 1, proveedorId: 1, precioVenta: 180000, precioCompra: 100000 },
      }),
    });
    assertEquals(resRapidaEscritura.status, 422);

    const resConfirm = await apiApp.request('/asistente/confirmar', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer jwt-superadmin',
      },
      body: JSON.stringify({
        tool: TOOL_NAMES.CREAR_PRODUCTO,
        argumentos: { sku: 'SKU-NEW', nombre: 'Lijadora', categoriaId: 1, proveedorId: 1, precioVenta: 180000, precioCompra: 100000 },
      }),
    });
    assertEquals(resConfirm.status, 200);
    const jsonConfirm = await resConfirm.json() as { isError: boolean; respuesta: string };
    assertEquals(jsonConfirm.isError, false);
    assertEquals(jsonConfirm.respuesta.includes('Lijadora'), true);
  } finally {
    await new Promise<void>((resolve) => mcpServer.close(() => resolve()));
  }
});

Deno.test('SessionManager TTL: expira y purga sesiones SSE vencidas', () => {
  const manager = new SessionManager(1000);
  const t0 = 1_700_000_000_000;

  manager.registrar(
    'sse-1',
    {
      usuarioId: 'u-1',
      rolId: 1,
      permisos: [],
      esGlobal: true,
      sucursalId: null,
      sessionId: 'sse-1',
      createdAt: new Date(t0),
      actor: { usuarioId: 'u-1', ip: '127.0.0.1' },
    },
    {} as never,
    t0,
  );
  assertEquals(manager.cantidadSesionesActivas, 1);
  assertEquals(manager.obtener('sse-1', t0 + 500)?.contexto.usuarioId, 'u-1');
  assertEquals(manager.obtener('sse-1', t0 + 1500), undefined);
  assertEquals(manager.cantidadSesionesActivas, 0);
});
