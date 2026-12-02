'use client';

/**
 * useTransferenciaMercancia.ts — Hook de estado y orquestación para transferencias entre sucursales (RF-ADM-B18).
 *
 * Responsabilidades:
 * 1. Cargar en paralelo las sucursales destino activas (GET /inventario/transferencias/destinos)
 *    y los productos activos con stock > 0 en la sede origen (branchInventoryService.listarInventarioSede).
 * 2. Ejecutar POST /inventario/transferencias devolviendo el patrón `{ ok, error, resultado }`.
 * 3. Traducir códigos de error de dominio del backend a mensajes claros en español.
 * 4. Recargar automáticamente el inventario tras una transferencia exitosa para reflejar el stock actualizado.
 */

import { useState, useEffect, useCallback } from 'react';
import { ApiError } from '@/lib/api';
import { branchInventoryService } from '../api/branch-inventory.service';
import type { IBranchInventoryService } from '../api/branch-inventory.interface';
import type {
  ProductoInventarioSede,
  ResultadoTransferenciaMercancia,
  SucursalDestinoTransferencia,
} from '../types/branch-inventory.types';

export interface ResultadoTransferenciaConContexto extends ResultadoTransferenciaMercancia {
  productoNombre: string;
  productoSku: string;
  sucursalDestinoNombre: string;
  motivo?: string | null;
}

export interface EjecutarTransferenciaInput {
  productoId: string;
  sucursalDestinoId: number;
  cantidad: number;
  motivo?: string | null;
}

const MENSAJES_ERROR_TRANSFERENCIA: Record<string, string> = {
  STOCK_INSUFICIENTE:
    'Stock insuficiente en la sucursal de origen para transferir la cantidad solicitada.',
  SUCURSALES_TRANSFERENCIA_IGUALES:
    'La sucursal de destino debe ser distinta a la sucursal de origen.',
  SUCURSAL_INACTIVA:
    'La sucursal seleccionada se encuentra inactiva y no puede operar transferencias.',
  SUCURSAL_NO_ENCONTRADA:
    'La sucursal seleccionada no existe o fue eliminada.',
  PRODUCTO_INACTIVO:
    'El producto seleccionado está inactivo en el catálogo y no puede transferirse.',
  PRODUCTO_NO_ENCONTRADO:
    'El producto seleccionado no existe en el catálogo maestro.',
  SUCURSAL_FUERA_DE_ALCANCE:
    'No tienes permisos para transferir mercancía desde esta sucursal.',
  CANTIDAD_INVALIDA:
    'La cantidad a transferir debe ser un número entero mayor a cero.',
  PERMISO_DENEGADO:
    'No cuentas con permiso para registrar movimientos de inventario.',
};

/**
 * Traduce errores de dominio o red devueltos por la API a mensajes legibles en español.
 */
export function traducirErrorTransferencia(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code && MENSAJES_ERROR_TRANSFERENCIA[err.code]) {
      return MENSAJES_ERROR_TRANSFERENCIA[err.code];
    }
    if (err.code === 'VALIDATION_ERROR' && err.issues && err.issues.length > 0) {
      return err.issues[0].message;
    }
    if (err.message) return err.message;
  }

  if (typeof err === 'object' && err !== null) {
    const posibleCodigo = (err as { code?: unknown }).code;
    if (typeof posibleCodigo === 'string' && MENSAJES_ERROR_TRANSFERENCIA[posibleCodigo]) {
      return MENSAJES_ERROR_TRANSFERENCIA[posibleCodigo];
    }
    const posibleMensaje = (err as { message?: unknown }).message;
    if (typeof posibleMensaje === 'string' && posibleMensaje.trim().length > 0) {
      return posibleMensaje;
    }
  }

  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }

  return 'No fue posible completar la transferencia de mercancía.';
}

const LIMITE_PAGINA_INVENTARIO = 100; // Máximo permitido por paginacionSchema en @inventa/contracts
const MAX_PAGINAS_CATALOGO = 10;

async function cargarProductosActivosConStock(
  service: IBranchInventoryService,
  sucursalId: number,
): Promise<ProductoInventarioSede[]> {
  const primeraPagina = await service.listarInventarioSede(sucursalId, {
    estado: 'activo',
    page: 1,
    limit: LIMITE_PAGINA_INVENTARIO,
  });

  let todosLosItems = [...primeraPagina.items];
  const paginasTotales = Math.min(primeraPagina.totalPages || 1, MAX_PAGINAS_CATALOGO);

  if (paginasTotales > 1) {
    const promesasRestantes: Array<Promise<{ items: ProductoInventarioSede[] }>> = [];
    for (let pagina = 2; pagina <= paginasTotales; pagina++) {
      promesasRestantes.push(
        service.listarInventarioSede(sucursalId, {
          estado: 'activo',
          page: pagina,
          limit: LIMITE_PAGINA_INVENTARIO,
        }),
      );
    }
    const paginasExtra = await Promise.all(promesasRestantes);
    for (const pag of paginasExtra) {
      todosLosItems = todosLosItems.concat(pag.items);
    }
  }

  return todosLosItems.filter((p) => p.isActive && p.stockActual > 0);
}

export function useTransferenciaMercancia(
  sucursalOrigenId: number | null,
  service: IBranchInventoryService = branchInventoryService,
) {
  const [destinos, setDestinos] = useState<SucursalDestinoTransferencia[]>([]);
  const [productosDisponibles, setProductosDisponibles] = useState<ProductoInventarioSede[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorTransferencia, setErrorTransferencia] = useState<string | null>(null);
  const [ultimoResultado, setUltimoResultado] =
    useState<ResultadoTransferenciaConContexto | null>(null);

  const cargarDatos = useCallback(async () => {
    if (!sucursalOrigenId) {
      setDestinos([]);
      setProductosDisponibles([]);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setErrorCarga(null);

    try {
      const [destinosRes, productosConStock] = await Promise.all([
        service.listarDestinosTransferencia(sucursalOrigenId),
        cargarProductosActivosConStock(service, sucursalOrigenId),
      ]);

      setDestinos(destinosRes);
      setProductosDisponibles(productosConStock);
    } catch (err: unknown) {
      setErrorCarga(traducirErrorTransferencia(err));
    } finally {
      setIsLoading(false);
    }
  }, [sucursalOrigenId, service]);

  const recargarInventario = useCallback(async () => {
    if (!sucursalOrigenId) return;
    try {
      const productosConStock = await cargarProductosActivosConStock(service, sucursalOrigenId);
      setProductosDisponibles(productosConStock);
    } catch {
      // Silencioso: el usuario ya vio la confirmación y puede recargar manualmente si falla la red
    }
  }, [sucursalOrigenId, service]);

  useEffect(() => {
    void cargarDatos();
  }, [cargarDatos]);

  const ejecutarTransferencia = useCallback(
    async (
      input: EjecutarTransferenciaInput,
    ): Promise<{
      ok: boolean;
      error?: string;
      resultado?: ResultadoTransferenciaConContexto;
    }> => {
      if (!sucursalOrigenId) {
        const msg = 'No se ha identificado la sucursal de origen del usuario.';
        setErrorTransferencia(msg);
        return { ok: false, error: msg };
      }

      setIsSubmitting(true);
      setErrorTransferencia(null);

      try {
        const respuesta = await service.transferirMercancia({
          productoId: input.productoId,
          sucursalOrigenId,
          sucursalDestinoId: input.sucursalDestinoId,
          cantidad: input.cantidad,
          motivo: input.motivo?.trim() || null,
        });

        const productoRef = productosDisponibles.find((p) => p.id === input.productoId);
        const destinoRef = destinos.find((d) => d.id === input.sucursalDestinoId);

        const resultadoEnriquecido: ResultadoTransferenciaConContexto = {
          ...respuesta,
          productoNombre: productoRef?.nombre ?? 'Producto transferido',
          productoSku: productoRef?.sku ?? '',
          sucursalDestinoNombre: destinoRef?.nombre ?? `Sucursal #${input.sucursalDestinoId}`,
          motivo: input.motivo?.trim() || null,
        };

        setUltimoResultado(resultadoEnriquecido);
        await recargarInventario();

        return { ok: true, resultado: resultadoEnriquecido };
      } catch (err: unknown) {
        const mensaje = traducirErrorTransferencia(err);
        setErrorTransferencia(mensaje);
        return { ok: false, error: mensaje };
      } finally {
        setIsSubmitting(false);
      }
    },
    [sucursalOrigenId, service, productosDisponibles, destinos, recargarInventario],
  );

  const limpiarResultado = useCallback(() => {
    setUltimoResultado(null);
  }, []);

  const limpiarError = useCallback(() => {
    setErrorTransferencia(null);
  }, []);

  return {
    destinos,
    productosDisponibles,
    isLoading,
    errorCarga,
    isSubmitting,
    errorTransferencia,
    ultimoResultado,
    recargarDatos: cargarDatos,
    ejecutarTransferencia,
    limpiarResultado,
    limpiarError,
  };
}
