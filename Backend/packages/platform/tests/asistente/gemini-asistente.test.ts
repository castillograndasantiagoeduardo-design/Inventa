import { assertEquals } from 'jsr:@std/assert@^1';
import { Result } from '@inventa/shared-kernel';
import { ErrorComunicacionAsistenteError, type IMcpToolClient } from '@inventa/core';
import {
  construirSystemPromptAsistente,
  GeminiAsistenteService,
  McpHttpClient,
} from '../../mod.ts';

Deno.test('GeminiAsistenteService: responde con mensaje informativo si GEMINI_API_KEY no está configurada', async () => {
  const mockToolLister = () =>
    Promise.resolve([
      { name: 'consulta-stock', description: 'Consulta existencias' },
      { name: 'stock-bajo', description: 'Alertas de stock bajo' },
    ]);

  const service = new GeminiAsistenteService({ apiKey: '' }, mockToolLister);

  const res = await service.procesarMensaje({
    mensaje: 'Hola asistente',
    tokenJwt: 'mock-token',
    usuarioId: 'user-uuid-1',
  });

  assertEquals(res.isSuccess, true);
  assertEquals(res.value.respuesta.includes('Asistente IA de Inventa'), true);
  assertEquals(res.value.respuesta.includes('consulta-stock'), true);
  assertEquals(res.value.toolsEjecutadas.length, 0);
});

Deno.test('GeminiAsistenteService: lista las tools autorizadas desde el listador provisto', async () => {
  let listadorInvocado = false;
  const mockToolLister = (_token: string) => {
    listadorInvocado = true;
    return Promise.resolve([
      { name: 'ventas-periodo', description: 'Balance de ventas' },
    ]);
  };

  const service = new GeminiAsistenteService({ apiKey: '' }, mockToolLister);

  const res = await service.procesarMensaje({
    mensaje: 'Muéstrame las ventas',
    tokenJwt: 'mock-token',
    usuarioId: 'user-uuid-1',
  });

  assertEquals(res.isSuccess, true);
  assertEquals(listadorInvocado, true);
  assertEquals(res.value.respuesta.includes('ventas-periodo'), true);
});

Deno.test('McpHttpClient: no devuelve [] en silencio si /tools falla y parsea textoParaModelo + data en /execute', async () => {
  const clientError = new McpHttpClient('http://mcp.local', () =>
    Promise.resolve(
      new Response(JSON.stringify({ error: 'INTERNAL', message: 'Fallo interno MCP' }), {
        status: 500,
      }),
    ),
  );

  const failList = await clientError.listarTools('token-1');
  assertEquals(failList.isFailure, true);
  assertEquals(failList.error.code, 'ERROR_COMUNICACION_ASISTENTE');

  const clientOk = new McpHttpClient('http://mcp.local', (input) => {
    const url = String(input);
    if (url.endsWith('/tools')) {
      return Promise.resolve(
        new Response(
          JSON.stringify({
            tools: [
              {
                name: 'consulta-stock',
                description: 'Consulta inventario',
                requiereConfirmacion: false,
              },
            ],
          }),
          { status: 200 },
        ),
      );
    }
    return Promise.resolve(
      new Response(
        JSON.stringify({
          content: [{ type: 'text', text: 'Texto completo de 100 filas' }],
          textoParaModelo: 'Resumen compacto de 10 filas',
          data: {
            tipo: 'tabla',
            titulo: 'Inventario Sucursal Norte',
            columnas: [{ key: 'nombre', label: 'Producto' }],
            filas: [{ nombre: 'Martillo' }],
          },
          isError: false,
        }),
        { status: 200 },
      ),
    );
  });

  const toolsOk = await clientOk.listarTools('token-1');
  assertEquals(toolsOk.isSuccess, true);
  assertEquals(toolsOk.value.length, 1);

  const execOk = await clientOk.ejecutarTool('consulta-stock', { sucursal: 'Norte' }, 'token-1');
  assertEquals(execOk.isSuccess, true);
  assertEquals(execOk.value.texto, 'Texto completo de 100 filas');
  assertEquals(execOk.value.textoParaModelo, 'Resumen compacto de 10 filas');
  assertEquals(execOk.value.data?.tipo, 'tabla');
});

Deno.test('construirSystemPromptAsistente: inyecta fecha en zona America/Bogota y directrices clave', () => {
  // 2026-12-02 03:00:00 UTC equivale a 2026-12-01 22:00:00 en Bogotá (UTC-5)
  const prompt = construirSystemPromptAsistente(new Date('2026-12-02T03:00:00.000Z'));

  assertEquals(prompt.includes('2026-12-01'), true);
  assertEquals(prompt.includes('comparar_sucursales'), true);
  assertEquals(prompt.includes('NUNCA PIDAS IDs'), true);
  assertEquals(prompt.includes('NO PIDAS PARÁMETROS OPCIONALES'), true);
});

Deno.test('GeminiAsistenteService: propaga error de comunicación si falla el listado de tools', async () => {
  const fakeClient: IMcpToolClient = {
    listarTools: () =>
      Promise.resolve(Result.fail(new ErrorComunicacionAsistenteError('MCP fuera de línea'))),
    ejecutarTool: () => Promise.reject(new Error('No debe ejecutarse')),
  };

  const service = new GeminiAsistenteService({
    apiKey: 'fake-key',
    mcpToolClient: fakeClient,
  });

  const res = await service.procesarMensaje({
    mensaje: '¿Cuántas sucursales activas hay?',
    tokenJwt: 'token-1',
    usuarioId: 'user-1',
  });

  assertEquals(res.isFailure, true);
  assertEquals(res.error.code, 'ERROR_COMUNICACION_ASISTENTE');
});

Deno.test('GeminiAsistenteService: envía solo textoParaModelo a Gemini y recolecta data en resultados', async () => {
  const historialRecibidoPorModelo: Array<unknown> = [];
  let turno = 0;

  const fakeClient: IMcpToolClient = {
    listarTools: () =>
      Promise.resolve(
        Result.ok([
          {
            name: 'stock-bajo',
            description: 'Stock bajo por sucursal',
            requiereConfirmacion: false,
            inputSchema: { type: 'object', properties: { sucursal: { type: 'string' } } },
          },
        ]),
      ),
    ejecutarTool: () =>
      Promise.resolve(
        Result.ok({
          texto: 'LISTA GIGANTE COMPLETA DE 80 PRODUCTOS QUE NO DEBE IR AL MODELO',
          textoParaModelo: 'Total de registros: 80 ... y 70 más; el detalle completo se muestra al usuario en pantalla.',
          isError: false,
          data: {
            tipo: 'tabla',
            titulo: 'Stock bajo Sucursal Norte',
            columnas: [{ key: 'nombre', label: 'Producto' }],
            filas: [{ nombre: 'Cemento Gris' }],
          },
        }),
      ),
  };

  const service = new GeminiAsistenteService({
    apiKey: 'fake-key',
    mcpToolClient: fakeClient,
    ahoraProvider: () => new Date('2026-12-01T15:00:00.000Z'),
    modelFactory: () => ({
      generateContent: ({ contents }) => {
        turno++;
        historialRecibidoPorModelo.push(structuredClone(contents));
        if (turno === 1) {
          return Promise.resolve({
            response: {
              candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'stock_bajo', args: { sucursal: 'Norte' } } }] } }],
              functionCalls: () => [{ name: 'stock_bajo', args: { sucursal: 'Norte' } }],
              text: () => '',
            },
          });
        }
        return Promise.resolve({
          response: {
            candidates: [{ content: { role: 'model', parts: [{ text: 'Hay 80 productos con stock bajo en Sucursal Norte.' }] } }],
            functionCalls: () => undefined,
            text: () => 'Hay 80 productos con stock bajo en Sucursal Norte.',
          },
        });
      },
    }),
  });

  const res = await service.procesarMensaje({
    mensaje: 'Stock bajo de sucursal norte',
    tokenJwt: 'token-1',
    usuarioId: 'user-1',
  });

  assertEquals(res.isSuccess, true);
  assertEquals(res.value.toolsEjecutadas, ['stock-bajo']);
  assertEquals(res.value.resultados?.length, 1);
  assertEquals(res.value.resultados?.[0].tool, 'stock-bajo');
  assertEquals(res.value.resultados?.[0].data.titulo, 'Stock bajo Sucursal Norte');

  const segundoTurnoSerializado = JSON.stringify(historialRecibidoPorModelo[1]);
  assertEquals(segundoTurnoSerializado.includes('el detalle completo se muestra al usuario en pantalla'), true);
  assertEquals(segundoTurnoSerializado.includes('LISTA GIGANTE COMPLETA DE 80 PRODUCTOS'), false);
});

Deno.test('GeminiAsistenteService: NO ejecuta tools con requiereConfirmacion y devuelve confirmacionPendiente', async () => {
  let toolEjecutadaEnServidor = false;

  const fakeClient: IMcpToolClient = {
    listarTools: () =>
      Promise.resolve(
        Result.ok([
          {
            name: 'ajustar-stock',
            description: 'Ajusta unidades de inventario',
            requiereConfirmacion: true,
            inputSchema: { type: 'object', properties: { producto: { type: 'string' }, cantidad: { type: 'number' } } },
          },
        ]),
      ),
    ejecutarTool: () => {
      toolEjecutadaEnServidor = true;
      return Promise.reject(new Error('Nunca debe ejecutarse sin confirmación'));
    },
  };

  const service = new GeminiAsistenteService({
    apiKey: 'fake-key',
    mcpToolClient: fakeClient,
    modelFactory: () => ({
      generateContent: () =>
        Promise.resolve({
          response: {
            candidates: [{ content: { role: 'model', parts: [] } }],
            functionCalls: () => [
              {
                name: 'ajustar_stock',
                args: { producto: 'Taladro Percutor', cantidad: 10, sucursal: 'Norte' },
              },
            ],
            text: () => '',
          },
        }),
    }),
  });

  const res = await service.procesarMensaje({
    mensaje: 'Agrega 10 unidades de Taladro Percutor en sucursal Norte',
    tokenJwt: 'token-1',
    usuarioId: 'user-1',
  });

  assertEquals(res.isSuccess, true);
  assertEquals(toolEjecutadaEnServidor, false);
  assertEquals(res.value.toolsEjecutadas, []);
  assertEquals(res.value.confirmacionPendiente?.tool, 'ajustar-stock');
  assertEquals(res.value.confirmacionPendiente?.argumentos['producto'], 'Taladro Percutor');
  assertEquals(res.value.confirmacionPendiente?.resumen.includes('Taladro Percutor'), true);
});
