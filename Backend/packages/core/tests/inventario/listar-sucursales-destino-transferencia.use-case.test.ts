import { assertEquals } from 'jsr:@std/assert@^1';
import {
  ListarSucursalesDestinoTransferenciaUseCase,
  Sucursal,
  type ISucursalRepository,
} from '../../mod.ts';
import { destinosTransferenciaQuerySchema } from '@inventa/contracts';

function makeSucursalRepository(sucursales: Sucursal[]): ISucursalRepository {
  return {
    listar: () => Promise.resolve(sucursales),
    findById: (id: number) => Promise.resolve(sucursales.find((s) => s.id === id) ?? null),
    findByNombre: (nombre: string) =>
      Promise.resolve(sucursales.find((s) => s.nombre === nombre) ?? null),
    crear: () => Promise.reject(new Error('No implementado en este test')),
    actualizar: () => Promise.reject(new Error('No implementado en este test')),
  };
}

Deno.test(
  'ListarSucursalesDestinoTransferencia: devuelve solo sucursales activas excluyendo la origen y proyectando { id, nombre }',
  async () => {
    const repo = makeSucursalRepository([
      new Sucursal(1, 'Sede Principal', 'Cra 1 # 1-10', '3001112233', true),
      new Sucursal(2, 'Sucursal Norte', 'Calle 80 # 12-30', '3002223344', true),
      new Sucursal(3, 'Sucursal Inactiva', 'Av 30 # 5-10', null, false),
      new Sucursal(4, 'Sucursal Sur', 'Cra 50 # 20-15', '3004445566', true),
    ]);

    const useCase = new ListarSucursalesDestinoTransferenciaUseCase(repo);
    const result = await useCase.execute({ sucursalOrigenId: 2 });

    assertEquals(result.isSuccess, true);
    assertEquals(result.value, [
      { id: 1, nombre: 'Sede Principal' },
      { id: 4, nombre: 'Sucursal Sur' },
    ]);
  },
);

Deno.test(
  'ListarSucursalesDestinoTransferencia: devuelve arreglo vacío si solo existe la sucursal origen activa',
  async () => {
    const repo = makeSucursalRepository([
      new Sucursal(2, 'Sucursal Norte', 'Calle 80 # 12-30', null, true),
      new Sucursal(3, 'Sucursal Cerrada', null, null, false),
    ]);

    const useCase = new ListarSucursalesDestinoTransferenciaUseCase(repo);
    const result = await useCase.execute({ sucursalOrigenId: 2 });

    assertEquals(result.isSuccess, true);
    assertEquals(result.value, []);
  },
);

Deno.test(
  'ListarSucursalesDestinoTransferencia: falla con REFERENCIA_INVALIDA si sucursalOrigenId no es entero positivo',
  async () => {
    const repo = makeSucursalRepository([]);
    const useCase = new ListarSucursalesDestinoTransferenciaUseCase(repo);

    for (const invalido of [0, -3, 1.5, Number.NaN]) {
      const result = await useCase.execute({ sucursalOrigenId: invalido });
      assertEquals(result.isFailure, true);
      assertEquals(result.error.code, 'REFERENCIA_INVALIDA');
    }
  },
);

Deno.test(
  'destinosTransferenciaQuerySchema: coercea query param numérico válido y rechaza valores inválidos',
  () => {
    const valido = destinosTransferenciaQuerySchema.safeParse({ sucursalOrigenId: '2' });
    assertEquals(valido.success, true);
    if (valido.success) {
      assertEquals(valido.data.sucursalOrigenId, 2);
    }

    assertEquals(destinosTransferenciaQuerySchema.safeParse({}).success, false);
    assertEquals(destinosTransferenciaQuerySchema.safeParse({ sucursalOrigenId: '0' }).success, false);
    assertEquals(destinosTransferenciaQuerySchema.safeParse({ sucursalOrigenId: '-1' }).success, false);
    assertEquals(destinosTransferenciaQuerySchema.safeParse({ sucursalOrigenId: 'abc' }).success, false);
  },
);
