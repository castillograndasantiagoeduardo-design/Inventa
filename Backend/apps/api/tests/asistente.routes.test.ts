import { assertEquals } from 'jsr:@std/assert@^1';
import { Hono } from 'hono';
import { Result } from '@inventa/shared-kernel';
import type { AppContainer } from '@inventa/composition';
import {
  ErrorComunicacionAsistenteError,
  ToolRequiereConfirmacionError,
} from '@inventa/core';
import { createAsistenteRoutes } from '../src/routes/asistente.routes.ts';

function crearMockContainerParaApi(permisosUsuario: string[] = ['mcp:consultar', 'mcp:ejecutar-herramientas']) {
  return {
    autenticacion: {
      validarPermiso: {
        execute: (req: { accessToken: string; permisoRequerido?: string | string[] }) => {
          if (req.accessToken === 'token-invalido') {
            return Promise.resolve(Result.fail({ code: 'TOKEN_INVALIDO', message: 'Token revocado' } as never));
          }
          const requerido = req.permisoRequerido;
          if (typeof requerido === 'string' && !permisosUsuario.includes(requerido)) {
            return Promise.resolve(Result.fail({ code: 'PERMISO_DENEGADO', message: 'Sin permiso' } as never));
          }
          return Promise.resolve(
            Result.ok({
              usuarioId: 'user-uuid-1',
              rolId: 1,
              permisos: permisosUsuario,
            }),
          );
        },
      },
    },
    asistente: {
      conversar: {
        execute: (req: { mensaje: string }) => {
          if (req.mensaje === 'forzar-fallo-mcp') {
            return Promise.resolve(Result.fail(new ErrorComunicacionAsistenteError('MCP no responde')));
          }
          if (req.mensaje === 'ajustar stock taladro') {
            return Promise.resolve(
              Result.ok({
                respuesta: 'Confirma si deseas ajustar el stock.',
                toolsEjecutadas: [],
                confirmacionPendiente: {
                  tool: 'ajustar-stock',
                  argumentos: { producto: 'Taladro', cantidad: 5 },
                  resumen: 'Ajustar stock del producto "Taladro" (5 unidades)',
                },
              }),
            );
          }
          return Promise.resolve(
            Result.ok({
              respuesta: `Procesado: ${req.mensaje}. Existencias: 15 unidades.`,
              toolsEjecutadas: ['consulta-stock'],
              resultados: [
                {
                  tool: 'consulta-stock',
                  data: {
                    tipo: 'tabla',
                    titulo: 'Inventario Sede Principal',
                    columnas: [{ key: 'nombre', label: 'Producto' }],
                    filas: [{ nombre: 'Laptop Pro', stock: 15 }],
                  },
                },
              ],
            }),
          );
        },
      },
      ejecutarConsultaRapida: {
        execute: (req: { tool: string; argumentos?: Record<string, unknown> }) => {
          if (req.tool === 'crear-producto' || req.tool === 'ajustar-stock') {
            return Promise.resolve(Result.fail(new ToolRequiereConfirmacionError(req.tool)));
          }
          return Promise.resolve(
            Result.ok({
              tool: req.tool,
              respuesta: '3 sucursales activas encontradas.',
              isError: false,
              data: {
                tipo: 'metricas',
                titulo: 'Sucursales activas',
                metricas: [{ key: 'activas', label: 'Activas', valor: 3, format: 'numero' }],
              },
            }),
          );
        },
      },
      confirmarOperacion: {
        execute: (req: { tool: string; argumentos?: Record<string, unknown> }) => {
          return Promise.resolve(
            Result.ok({
              tool: req.tool,
              respuesta: 'Stock ajustado exitosamente.',
              isError: false,
              data: {
                tipo: 'metricas',
                titulo: 'Ajuste aplicado',
                metricas: [{ key: 'nuevoStock', label: 'Nuevo stock', valor: 20, format: 'numero' }],
              },
            }),
          );
        },
      },
    },
  } as unknown as AppContainer;
}

Deno.test('Rutas Asistente: POST /chat rechaza peticiones sin cabecera Authorization ni cookie (401)', async () => {
  const container = crearMockContainerParaApi();
  const app = new Hono();
  app.route('/asistente', createAsistenteRoutes(container));

  const res = await app.request('/asistente/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mensaje: '¿Hay stock?' }),
  });

  assertEquals(res.status, 401);
  const json = await res.json();
  assertEquals(json.error, 'TOKEN_INVALIDO');
});

Deno.test('Rutas Asistente: POST /chat rechaza cuerpo con mensaje vacío (400)', async () => {
  const container = crearMockContainerParaApi();
  const app = new Hono();
  app.route('/asistente', createAsistenteRoutes(container));

  const res = await app.request('/asistente/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-valido',
    },
    body: JSON.stringify({ mensaje: '   ' }),
  });

  assertEquals(res.status, 400);
  const json = await res.json();
  assertEquals(json.error, 'VALIDATION_ERROR');
});

Deno.test('Rutas Asistente: POST /chat retorna resultados estructurados, soporta cookie HttpOnly y confirmacionPendiente', async () => {
  const container = crearMockContainerParaApi();
  const app = new Hono();
  app.route('/asistente', createAsistenteRoutes(container));

  const resLectura = await app.request('/asistente/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: 'access_token=token-cookie-valido',
    },
    body: JSON.stringify({
      mensaje: '¿Cuál es el stock de laptops?',
      historial: [],
    }),
  });

  assertEquals(resLectura.status, 200);
  const jsonLectura = await resLectura.json();
  assertEquals(jsonLectura.respuesta.includes('15 unidades'), true);
  assertEquals(jsonLectura.toolsEjecutadas, ['consulta-stock']);
  assertEquals(jsonLectura.resultados?.length, 1);
  assertEquals(jsonLectura.resultados[0].data.tipo, 'tabla');

  const resConfirm = await app.request('/asistente/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-valido',
    },
    body: JSON.stringify({ mensaje: 'ajustar stock taladro' }),
  });

  assertEquals(resConfirm.status, 200);
  const jsonConfirm = await resConfirm.json();
  assertEquals(jsonConfirm.confirmacionPendiente?.tool, 'ajustar-stock');

  const resFallo = await app.request('/asistente/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-valido',
    },
    body: JSON.stringify({ mensaje: 'forzar-fallo-mcp' }),
  });

  assertEquals(resFallo.status, 502);
  const jsonFallo = await resFallo.json();
  assertEquals(jsonFallo.error, 'ERROR_COMUNICACION_ASISTENTE');
});

Deno.test('Rutas Asistente: POST /consulta-rapida ejecuta chips de lectura (200) y rechaza tools de escritura (422)', async () => {
  const container = crearMockContainerParaApi(['mcp:consultar']);
  const app = new Hono();
  app.route('/asistente', createAsistenteRoutes(container));

  const resOk = await app.request('/asistente/consulta-rapida', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: 'access_token=token-cookie-valido',
    },
    body: JSON.stringify({ tool: 'sucursales-activas', argumentos: {} }),
  });

  assertEquals(resOk.status, 200);
  const jsonOk = await resOk.json();
  assertEquals(jsonOk.tool, 'sucursales-activas');
  assertEquals(jsonOk.data?.tipo, 'metricas');

  const resRechazada = await app.request('/asistente/consulta-rapida', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-valido',
    },
    body: JSON.stringify({ tool: 'ajustar-stock', argumentos: { cantidad: 3 } }),
  });

  assertEquals(resRechazada.status, 422);
  const jsonRechazada = await resRechazada.json();
  assertEquals(jsonRechazada.error, 'TOOL_REQUIERE_CONFIRMACION');
});

Deno.test('Rutas Asistente: POST /confirmar exige permiso mcp:ejecutar-herramientas (403 vs 200)', async () => {
  const appSoloLectura = new Hono();
  appSoloLectura.route('/asistente', createAsistenteRoutes(crearMockContainerParaApi(['mcp:consultar'])));

  const res403 = await appSoloLectura.request('/asistente/confirmar', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-valido',
    },
    body: JSON.stringify({ tool: 'ajustar-stock', argumentos: { producto: 'Taladro', cantidad: 5 } }),
  });
  assertEquals(res403.status, 403);

  const appConEjecucion = new Hono();
  appConEjecucion.route(
    '/asistente',
    createAsistenteRoutes(crearMockContainerParaApi(['mcp:consultar', 'mcp:ejecutar-herramientas'])),
  );

  const res200 = await appConEjecucion.request('/asistente/confirmar', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer token-valido',
    },
    body: JSON.stringify({ tool: 'ajustar-stock', argumentos: { producto: 'Taladro', cantidad: 5 } }),
  });
  assertEquals(res200.status, 200);
  const json200 = await res200.json();
  assertEquals(json200.tool, 'ajustar-stock');
  assertEquals(json200.isError, false);
});
