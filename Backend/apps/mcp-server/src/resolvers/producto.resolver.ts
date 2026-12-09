import { DomainError, Result } from '@inventa/shared-kernel';
import {
  ProductoAmbiguoError,
  ProductoNoEncontradoError,
} from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { McpSessionContext } from '../session/index.ts';
import { normalizarTextoBusqueda } from './sucursal.resolver.ts';

export interface ProductoResueltoMcp {
  id: string;
  sku: string;
  nombre: string;
  precioVenta: number;
  precioCompra?: number;
  categoriaId: number | null;
  proveedorId: number | null;
  isActive: boolean;
}

export interface CriterioResolverProducto {
  producto?: string;
  productoId?: string;
  sku?: string;
  nombre?: string;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resuelve un único producto por UUID (`id`), `SKU` o `nombre` comercial (sin usar categoría).
 *
 * Reglas:
 * - Cero coincidencias → `ProductoNoEncontradoError`
 * - Varias coincidencias (sin match exacto único por ID, SKU o nombre exacto) → `ProductoAmbiguoError`
 *   con la lista de candidatos `{ id, sku, nombre }`.
 */
export async function resolverProducto(
  criterio: string | CriterioResolverProducto,
  container: AppContainer,
  sessionContext: McpSessionContext,
): Promise<Result<ProductoResueltoMcp, DomainError>> {
  const entrada: CriterioResolverProducto =
    typeof criterio === 'string' ? { producto: criterio } : criterio;

  const idExplicito = entrada.productoId?.trim();
  const skuExplicito = entrada.sku?.trim();
  const nombreExplicito = entrada.nombre?.trim();
  const terminoGeneral = entrada.producto?.trim();

  const termino = idExplicito || skuExplicito || nombreExplicito || terminoGeneral || '';
  if (!termino) {
    return Result.fail(new ProductoNoEncontradoError());
  }

  // 1. Si el término es un UUID y existe obtenerProductoPorId en el contenedor, intentamos búsqueda directa
  const posibleUuid = idExplicito && UUID_REGEX.test(idExplicito)
    ? idExplicito
    : UUID_REGEX.test(termino)
    ? termino
    : undefined;

  if (posibleUuid && container.inventario?.obtenerProductoPorId) {
    const directoRes = await container.inventario.obtenerProductoPorId.execute({
      id: posibleUuid,
      actor: sessionContext.actor,
    });
    if (directoRes.isSuccess && directoRes.value) {
      const p = directoRes.value;
      return Result.ok({
        id: p.id,
        sku: p.sku,
        nombre: p.nombre,
        precioVenta: p.precioVenta,
        precioCompra: p.precioCompra,
        categoriaId: p.categoriaId ?? null,
        proveedorId: p.proveedorId ?? null,
        isActive: p.isActive,
      });
    }
  }

  if (!container.inventario?.listarProductos) {
    return Result.fail(new ProductoNoEncontradoError());
  }

  // 2. Consultar catálogo mediante ListarProductosUseCase con el término de búsqueda
  const busquedaRes = await container.inventario.listarProductos.execute({
    texto: termino,
    page: 1,
    limit: 50,
    actor: sessionContext.actor,
  });

  if (busquedaRes.isFailure) {
    return Result.fail(busquedaRes.error);
  }

  let items = busquedaRes.value.items ?? [];

  // Si no hubo resultados por SQL (p. ej. por tildes o prefijos), intentamos listar el lote activo y filtrar normalizado en memoria
  if (items.length === 0) {
    const fallbackRes = await container.inventario.listarProductos.execute({
      page: 1,
      limit: 100,
      actor: sessionContext.actor,
    });
    if (fallbackRes.isSuccess && fallbackRes.value.items.length > 0) {
      const normTerm = normalizarTextoBusqueda(termino);
      items = fallbackRes.value.items.filter((p) => {
        const normNombre = normalizarTextoBusqueda(p.nombre);
        const normSku = normalizarTextoBusqueda(p.sku);
        return (
          p.id.toLowerCase() === termino.toLowerCase() ||
          normSku.includes(normTerm) ||
          normNombre.includes(normTerm)
        );
      });
    }
  }

  if (items.length === 0) {
    return Result.fail(new ProductoNoEncontradoError());
  }

  const mapearProducto = (p: any): ProductoResueltoMcp => ({
    id: p.id,
    sku: p.sku,
    nombre: p.nombre,
    precioVenta: Number(p.precioVenta ?? 0),
    precioCompra: p.precioCompra !== undefined ? Number(p.precioCompra) : undefined,
    categoriaId: p.categoriaId ?? null,
    proveedorId: p.proveedorId ?? null,
    isActive: Boolean(p.isActive ?? true),
  });

  // 3. Prioridad 1: Coincidencia exacta por ID (UUID)
  const matchIdExacto = items.find((p) => p.id.toLowerCase() === termino.toLowerCase());
  if (matchIdExacto) {
    return Result.ok(mapearProducto(matchIdExacto));
  }

  // 4. Prioridad 2: Coincidencia exacta por SKU (insensible a mayúsculas)
  const matchSkuExacto = items.filter((p) => p.sku.trim().toLowerCase() === termino.toLowerCase());
  if (matchSkuExacto.length === 1) {
    return Result.ok(mapearProducto(matchSkuExacto[0]));
  }

  // 5. Prioridad 3: Coincidencia exacta por nombre normalizado (sin tildes ni mayúsculas)
  const normTermino = normalizarTextoBusqueda(termino);
  const matchNombreExacto = items.filter(
    (p) => normalizarTextoBusqueda(p.nombre) === normTermino,
  );
  if (matchNombreExacto.length === 1) {
    return Result.ok(mapearProducto(matchNombreExacto[0]));
  }

  // 6. Si solo hay 1 candidato parcial, lo devolvemos
  if (items.length === 1) {
    return Result.ok(mapearProducto(items[0]));
  }

  // 7. Varias coincidencias → ProductoAmbiguoError con la lista de candidatos
  return Result.fail(
    new ProductoAmbiguoError(
      termino,
      items.slice(0, 15).map((p) => ({
        id: p.id,
        sku: p.sku,
        nombre: p.nombre,
      })),
    ),
  );
}
