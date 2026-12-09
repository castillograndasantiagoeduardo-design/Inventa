import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import nodeModule from 'node:module';
import type { IHttpClient } from '../../../lib/api/http-client.ts';

interface NodeModuleConHooks {
  registerHooks?: (hooks: {
    resolve: (
      specifier: string,
      context: unknown,
      nextResolve: (specifier: string, context: unknown) => unknown,
    ) => unknown;
  }) => void;
}

// Resuelve el alias '@/lib/api' usado por el valor por defecto del constructor
// de BranchInventoryService al ejecutar con `node --test` sin bundler.
(nodeModule as unknown as NodeModuleConHooks).registerHooks?.({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/lib/api') {
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export const apiClient = {};',
      };
    }
    return nextResolve(specifier, context);
  },
});

const { BranchInventoryService } = await import('../api/branch-inventory.service.ts');

function crearMockHttp(overrides?: Partial<IHttpClient>): IHttpClient {
  return {
    get: async () => {
      throw new Error('GET no mockeado');
    },
    post: async () => {
      throw new Error('POST no mockeado');
    },
    put: async () => {
      throw new Error('PUT no mockeado');
    },
    patch: async () => {
      throw new Error('PATCH no mockeado');
    },
    delete: async () => {
      throw new Error('DELETE no mockeado');
    },
    ...overrides,
  };
}

describe('BranchInventoryService — Transferencias de mercancía entre sucursales', () => {
  it('listarDestinosTransferencia invoca GET /inventario/transferencias/destinos con sucursalOrigenId y mapea { id, nombre }', async () => {
    let endpointCapturado = '';
    let paramsCapturados: Record<string, unknown> | undefined;

    const http = crearMockHttp({
      get: async <T>(endpoint: string, config?: { params?: Record<string, unknown> }) => {
        endpointCapturado = endpoint;
        paramsCapturados = config?.params;
        return [
          { id: '2', nombre: 'Sucursal Norte' },
          { id: 3, nombre: 'Sucursal Sur' },
        ] as unknown as T;
      },
    });

    const service = new BranchInventoryService(http);
    const destinos = await service.listarDestinosTransferencia(1);

    assert.equal(endpointCapturado, '/inventario/transferencias/destinos');
    assert.deepEqual(paramsCapturados, { sucursalOrigenId: 1 });
    assert.deepEqual(destinos, [
      { id: 2, nombre: 'Sucursal Norte' },
      { id: 3, nombre: 'Sucursal Sur' },
    ]);
  });

  it('listarDestinosTransferencia propaga errores de la API sin ocultarlos', async () => {
    const errorApi = Object.assign(new Error('Sin permiso'), {
      status: 403,
      code: 'PERMISO_DENEGADO',
    });

    const http = crearMockHttp({
      get: async () => {
        throw errorApi;
      },
    });

    const service = new BranchInventoryService(http);
    await assert.rejects(() => service.listarDestinosTransferencia(1), (err: unknown) => {
      assert.equal(err, errorApi);
      return true;
    });
  });

  it('transferirMercancia arma el payload correcto (trim de motivo y null si vacío) y retorna el resultado normalizado', async () => {
    let endpointCapturado = '';
    let bodyCapturado: unknown;

    const respuestaMock = {
      mensaje: 'Transferencia de 15 unidades completada exitosamente.',
      productoId: '123e4567-e89b-12d3-a456-426614174000',
      sucursalOrigenId: 1,
      sucursalDestinoId: 2,
      cantidad: 15,
      movimientoSalidaId: '223e4567-e89b-12d3-a456-426614174001',
      movimientoEntradaId: '323e4567-e89b-12d3-a456-426614174002',
      stockRestanteOrigen: 35,
      stockResultanteDestino: 40,
      fecha: '2026-12-02T15:00:00.000Z',
    };

    const http = crearMockHttp({
      post: async <T>(endpoint: string, body?: unknown) => {
        endpointCapturado = endpoint;
        bodyCapturado = body;
        return respuestaMock as unknown as T;
      },
    });

    const service = new BranchInventoryService(http);
    const resultado = await service.transferirMercancia({
      productoId: '123e4567-e89b-12d3-a456-426614174000',
      sucursalOrigenId: 1,
      sucursalDestinoId: 2,
      cantidad: 15,
      motivo: '  Reabastecimiento urgente  ',
    });

    assert.equal(endpointCapturado, '/inventario/transferencias');
    assert.deepEqual(bodyCapturado, {
      productoId: '123e4567-e89b-12d3-a456-426614174000',
      sucursalOrigenId: 1,
      sucursalDestinoId: 2,
      cantidad: 15,
      motivo: 'Reabastecimiento urgente',
    });
    assert.equal(resultado.stockRestanteOrigen, 35);
    assert.equal(resultado.stockResultanteDestino, 40);

    // Motivo vacío o con espacios se envía como null
    await service.transferirMercancia({
      productoId: '123e4567-e89b-12d3-a456-426614174000',
      sucursalOrigenId: 1,
      sucursalDestinoId: 2,
      cantidad: 5,
      motivo: '   ',
    });
    assert.equal((bodyCapturado as { motivo: string | null }).motivo, null);
  });

  it('transferirMercancia propaga errores de dominio (ej. STOCK_INSUFICIENTE)', async () => {
    const errorStock = Object.assign(new Error('Stock insuficiente en sucursal origen'), {
      status: 409,
      code: 'STOCK_INSUFICIENTE',
    });

    const http = crearMockHttp({
      post: async () => {
        throw errorStock;
      },
    });

    const service = new BranchInventoryService(http);
    await assert.rejects(
      () =>
        service.transferirMercancia({
          productoId: '123e4567-e89b-12d3-a456-426614174000',
          sucursalOrigenId: 1,
          sucursalDestinoId: 2,
          cantidad: 999,
        }),
      (err: unknown) => {
        assert.equal((err as { code?: string }).code, 'STOCK_INSUFICIENTE');
        return true;
      },
    );
  });

  it('listarMovimientosTransferencia invoca GET /inventario/transferencias con filtros limpios y normaliza la respuesta', async () => {
    let endpointCapturado = '';
    let paramsCapturados: Record<string, unknown> | undefined;

    const http = crearMockHttp({
      get: async <T>(endpoint: string, config?: { params?: Record<string, unknown> }) => {
        endpointCapturado = endpoint;
        paramsCapturados = config?.params;
        return {
          items: [
            {
              id: 'mov-1',
              productoId: 'prod-1',
              productoNombre: 'Teclado Mecánico',
              productoSku: 'SKU-TEC-01',
              direccion: 'enviada',
              sucursalOrigenId: 2,
              sucursalOrigenNombre: 'Sede Norte',
              sucursalDestinoId: 1,
              sucursalDestinoNombre: 'Sede Principal',
              cantidad: '12',
              observacion: 'Traslado mensual',
              usuarioId: 'usr-1',
              usuarioNombre: 'Oscar Amaya',
              fecha: '2026-12-04T18:00:00.000Z',
            },
          ],
          total: 1,
          limit: 10,
          offset: 0,
        } as unknown as T;
      },
    });

    const service = new BranchInventoryService(http);
    const res = await service.listarMovimientosTransferencia({
      sucursalId: 2,
      direccion: 'enviadas',
      texto: '  Teclado  ',
      limit: 10,
      offset: 0,
    });

    assert.equal(endpointCapturado, '/inventario/transferencias');
    assert.deepEqual(paramsCapturados, {
      sucursalId: 2,
      direccion: 'enviadas',
      texto: 'Teclado',
      limit: 10,
      offset: 0,
    });
    assert.equal(res.total, 1);
    assert.equal(res.items[0].cantidad, 12);
    assert.equal(res.items[0].direccion, 'enviada');
    assert.equal(res.items[0].sucursalOrigenNombre, 'Sede Norte');
    assert.equal(res.items[0].sucursalDestinoNombre, 'Sede Principal');

    // Con direccion 'todas' no envía el query param direccion innecesariamente
    await service.listarMovimientosTransferencia({
      sucursalId: 2,
      direccion: 'todas',
    });
    assert.deepEqual(paramsCapturados, { sucursalId: 2 });
  });
});
