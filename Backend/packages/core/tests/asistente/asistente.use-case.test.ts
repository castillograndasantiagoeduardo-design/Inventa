import { assertEquals } from 'jsr:@std/assert@^1';
import { DomainError, Result } from '@inventa/shared-kernel';
import {
  ConfirmarOperacionMcpUseCase,
  ConversarConAsistenteUseCase,
  EjecutarConsultaRapidaMcpUseCase,
  ErrorComunicacionAsistenteError,
  type IAsistenteService,
  type IMcpToolClient,
  type McpToolInfo,
  type PeticionAsistenteInput,
  type RespuestaAsistenteOutput,
  type ResultadoEjecucionToolMcp,
} from '../../mod.ts';

class MockAsistenteService implements IAsistenteService {
  public llamadas: PeticionAsistenteInput[] = [];
  public respuestaSimulada: RespuestaAsistenteOutput = {
    respuesta: 'El stock disponible de laptops es de 15 unidades en la Sede Principal.',
    toolsEjecutadas: ['consulta-stock'],
  };

  public procesarMensaje(input: PeticionAsistenteInput) {
    this.llamadas.push(input);
    return Promise.resolve(Result.ok(this.respuestaSimulada));
  }
}

class MockMcpToolClient implements IMcpToolClient {
  public toolsSimuladas: McpToolInfo[] = [
    {
      name: 'sucursales-activas',
      description: 'Lista las sucursales activas',
      requiereConfirmacion: false,
    },
    {
      name: 'ajustar-stock',
      description: 'Ajusta existencias de inventario',
      requiereConfirmacion: true,
    },
  ];
  public falloListar?: DomainError;
  public ejecuciones: Array<{ toolName: string; args: Record<string, unknown>; tokenJwt: string }> = [];
  public respuestaEjecucion: ResultadoEjecucionToolMcp = {
    texto: 'Resultado completo de la herramienta',
    textoParaModelo: 'Resumen compacto',
    isError: false,
    data: {
      tipo: 'metricas',
      titulo: 'Sucursales activas',
      metricas: [{ key: 'activas', label: 'Sucursales activas', valor: 3, format: 'numero' }],
    },
  };

  public listarTools(_tokenJwt: string): Promise<Result<McpToolInfo[], DomainError>> {
    if (this.falloListar) {
      return Promise.resolve(Result.fail(this.falloListar));
    }
    return Promise.resolve(Result.ok(this.toolsSimuladas));
  }

  public ejecutarTool(
    toolName: string,
    args: Record<string, unknown>,
    tokenJwt: string,
  ): Promise<Result<ResultadoEjecucionToolMcp, DomainError>> {
    this.ejecuciones.push({ toolName, args, tokenJwt });
    return Promise.resolve(Result.ok(this.respuestaEjecucion));
  }
}

Deno.test('ConversarConAsistenteUseCase: rechaza mensajes vacíos o con solo espacios', async () => {
  const service = new MockAsistenteService();
  const useCase = new ConversarConAsistenteUseCase(service);

  const res = await useCase.execute({
    mensaje: '    ',
    tokenJwt: 'mock-jwt-token',
    usuarioId: 'user-uuid-1',
  });

  assertEquals(res.isFailure, true);
  assertEquals(res.error.code, 'MENSAJE_ASISTENTE_VACIO');
  assertEquals(service.llamadas.length, 0);
});

Deno.test('ConversarConAsistenteUseCase: procesa mensaje válido y retorna respuesta del asistente', async () => {
  const service = new MockAsistenteService();
  const useCase = new ConversarConAsistenteUseCase(service);

  const res = await useCase.execute({
    mensaje: '¿Cuánto stock de laptops tenemos?',
    tokenJwt: 'mock-jwt-token',
    usuarioId: 'user-uuid-1',
    historial: [{ rol: 'user', texto: 'Hola' }],
  });

  assertEquals(res.isSuccess, true);
  assertEquals(res.value.respuesta.includes('15 unidades'), true);
  assertEquals(res.value.toolsEjecutadas, ['consulta-stock']);
  assertEquals(service.llamadas.length, 1);
  assertEquals(service.llamadas[0].mensaje, '¿Cuánto stock de laptops tenemos?');
});

Deno.test('EjecutarConsultaRapidaMcpUseCase: ejecuta tool de lectura directamente y devuelve data estructurada', async () => {
  const client = new MockMcpToolClient();
  const useCase = new EjecutarConsultaRapidaMcpUseCase(client);

  const res = await useCase.execute({
    tool: 'sucursales-activas',
    argumentos: {},
    tokenJwt: 'jwt-superadmin',
    usuarioId: 'user-uuid-1',
  });

  assertEquals(res.isSuccess, true);
  assertEquals(res.value.tool, 'sucursales-activas');
  assertEquals(res.value.data?.tipo, 'metricas');
  assertEquals(client.ejecuciones.length, 1);
  assertEquals(client.ejecuciones[0].tokenJwt, 'jwt-superadmin');
});

Deno.test('EjecutarConsultaRapidaMcpUseCase: rechaza tools de escritura con requiereConfirmacion', async () => {
  const client = new MockMcpToolClient();
  const useCase = new EjecutarConsultaRapidaMcpUseCase(client);

  const res = await useCase.execute({
    tool: 'ajustar-stock',
    argumentos: { producto: 'Taladro', cantidad: 5 },
    tokenJwt: 'jwt-superadmin',
    usuarioId: 'user-uuid-1',
  });

  assertEquals(res.isFailure, true);
  assertEquals(res.error.code, 'TOOL_REQUIERE_CONFIRMACION');
  assertEquals(client.ejecuciones.length, 0);
});

Deno.test('ConfirmarOperacionMcpUseCase: ejecuta tool con requiereConfirmacion si está autorizada y rechaza no autorizadas', async () => {
  const client = new MockMcpToolClient();
  const useCase = new ConfirmarOperacionMcpUseCase(client);

  const okRes = await useCase.execute({
    tool: 'ajustar-stock',
    argumentos: { producto: 'Taladro', cantidad: 5 },
    tokenJwt: 'jwt-superadmin',
    usuarioId: 'user-uuid-1',
  });

  assertEquals(okRes.isSuccess, true);
  assertEquals(okRes.value.tool, 'ajustar-stock');
  assertEquals(client.ejecuciones.length, 1);

  const noAutorizadaRes = await useCase.execute({
    tool: 'crear-producto',
    argumentos: { nombre: 'Sierra' },
    tokenJwt: 'jwt-sin-permiso-crear',
    usuarioId: 'user-uuid-1',
  });

  assertEquals(noAutorizadaRes.isFailure, true);
  assertEquals(noAutorizadaRes.error.code, 'TOOL_NO_ENCONTRADA');
  assertEquals(client.ejecuciones.length, 1);
});

Deno.test('ConfirmarOperacionMcpUseCase: propaga error de comunicación cuando falla listarTools', async () => {
  const client = new MockMcpToolClient();
  client.falloListar = new ErrorComunicacionAsistenteError('Servidor MCP caído');
  const useCase = new ConfirmarOperacionMcpUseCase(client);

  const res = await useCase.execute({
    tool: 'ajustar-stock',
    argumentos: {},
    tokenJwt: 'jwt-superadmin',
    usuarioId: 'user-uuid-1',
  });

  assertEquals(res.isFailure, true);
  assertEquals(res.error.code, 'ERROR_COMUNICACION_ASISTENTE');
});
