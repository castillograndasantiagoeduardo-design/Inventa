import { assertEquals } from 'jsr:@std/assert@^1';
import { Result } from '@inventa/shared-kernel';
import {
  AlcanceSucursal,
  ListarMovimientosTransferenciaUseCase,
  parsearMotivoTransferencia,
  Sucursal,
  type FiltrosKardex,
  type IMovimientoInventarioRepository,
  type ISucursalRepository,
  type ItemKardex,
  type ResolverAlcanceSucursalUseCase,
} from '../../mod.ts';
import { filtrosMovimientosTransferenciaSchema } from '@inventa/contracts';

function makeSucursalRepository(): ISucursalRepository {
  const sucursales = [
    new Sucursal(1, 'Sede Principal', null, null, true),
    new Sucursal(2, 'Sede Norte', null, null, true),
    new Sucursal(3, 'Sede Sur', null, null, true),
  ];
  return {
    listar: () => Promise.resolve(sucursales),
    findById: (id) => Promise.resolve(sucursales.find((s) => s.id === id) ?? null),
    findByNombre: (n) => Promise.resolve(sucursales.find((s) => s.nombre === n) ?? null),
    crear: () => Promise.reject(new Error('No implementado')),
    actualizar: () => Promise.reject(new Error('No implementado')),
  };
}

function makeMovimientoRepository(items: ItemKardex[]) {
  let ultimosFiltros: FiltrosKardex | null = null;
  const repo: IMovimientoInventarioRepository = {
    obtenerStockActual: () => Promise.resolve(0),
    registrarEntrada: () => Promise.reject(new Error('No implementado')),
    registrarSalida: () => Promise.reject(new Error('No implementado')),
    registrarAjuste: () => Promise.reject(new Error('No implementado')),
    transferirMercancia: () => Promise.reject(new Error('No implementado')),
    consultarKardex: (filtros: FiltrosKardex) => {
      ultimosFiltros = filtros;
      return Promise.resolve({ items, total: items.length });
    },
    obtenerPorId: () => Promise.resolve(null),
    estaEntradaAnulada: () => Promise.resolve(false),
    anularEntrada: () => Promise.reject(new Error('No implementado')),
  };
  return { repo, getUltimosFiltros: () => ultimosFiltros };
}

Deno.test('parsearMotivoTransferencia: extrae id de sucursal contraparte y observación limpia', () => {
  assertEquals(
    parsearMotivoTransferencia('Transferencia a sucursal 3: Reabastecimiento urgente'),
    { contraparteSucursalId: 3, observacion: 'Reabastecimiento urgente' },
  );
  assertEquals(
    parsearMotivoTransferencia('Transferencia desde sucursal 1'),
    { contraparteSucursalId: 1, observacion: null },
  );
});

Deno.test(
  'ListarMovimientosTransferenciaUseCase: mapea envíos y recepciones resolviendo nombres reales de origen y destino',
  async () => {
    const fecha = new Date('2026-12-04T15:00:00.000Z');
    const { repo, getUltimosFiltros } = makeMovimientoRepository([
      {
        id: '123e4567-e89b-12d3-a456-426614174010',
        productoId: '123e4567-e89b-12d3-a456-426614174000',
        productoNombre: 'Computador Portátil',
        productoSku: 'SKU-LAP-01',
        sucursalId: 2,
        sucursalNombre: 'Sede Norte',
        tipo: 'salida',
        cantidad: 5,
        motivo: 'Transferencia a sucursal 3: Pedido urgente',
        usuarioId: 'usr-admin-2',
        usuarioNombre: 'Oscar Amaya',
        fecha,
      },
      {
        id: '123e4567-e89b-12d3-a456-426614174011',
        productoId: '123e4567-e89b-12d3-a456-426614174001',
        productoNombre: 'Monitor 24"',
        productoSku: 'SKU-MON-24',
        sucursalId: 2,
        sucursalNombre: 'Sede Norte',
        tipo: 'entrada',
        cantidad: 8,
        motivo: 'Transferencia desde sucursal 1',
        usuarioId: 'usr-super-1',
        usuarioNombre: 'Super Admin',
        fecha,
      },
    ]);

    const uc = new ListarMovimientosTransferenciaUseCase(repo, makeSucursalRepository());
    const res = await uc.execute({
      sucursalId: 2,
      direccion: 'todas',
      limit: 15,
      offset: 0,
      actor: { usuarioId: 'usr-admin-2', ip: '127.0.0.1' },
    });

    assertEquals(res.isSuccess, true);
    assertEquals(getUltimosFiltros()?.tipo, 'transferencia');
    assertEquals(res.value.total, 2);

    const [enviada, recibida] = res.value.items;
    assertEquals(enviada.direccion, 'enviada');
    assertEquals(enviada.sucursalOrigenId, 2);
    assertEquals(enviada.sucursalOrigenNombre, 'Sede Norte');
    assertEquals(enviada.sucursalDestinoId, 3);
    assertEquals(enviada.sucursalDestinoNombre, 'Sede Sur');
    assertEquals(enviada.observacion, 'Pedido urgente');
    assertEquals(enviada.cantidad, 5);

    assertEquals(recibida.direccion, 'recibida');
    assertEquals(recibida.sucursalOrigenId, 1);
    assertEquals(recibida.sucursalOrigenNombre, 'Sede Principal');
    assertEquals(recibida.sucursalDestinoId, 2);
    assertEquals(recibida.sucursalDestinoNombre, 'Sede Norte');
    assertEquals(recibida.observacion, null);
    assertEquals(recibida.cantidad, 8);
  },
);

Deno.test(
  'ListarMovimientosTransferenciaUseCase: traduce direccion enviadas/recibidas al filtro de Kardex y valida alcance de sede',
  async () => {
    const { repo, getUltimosFiltros } = makeMovimientoRepository([]);
    const resolverSoloSede2 = {
      execute: () => Promise.resolve(Result.ok(AlcanceSucursal.limitado([2]))),
    } as unknown as ResolverAlcanceSucursalUseCase;

    const uc = new ListarMovimientosTransferenciaUseCase(
      repo,
      makeSucursalRepository(),
      resolverSoloSede2,
    );

    const resEnviadas = await uc.execute({
      sucursalId: 2,
      direccion: 'enviadas',
      limit: 10,
      offset: 0,
      actor: { usuarioId: 'usr-admin-2', ip: '127.0.0.1' },
    });
    assertEquals(resEnviadas.isSuccess, true);
    assertEquals(getUltimosFiltros()?.tipo, 'transferencia_salida');

    const resRecibidas = await uc.execute({
      sucursalId: 2,
      direccion: 'recibidas',
      limit: 10,
      offset: 0,
      actor: { usuarioId: 'usr-admin-2', ip: '127.0.0.1' },
    });
    assertEquals(resRecibidas.isSuccess, true);
    assertEquals(getUltimosFiltros()?.tipo, 'transferencia_entrada');

    const resFueraAlcance = await uc.execute({
      sucursalId: 3,
      limit: 10,
      offset: 0,
      actor: { usuarioId: 'usr-admin-2', ip: '127.0.0.1' },
    });
    assertEquals(resFueraAlcance.isFailure, true);
    assertEquals(resFueraAlcance.error.code, 'SUCURSAL_FUERA_DE_ALCANCE');
  },
);

Deno.test('filtrosMovimientosTransferenciaSchema: valida valores por defecto y coerción', () => {
  const parsed = filtrosMovimientosTransferenciaSchema.safeParse({ sucursalId: '2' });
  assertEquals(parsed.success, true);
  if (parsed.success) {
    assertEquals(parsed.data.sucursalId, 2);
    assertEquals(parsed.data.direccion, 'todas');
    assertEquals(parsed.data.limit, 15);
    assertEquals(parsed.data.offset, 0);
  }
});
