import { assertEquals } from 'jsr:@std/assert@^1';
import {
  CategoriaActivo,
  ListarCategoriasActivosUseCase,
  CrearCategoriaActivoUseCase,
  EditarCategoriaActivoUseCase,
  CambiarEstadoCategoriaActivoUseCase,
  ICategoriaActivoRepository,
  FiltrosListarCategoriasActivos,
  ResultadoPaginado,
  IAuditor,
  EventoAuditoria,
  ActorAuditoria,
  ACCIONES_AUDITORIA,
  ENTIDADES_AUDITORIA,
} from '../../mod.ts';

class FakeCategoriaActivoRepository implements ICategoriaActivoRepository {
  public categorias: CategoriaActivo[] = [];
  private nextId = 1;

  public listar(filtros: FiltrosListarCategoriasActivos): Promise<ResultadoPaginado<CategoriaActivo>> {
    let items = [...this.categorias];
    if (filtros.busqueda) {
      const q = filtros.busqueda.toLowerCase();
      items = items.filter((c) => c.nombre.toLowerCase().includes(q));
    }
    if (filtros.isActive !== undefined) {
      items = items.filter((c) => c.isActive === filtros.isActive);
    }

    const limit = filtros.limit || 10;
    const page = filtros.page || 1;
    const total = items.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const offset = (page - 1) * limit;

    return Promise.resolve({
      items: items.slice(offset, offset + limit),
      total,
      page,
      limit,
      totalPages,
    });
  }

  public findById(id: number): Promise<CategoriaActivo | null> {
    return Promise.resolve(this.categorias.find((c) => c.id === id) ?? null);
  }

  public findByNombre(nombre: string): Promise<CategoriaActivo | null> {
    const q = nombre.trim().toLowerCase();
    return Promise.resolve(this.categorias.find((c) => c.nombre.trim().toLowerCase() === q) ?? null);
  }

  public crear(datos: { nombre: string }): Promise<CategoriaActivo> {
    const nueva = new CategoriaActivo(this.nextId++, datos.nombre.trim(), true, 0);
    this.categorias.push(nueva);
    return Promise.resolve(nueva);
  }

  public actualizar(id: number, cambios: { nombre: string }): Promise<CategoriaActivo> {
    const idx = this.categorias.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Categoria no encontrada');
    const actual = this.categorias[idx];
    const actualizada = new CategoriaActivo(actual.id, cambios.nombre.trim(), actual.isActive, actual.cantidadActivos);
    this.categorias[idx] = actualizada;
    return Promise.resolve(actualizada);
  }

  public cambiarEstado(id: number, isActive: boolean): Promise<CategoriaActivo> {
    const idx = this.categorias.findIndex((c) => c.id === id);
    if (idx === -1) throw new Error('Categoria no encontrada');
    const actual = this.categorias[idx];
    const actualizada = new CategoriaActivo(actual.id, actual.nombre, isActive, actual.cantidadActivos);
    this.categorias[idx] = actualizada;
    return Promise.resolve(actualizada);
  }
}

class FakeAuditor implements IAuditor {
  public eventos: EventoAuditoria[] = [];

  public registrar(evento: EventoAuditoria): Promise<void> {
    this.eventos.push(evento);
    return Promise.resolve();
  }
}

const ACTOR_TEST: ActorAuditoria = {
  usuarioId: '11111111-1111-1111-1111-111111111111',
  ip: '127.0.0.1',
  permisos: ['logistica:leer', 'logistica:gestionar-activos'],
};

Deno.test('ListarCategoriasActivosUseCase: lista y aplica filtros de búsqueda y estado', async () => {
  const repo = new FakeCategoriaActivoRepository();
  await repo.crear({ nombre: 'Equipos de Cómputo' });
  const cat2 = await repo.crear({ nombre: 'Mobiliario de Oficina' });
  await repo.cambiarEstado(cat2.id, false);

  const useCase = new ListarCategoriasActivosUseCase(repo);

  // 1. Todas
  const todas = await useCase.execute({ page: 1, limit: 10 });
  assertEquals(todas.total, 2);
  assertEquals(todas.items.length, 2);

  // 2. Filtro búsqueda
  const filtradas = await useCase.execute({ page: 1, limit: 10, busqueda: 'cómputo' });
  assertEquals(filtradas.total, 1);
  assertEquals(filtradas.items[0].nombre, 'Equipos de Cómputo');

  // 3. Filtro activas
  const activas = await useCase.execute({ page: 1, limit: 10, isActive: true });
  assertEquals(activas.total, 1);
  assertEquals(activas.items[0].nombre, 'Equipos de Cómputo');

  // 4. Filtro inactivas
  const inactivas = await useCase.execute({ page: 1, limit: 10, isActive: false });
  assertEquals(inactivas.total, 1);
  assertEquals(inactivas.items[0].nombre, 'Mobiliario de Oficina');
});

Deno.test('CrearCategoriaActivoUseCase: crea exitosamente y registra auditoría', async () => {
  const repo = new FakeCategoriaActivoRepository();
  const auditor = new FakeAuditor();
  const useCase = new CrearCategoriaActivoUseCase(repo, auditor);

  const res = await useCase.execute({
    nombre: ' Herramientas Menores ',
    actor: ACTOR_TEST,
  });

  assertEquals(res.isSuccess, true);
  assertEquals(res.value.nombre, 'Herramientas Menores');
  assertEquals(res.value.isActive, true);

  // Auditoría
  assertEquals(auditor.eventos.length, 1);
  assertEquals(auditor.eventos[0].accion, ACCIONES_AUDITORIA.CREAR);
  assertEquals(auditor.eventos[0].entidad, ENTIDADES_AUDITORIA.CATEGORIAS_ACTIVOS);
  assertEquals(auditor.eventos[0].entidadId, String(res.value.id));
});

Deno.test('CrearCategoriaActivoUseCase: rechaza nombre duplicado case-insensitive', async () => {
  const repo = new FakeCategoriaActivoRepository();
  const auditor = new FakeAuditor();
  await repo.crear({ nombre: 'Vehículos' });

  const useCase = new CrearCategoriaActivoUseCase(repo, auditor);
  const res = await useCase.execute({
    nombre: 'vehículos',
    actor: ACTOR_TEST,
  });

  assertEquals(res.isFailure, true);
  assertEquals(res.error.code, 'CATEGORIA_ACTIVO_DUPLICADA');
  assertEquals(auditor.eventos.length, 0);
});

Deno.test('EditarCategoriaActivoUseCase: actualiza nombre y registra auditoría diferencial', async () => {
  const repo = new FakeCategoriaActivoRepository();
  const auditor = new FakeAuditor();
  const cat = await repo.crear({ nombre: 'Maquinaria' });

  const useCase = new EditarCategoriaActivoUseCase(repo, auditor);
  const res = await useCase.execute({
    id: cat.id,
    nombre: 'Maquinaria Pesada',
    actor: ACTOR_TEST,
  });

  assertEquals(res.isSuccess, true);
  assertEquals(res.value.nombre, 'Maquinaria Pesada');

  assertEquals(auditor.eventos.length, 1);
  assertEquals(auditor.eventos[0].accion, ACCIONES_AUDITORIA.EDITAR);
  const detalles = auditor.eventos[0].detalles as { antes?: { nombre?: string }; despues?: { nombre?: string } } | undefined;
  assertEquals(detalles?.antes?.nombre, 'Maquinaria');
  assertEquals(detalles?.despues?.nombre, 'Maquinaria Pesada');
});

Deno.test('EditarCategoriaActivoUseCase: rechaza duplicado con otra categoría existente', async () => {
  const repo = new FakeCategoriaActivoRepository();
  const auditor = new FakeAuditor();
  await repo.crear({ nombre: 'Categoría A' });
  const catB = await repo.crear({ nombre: 'Categoría B' });

  const useCase = new EditarCategoriaActivoUseCase(repo, auditor);
  const res = await useCase.execute({
    id: catB.id,
    nombre: 'Categoría A',
    actor: ACTOR_TEST,
  });

  assertEquals(res.isFailure, true);
  assertEquals(res.error.code, 'CATEGORIA_ACTIVO_DUPLICADA');
});

Deno.test('CambiarEstadoCategoriaActivoUseCase: activa e inactiva categoría con auditoría', async () => {
  const repo = new FakeCategoriaActivoRepository();
  const auditor = new FakeAuditor();
  const cat = await repo.crear({ nombre: 'Equipos' });

  const useCase = new CambiarEstadoCategoriaActivoUseCase(repo, auditor);

  // Inactivar
  const resInact = await useCase.execute({
    id: cat.id,
    isActive: false,
    actor: ACTOR_TEST,
  });
  assertEquals(resInact.isSuccess, true);
  assertEquals(resInact.value.isActive, false);
  assertEquals(auditor.eventos[0].accion, ACCIONES_AUDITORIA.INACTIVAR);

  // Reactivar
  const resAct = await useCase.execute({
    id: cat.id,
    isActive: true,
    actor: ACTOR_TEST,
  });
  assertEquals(resAct.isSuccess, true);
  assertEquals(resAct.value.isActive, true);
  assertEquals(auditor.eventos[1].accion, ACCIONES_AUDITORIA.ACTIVAR);
});
