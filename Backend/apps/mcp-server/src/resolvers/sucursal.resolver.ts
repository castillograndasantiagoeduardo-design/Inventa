import { DomainError, Result } from '@inventa/shared-kernel';
import {
  SucursalAmbiguaError,
  SucursalFueraDeAlcanceError,
  SucursalNoEncontradaError,
  SucursalRequeridaError,
} from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { McpSessionContext } from '../session/index.ts';

export interface SucursalResueltaMcp {
  id: number;
  nombre: string;
  isActive: boolean;
}

export interface OpcionesResolverSucursal {
  /**
   * Si es true, solo considera sucursales activas (`isActive: true`).
   * Por defecto es false para permitir consultar por id o nombre cualquier sucursal registrada.
   */
  soloActivas?: boolean;
}

/**
 * Normaliza texto eliminando tildes/diacríticos, convirtiendo a minúsculas y colapsando espacios.
 */
export function normalizarTextoBusqueda(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Elimina prefijos genéricos frecuentes ("sucursal", "sede", "bodega", "tienda") para comparar el núcleo del nombre.
 */
function limpiarPrefijoSucursal(textoNormalizado: string): string {
  return textoNormalizado
    .replace(/^(?:la\s+|el\s+)?(?:sucursal|sede|bodega|tienda|punto)\s+(?:de\s+)?/i, '')
    .replace(/^#\s*/, '')
    .trim();
}

/**
 * Verifica si el usuario autenticado tiene permiso de alcance sobre una sucursal dada (RNF-ADM-04).
 */
export function usuarioPermiteSucursal(
  sessionContext: McpSessionContext,
  sucursalId: number,
): boolean {
  if (sessionContext.esGlobal) return true;
  if (Array.isArray(sessionContext.sucursalesPermitidas)) {
    return sessionContext.sucursalesPermitidas.includes(sucursalId);
  }
  return sessionContext.sucursalId === sucursalId;
}

/**
 * Resuelve una sucursal por ID numérico o por nombre parcial (sin distinguir mayúsculas ni tildes),
 * delegando siempre al caso de uso `container.administracion.listarSucursales` y validando
 * el alcance del usuario autenticado (`sessionContext`).
 *
 * Reglas:
 * - Cero coincidencias → `SucursalNoEncontradaError`
 * - Varias coincidencias → `SucursalAmbiguaError` con la lista de candidatos `{ id, nombre }`
 * - Fuera del alcance del usuario no global → `SucursalFueraDeAlcanceError`
 */
export async function resolverSucursal(
  criterio: string | number,
  container: AppContainer,
  sessionContext: McpSessionContext,
  opciones: OpcionesResolverSucursal = {},
): Promise<Result<SucursalResueltaMcp, DomainError>> {
  const rawStr = String(criterio ?? '').trim();
  if (!rawStr) {
    return Result.fail(new SucursalNoEncontradaError());
  }

  // 1. Obtener catálogo de sucursales desde el caso de uso de Core (si está disponible en el container)
  let sucursales: SucursalResueltaMcp[] = [];
  if (container.administracion?.listarSucursales) {
    const listaRes = await container.administracion.listarSucursales.execute();
    if (listaRes.isFailure) {
      return Result.fail(listaRes.error);
    }
    sucursales = listaRes.value.map((s) => ({
      id: s.id,
      nombre: s.nombre,
      isActive: s.isActive,
    }));
  }

  if (opciones.soloActivas) {
    sucursales = sucursales.filter((s) => s.isActive);
  }

  // 2. Si el criterio es un ID entero positivo (o formato "#2" / "id 2")
  const matchId = rawStr.match(/^(?:#|id\s*:?\s*)?(\d+)$/i);
  if (matchId) {
    const idBuscado = Number(matchId[1]);
    if (!Number.isInteger(idBuscado) || idBuscado <= 0) {
      return Result.fail(new SucursalNoEncontradaError());
    }

    if (!usuarioPermiteSucursal(sessionContext, idBuscado)) {
      return Result.fail(new SucursalFueraDeAlcanceError());
    }

    if (sucursales.length > 0) {
      const encontrada = sucursales.find((s) => s.id === idBuscado);
      if (!encontrada) {
        return Result.fail(new SucursalNoEncontradaError());
      }
      return Result.ok(encontrada);
    }

    return Result.ok({
      id: idBuscado,
      nombre: `Sucursal #${idBuscado}`,
      isActive: true,
    });
  }

  // 3. Búsqueda por nombre parcial insensible a mayúsculas y tildes
  if (sucursales.length === 0) {
    return Result.fail(new SucursalNoEncontradaError());
  }

  // Si el usuario no es global, solo puede buscar dentro de sus sucursales permitidas
  const candidatasAlcance = sessionContext.esGlobal
    ? sucursales
    : sucursales.filter((s) => usuarioPermiteSucursal(sessionContext, s.id));

  const normBusqueda = normalizarTextoBusqueda(rawStr);
  const nucleoBusqueda = limpiarPrefijoSucursal(normBusqueda);

  // Coincidencia exacta por nombre completo normalizado o por núcleo sin prefijo "sucursal/sede"
  const exactas = candidatasAlcance.filter((s) => {
    const normNombre = normalizarTextoBusqueda(s.nombre);
    const nucleoNombre = limpiarPrefijoSucursal(normNombre);
    return (
      normNombre === normBusqueda ||
      (nucleoBusqueda.length > 0 && nucleoNombre === nucleoBusqueda)
    );
  });

  if (exactas.length === 1) {
    return Result.ok(exactas[0]);
  }
  if (exactas.length > 1) {
    return Result.fail(
      new SucursalAmbiguaError(
        rawStr,
        exactas.map((s) => ({ id: s.id, nombre: s.nombre })),
      ),
    );
  }

  // Coincidencia parcial (subcadena o tokens)
  const parciales = candidatasAlcance.filter((s) => {
    const normNombre = normalizarTextoBusqueda(s.nombre);
    const nucleoNombre = limpiarPrefijoSucursal(normNombre);
    if (normNombre.includes(normBusqueda)) return true;
    if (nucleoBusqueda.length > 0 && (normNombre.includes(nucleoBusqueda) || nucleoNombre.includes(nucleoBusqueda))) {
      return true;
    }
    return false;
  });

  if (parciales.length === 1) {
    return Result.ok(parciales[0]);
  }

  if (parciales.length > 1) {
    return Result.fail(
      new SucursalAmbiguaError(
        rawStr,
        parciales.map((s) => ({ id: s.id, nombre: s.nombre })),
      ),
    );
  }

  // Si no coincidió dentro de su alcance pero sí existe fuera de su alcance para un usuario no global,
  // rechazamos con SucursalFueraDeAlcanceError para impedir exploración de otras sedes.
  if (!sessionContext.esGlobal) {
    const existeFuera = sucursales.some((s) => {
      const normNombre = normalizarTextoBusqueda(s.nombre);
      const nucleoNombre = limpiarPrefijoSucursal(normNombre);
      return (
        normNombre.includes(normBusqueda) ||
        (nucleoBusqueda.length > 0 && (normNombre.includes(nucleoBusqueda) || nucleoNombre.includes(nucleoBusqueda)))
      );
    });
    if (existeFuera) {
      return Result.fail(new SucursalFueraDeAlcanceError());
    }
  }

  return Result.fail(new SucursalNoEncontradaError());
}

/**
 * Determina la sucursal efectiva de una consulta opcional:
 * - Si viene `criterio` (sucursal por nombre o id, o sucursalId), lo resuelve con `resolverSucursal`.
 * - Si no viene `criterio`:
 *   - Usuario global (SuperAdmin): retorna `undefined` (consulta transversal/global).
 *   - Usuario no global con 1 sola sucursal permitida: retorna esa sucursal.
 *   - Usuario no global con varias sucursales permitidas: falla con `SucursalRequeridaError`.
 *   - Usuario no global sin ninguna sucursal asignada: falla con `SucursalFueraDeAlcanceError`.
 */
export async function resolverSucursalOpcional(
  criterio: string | number | undefined | null,
  container: AppContainer,
  sessionContext: McpSessionContext,
  opciones: OpcionesResolverSucursal = {},
): Promise<Result<SucursalResueltaMcp | undefined, DomainError>> {
  if (criterio !== undefined && criterio !== null && String(criterio).trim() !== '') {
    const res = await resolverSucursal(criterio, container, sessionContext, opciones);
    if (res.isFailure) return Result.fail(res.error);
    return Result.ok(res.value);
  }

  if (sessionContext.esGlobal) {
    return Result.ok(undefined);
  }

  const permitidas =
    sessionContext.sucursalesPermitidas ??
    (sessionContext.sucursalId !== null ? [sessionContext.sucursalId] : []);

  if (permitidas.length === 0) {
    return Result.fail(new SucursalFueraDeAlcanceError());
  }

  if (permitidas.length > 1) {
    return Result.fail(new SucursalRequeridaError());
  }

  return await resolverSucursal(permitidas[0], container, sessionContext, opciones);
}
