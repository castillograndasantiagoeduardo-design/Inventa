'use client';

/**
 * PosCatalogo.tsx — Buscador de productos, lector de código de barras (Enter) y grilla de stock POS.
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Search,
  AlertTriangle,
  Package,
  KeyRound,
  X,
} from 'lucide-react';
import { posService } from '../api/pos.service';
import type { ProductoPos } from '../types/pos.types';
import { formatoCOP } from '../lib/pos.format';
import { extraerMensajeError } from '../lib/pos.errors';
import { PosEstadoVacio } from './PosEstadoVacio';

interface PosCatalogoProps {
  sucursalId: number;
  onSeleccionarProducto: (producto: ProductoPos) => void;
  searchInputRef: React.RefObject<HTMLInputElement | null>;
  tieneTurnoAbierto?: boolean;
  onAbrirModalTurno?: () => void;
}

export function PosCatalogo({
  sucursalId,
  onSeleccionarProducto,
  searchInputRef,
  tieneTurnoAbierto = true,
  onAbrirModalTurno,
}: PosCatalogoProps) {
  const [productos, setProductos] = useState<ProductoPos[]>([]);
  const [busqueda, setBusqueda] = useState<string>('');
  const [categoriaActiva, setCategoriaActiva] = useState<string>('TODAS');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [alertaProductoInactivo, setAlertaProductoInactivo] = useState<string | null>(null);
  const [verificandoId, setVerificandoId] = useState<string | null>(null);

  const cargarCatalogo = useCallback(
    async (queryTexto?: string) => {
      if (!sucursalId) return;
      setIsLoading(true);
      setError(null);
      try {
        const lista = await posService.buscarProductos(queryTexto, sucursalId);
        setProductos(lista);
      } catch (err: unknown) {
        setError(extraerMensajeError(err, 'No se pudo cargar el catálogo de productos.'));
      } finally {
        setIsLoading(false);
      }
    },
    [sucursalId],
  );

  // Carga inicial del catálogo de la sucursal
  useEffect(() => {
    void cargarCatalogo();
  }, [cargarCatalogo]);

  /**
   * Extrae las categorías dinámicas presentes en el catálogo para filtrado rápido.
   */
  const categoriasDisponibles = useMemo(() => {
    const mapa = new Map<string, number>();
    let sinCategoriaCount = 0;

    for (const p of productos) {
      const nombreCat = p.categoriaNombre?.trim();
      if (nombreCat) {
        mapa.set(nombreCat, (mapa.get(nombreCat) ?? 0) + 1);
      } else {
        sinCategoriaCount += 1;
      }
    }

    const lista = Array.from(mapa.entries())
      .map(([nombre, total]) => ({ nombre, total }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

    return { lista, sinCategoriaCount };
  }, [productos]);

  /**
   * Filtra en tiempo real por SKU, nombre o categoría seleccionada.
   */
  const productosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();

    return productos.filter((p) => {
      if (categoriaActiva === 'SIN_CATEGORIA') {
        if (p.categoriaNombre?.trim()) return false;
      } else if (categoriaActiva !== 'TODAS') {
        if ((p.categoriaNombre?.trim() ?? '') !== categoriaActiva) return false;
      }

      if (!q) return true;
      return (
        p.nombre.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.categoriaNombre ?? '').toLowerCase().includes(q)
      );
    });
  }, [productos, busqueda, categoriaActiva]);

  /**
   * Verifica en tiempo real contra el servidor si el producto sigue activo
   * antes de agregarlo al carrito. Si fue desactivado por el administrador,
   * muestra un aviso inmediato y lo retira del catálogo local.
   */
  const handleIntentarSeleccionarProducto = useCallback(
    async (producto: ProductoPos) => {
      if (producto.stockActual <= 0 || verificandoId === producto.id) return;

      setVerificandoId(producto.id);
      setAlertaProductoInactivo(null);

      try {
        const estadoServidor = await posService.verificarProductoActivo(producto.id);
        if (!estadoServidor.activo) {
          setAlertaProductoInactivo(
            `El producto "${producto.nombre}" (${producto.sku}) fue desactivado en el catálogo y ya no está disponible para la venta.`,
          );
          setProductos((prev) => prev.filter((item) => item.id !== producto.id));
          return;
        }

        const productoActualizado: ProductoPos = {
          ...producto,
          precioVenta:
            typeof estadoServidor.precioVenta === 'number' && estadoServidor.precioVenta > 0
              ? estadoServidor.precioVenta
              : producto.precioVenta,
        };

        onSeleccionarProducto(productoActualizado);
      } catch {
        onSeleccionarProducto(producto);
      } finally {
        setVerificandoId(null);
      }
    },
    [onSeleccionarProducto, verificandoId],
  );

  /**
   * Soporte para lector de código de barras:
   * Al presionar Enter en el buscador, si hay match exacto de SKU o un único resultado con stock, lo agrega al carrito.
   */
  const handleKeyDownBusqueda = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && busqueda.trim()) {
      e.preventDefault();
      const q = busqueda.trim().toLowerCase();
      const exacto = productos.find((p) => p.sku.toLowerCase() === q);
      if (exacto) {
        void handleIntentarSeleccionarProducto(exacto);
        setBusqueda('');
        return;
      }
      if (productosFiltrados.length === 1) {
        void handleIntentarSeleccionarProducto(productosFiltrados[0]);
        setBusqueda('');
      }
    }
  };

  return (
    <section className="flex flex-col h-full min-h-0 select-none">
      {/* Banner informativo sutil cuando no hay turno abierto */}
      {!tieneTurnoAbierto && (
        <div className="mb-3 px-3.5 py-2.5 rounded-xl bg-brand-500/10 border border-brand-500/30 text-text text-xs flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="w-4 h-4 text-brand-600 dark:text-brand-300 shrink-0" />
            <span className="font-medium truncate">
              Abre tu turno para comenzar a vender y habilitar la emisión de facturas.
            </span>
          </div>
          {onAbrirModalTurno && (
            <button
              type="button"
              onClick={onAbrirModalTurno}
              className="btn-3d btn-3d-panel px-3 py-1 pointer-coarse:min-h-11 text-[11px] font-semibold shrink-0 cursor-pointer"
            >
              Abrir Turno
            </button>
          )}
        </div>
      )}

      {/* Aviso si un producto fue desactivado en tiempo real */}
      {alertaProductoInactivo && (
        <div className="mb-2.5 px-3.5 py-2.5 rounded-xl bg-red-500/15 border border-red-500/40 text-red-700 dark:text-red-300 text-xs flex items-center justify-between gap-2 animate-in fade-in duration-200">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="font-medium">{alertaProductoInactivo}</span>
          </div>
          <button
            type="button"
            onClick={() => setAlertaProductoInactivo(null)}
            aria-label="Cerrar aviso"
            className="text-red-600 dark:text-red-300 hover:text-text font-bold px-1.5 cursor-pointer shrink-0 inline-flex items-center justify-center pointer-coarse:min-h-11 pointer-coarse:min-w-11 pointer-coarse:-my-2"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Barra de Búsqueda / Escáner */}
      <div className="flex flex-col gap-2.5 mb-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              onKeyDown={handleKeyDownBusqueda}
              placeholder="Escanear código de barras / SKU o escribir nombre del producto... [F2]"
              className="panel-input pl-10 pr-20 py-2.5 pointer-coarse:py-3 rounded-xl text-base sm:text-sm"
            />
            {busqueda && (
              <button
                type="button"
                onClick={() => setBusqueda('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-text-muted hover:text-text cursor-pointer"
              >
                Limpiar
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => void cargarCatalogo()}
            className="px-3.5 py-2.5 pointer-coarse:min-h-11 rounded-xl superficie-control text-xs font-medium text-text transition-colors cursor-pointer shrink-0"
          >
            Actualizar Stock
          </button>
        </div>

        {/* Barra de Filtros por Categoría */}
        {!isLoading && productos.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            <button
              type="button"
              onClick={() => setCategoriaActiva('TODAS')}
              className={`px-3 py-1 pointer-coarse:min-h-11 rounded-lg text-xs font-medium transition-all cursor-pointer shrink-0 ${
                categoriaActiva === 'TODAS'
                  ? 'bg-brand-600 text-btn-primario-texto shadow-sm'
                  : 'superficie-control text-text-muted hover:text-text'
              }`}
            >
              Todas ({productos.length})
            </button>

            {categoriasDisponibles.lista.map((cat) => (
              <button
                key={cat.nombre}
                type="button"
                onClick={() => setCategoriaActiva(cat.nombre)}
                className={`px-3 py-1 pointer-coarse:min-h-11 rounded-lg text-xs font-medium transition-all cursor-pointer shrink-0 ${
                  categoriaActiva === cat.nombre
                    ? 'bg-brand-600 text-btn-primario-texto shadow-sm'
                    : 'superficie-control text-text-muted hover:text-text'
                }`}
              >
                {cat.nombre} ({cat.total})
              </button>
            ))}

            {categoriasDisponibles.sinCategoriaCount > 0 && (
              <button
                type="button"
                onClick={() => setCategoriaActiva('SIN_CATEGORIA')}
                className={`px-3 py-1 pointer-coarse:min-h-11 rounded-lg text-xs font-medium transition-all cursor-pointer shrink-0 ${
                  categoriaActiva === 'SIN_CATEGORIA'
                    ? 'bg-brand-600 text-btn-primario-texto shadow-sm'
                    : 'superficie-control text-text-muted hover:text-text'
                }`}
              >
                Sin Categoría ({categoriasDisponibles.sinCategoriaCount})
              </button>
            )}
          </div>
        )}
      </div>

      {/* Estado de Error */}
      {error && (
        <div className="mb-3 p-3 rounded-xl bg-red-500/12 border border-red-500/30 text-red-600 dark:text-red-300 text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void cargarCatalogo()}
            className="underline font-semibold cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Grilla de Productos */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain pr-1 custom-scrollbar">
        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-32 rounded-2xl vidrio animate-pulse p-3.5" />
            ))}
          </div>
        ) : productosFiltrados.length === 0 ? (
          <div className="h-64 rounded-2xl vidrio flex items-center justify-center">
            <PosEstadoVacio
              icono={<Package className="w-5 h-5" />}
              titulo="No se encontraron productos disponibles"
              descripcion="Intenta buscar con otro SKU o nombre, o cambia el filtro de categoría."
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5">
            {productosFiltrados.map((prod) => {
              const sinStock = prod.stockActual <= 0;
              const stockBajo = prod.stockActual > 0 && prod.stockActual <= 5;

              return (
                <button
                  key={prod.id}
                  type="button"
                  disabled={sinStock || verificandoId === prod.id}
                  onClick={() => void handleIntentarSeleccionarProducto(prod)}
                  className={`group text-left p-3.5 rounded-2xl vidrio transition-all flex flex-col justify-between min-h-[128px] relative overflow-hidden ${
                    sinStock
                      ? 'opacity-45 cursor-not-allowed'
                      : 'hover:border-brand-500/50 hover:-translate-y-0.5 cursor-pointer active:translate-y-0'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5 mb-1.5">
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded-md superficie-control text-text-muted truncate max-w-[110px]">
                        {prod.sku}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          sinStock
                            ? 'bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/30'
                            : stockBajo
                              ? 'bg-brand-500/15 text-brand-600 dark:text-brand-300 border border-brand-500/30'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                        }`}
                      >
                        {sinStock ? 'Agotado' : `${prod.stockActual} uds`}
                      </span>
                    </div>

                    <h4 className="text-xs sm:text-sm font-semibold text-text line-clamp-2 group-hover:text-brand-600 dark:group-hover:text-brand-300 transition-colors leading-snug">
                      {prod.nombre}
                    </h4>

                    <span className="inline-block mt-1 text-[10px] px-1.5 py-0.5 rounded font-medium bg-brand-500/10 text-brand-600 dark:text-brand-300">
                      {prod.categoriaNombre?.trim() || 'Sin Categoría'}
                    </span>
                  </div>

                  <div className="mt-3 pt-2 border-t border-border flex items-baseline justify-between">
                    <span className="font-titulos font-bold text-base sm:text-lg text-brand-600 dark:text-brand-300 tracking-tight tabular-nums">
                      {formatoCOP(prod.precioVenta)}
                    </span>
                    {!sinStock && (
                      <span className="text-[11px] text-text-muted group-hover:text-brand-600 dark:group-hover:text-brand-300 font-medium transition-colors">
                        + Agregar
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
