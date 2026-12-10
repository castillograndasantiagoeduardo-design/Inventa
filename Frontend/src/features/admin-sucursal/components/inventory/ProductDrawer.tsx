'use client';

import React, { useState, useEffect } from 'react';
import { formatCOP } from '@/lib/format/moneda';
import { branchInventoryService } from '../../api/branch-inventory.service';
import type { ProductoInventarioSede, MovimientoKardexItem, ProveedorInventario } from '../../types/branch-inventory.types';

interface ProductDrawerProps {
  open: boolean;
  producto: ProductoInventarioSede | null;
  sucursalId: number;
  proveedores?: ProveedorInventario[];
  onClose: () => void;
  onEditar: (producto: ProductoInventarioSede) => void;
  onVerKardex: (producto: ProductoInventarioSede) => void;
  onVerHistorialPrecios: (producto: ProductoInventarioSede) => void;
  onAjustarStockMinimo?: (producto: ProductoInventarioSede) => void;
  onStockActualizado?: (nuevoMinimo?: number) => void;
  onCambiarEstado?: (producto: ProductoInventarioSede, nuevoEstado: boolean) => void;
}

export function ProductDrawer({
  open,
  producto,
  sucursalId,
  proveedores = [],
  onClose,
  onEditar,
  onVerKardex,
  onVerHistorialPrecios,
  onAjustarStockMinimo,
  onStockActualizado,
  onCambiarEstado,
}: ProductDrawerProps) {
  const [recientes, setRecientes] = useState<MovimientoKardexItem[]>([]);
  const [loadingRecientes, setLoadingRecientes] = useState(false);
  const [stockMinimoActual, setStockMinimoActual] = useState<number>(producto?.stockMinimo ?? 0);
  const [editandoMinimo, setEditandoMinimo] = useState(false);
  const [nuevoMinimo, setNuevoMinimo] = useState<string>('');
  const [guardandoMinimo, setGuardandoMinimo] = useState(false);
  const [errorMinimo, setErrorMinimo] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !producto) {
      setRecientes([]);
      setEditandoMinimo(false);
      setErrorMinimo(null);
      return;
    }

    setStockMinimoActual(producto.stockMinimo ?? 0);
    setNuevoMinimo(String(producto.stockMinimo ?? 0));
    setLoadingRecientes(true);
    branchInventoryService
      .consultarKardexSede(sucursalId, { productoId: producto.id, limit: 5 })
      .then((res: any) => {
        setRecientes(res.items ?? []);
      })
      .catch(() => {
        setRecientes([]);
      })
      .finally(() => {
        setLoadingRecientes(false);
      });
  }, [open, producto?.id, producto?.stockMinimo, sucursalId]);

  if (!open || !producto) return null;

  const stock = producto.stockActual ?? 0;
  const min = stockMinimoActual;
  const isAgotado = stock <= 0;
  const isBajo = stock > 0 && stock <= min;

  let nivelLabel = 'Óptimo';
  let nivelClass = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
  if (isAgotado) {
    nivelLabel = 'Agotado';
    nivelClass = 'bg-red-500/10 text-red-400 border-red-500/20';
  } else if (isBajo) {
    nivelLabel = 'Stock bajo';
    nivelClass = 'bg-amber-500/10 text-amber-400 border-amber-500/20';
  }

  const margen =
    producto.precioCompra && producto.precioCompra > 0
      ? (((producto.precioVenta - producto.precioCompra) / producto.precioVenta) * 100).toFixed(1)
      : null;

  const handleGuardarMinimo = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(nuevoMinimo);
    if (isNaN(val) || val < 0) {
      setErrorMinimo('El stock mínimo debe ser un número mayor o igual a 0.');
      return;
    }

    setGuardandoMinimo(true);
    setErrorMinimo(null);
    try {
      const res = await branchInventoryService.ajustarStockMinimo(producto.id, val, sucursalId);
      if (res.ok) {
        setStockMinimoActual(val);
        setEditandoMinimo(false);
        if (onStockActualizado) onStockActualizado(val);
      } else {
        setErrorMinimo(res.error || 'Error al actualizar stock mínimo.');
      }
    } catch (err: any) {
      setErrorMinimo(err?.message || 'Error inesperado.');
    } finally {
      setGuardandoMinimo(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Container */}
      <div className="relative w-full max-w-lg bg-white dark:bg-[#0d0914]/95 border-l border-border shadow-2xl flex flex-col h-full overflow-y-auto">
        {/* Header */}
        <div className="p-5 border-b border-border flex items-start justify-between gap-4 sticky top-0 bg-white/95 dark:bg-[#0d0914]/90 backdrop-blur-md z-10">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-xs text-text-muted tracking-wider">
                {producto.sku}
              </span>
              <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${nivelClass}`}>
                {nivelLabel}
              </span>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${
                  producto.isActive ?? true
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/25'
                    : 'bg-slate-100 text-slate-500 border-slate-200 dark:bg-white/5 dark:text-text-muted dark:border-white/10'
                }`}
              >
                {producto.isActive ?? true ? 'Activo' : 'Inactivo'}
              </span>
            </div>
            <h2 className="text-lg font-bold text-text leading-snug">
              {producto.nombre}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 shrink-0 rounded-lg border border-border superficie-control text-text-muted hover:text-text flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Cerrar panel"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-6 flex-1">
          {/* Stock en sede */}
          <div className="vidrio rounded-2xl p-4 space-y-3">
            <div className="text-xs uppercase tracking-wider text-text-muted font-semibold">
              Estado de inventario en sede
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-xs text-text-muted">Stock actual</div>
                <div className="text-2xl font-bold font-mono tabular-nums text-text mt-0.5">
                  {stock} <span className="text-xs font-normal text-text-muted">unidades</span>
                </div>
              </div>

              <div>
                <div className="text-xs text-text-muted">Stock mínimo</div>
                {!editandoMinimo ? (
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="text-2xl font-bold font-mono tabular-nums text-text">
                      {min}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNuevoMinimo(String(stockMinimoActual));
                        setEditandoMinimo(true);
                      }}
                      className="text-[11px] text-rose-500 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300 underline cursor-pointer pointer-coarse:min-h-11"
                    >
                      Editar
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleGuardarMinimo} className="mt-1 flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      value={nuevoMinimo}
                      onChange={(e) => setNuevoMinimo(e.target.value)}
                      className="w-16 h-8 px-2 rounded-lg superficie-control text-text font-mono text-sm focus:outline-none focus:border-rose-500"
                      autoFocus
                    />
                    <button
                      type="submit"
                      disabled={guardandoMinimo}
                      className="px-2 h-8 rounded-lg bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 pointer-coarse:min-h-11"
                    >
                      OK
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditandoMinimo(false);
                        setNuevoMinimo(String(stockMinimoActual));
                        setErrorMinimo(null);
                      }}
                      className="px-2 h-8 rounded-lg border border-border superficie-control text-text-muted hover:text-text text-xs cursor-pointer pointer-coarse:min-h-11"
                    >
                      ✕
                    </button>
                  </form>
                )}
              </div>
            </div>

            {errorMinimo && (
              <p className="text-xs text-red-500 dark:text-red-400 mt-1">{errorMinimo}</p>
            )}
          </div>

          {/* Datos comerciales */}
          <div className="vidrio rounded-2xl p-4 space-y-3">
            <div className="text-xs uppercase tracking-wider text-text-muted font-semibold">
              Datos comerciales
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-text-muted block">Precio de venta</span>
                <span className="text-sm font-bold text-amber-500 dark:text-amber-400 font-mono">
                  {formatCOP(producto.precioVenta)}
                </span>
              </div>
              <div>
                <span className="text-text-muted block">Precio de compra</span>
                <span className="text-sm font-mono text-text">
                  {producto.precioCompra ? formatCOP(producto.precioCompra) : 'No visible'}
                </span>
              </div>
              <div>
                <span className="text-text-muted block">Precio corporativo</span>
                <span className="text-sm font-mono text-text">
                  {producto.precioCorporativo ? formatCOP(producto.precioCorporativo) : '-'}
                </span>
              </div>
              {margen !== null && (
                <div>
                  <span className="text-text-muted block">Margen estimado</span>
                  <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 font-mono">
                    {margen}%
                  </span>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-border grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-text-muted block">Categoría</span>
                <span className="text-text font-medium">
                  {producto.categoriaNombre || 'Sin categoría'}
                </span>
              </div>
              <div>
                <span className="text-text-muted block">Proveedor asignado</span>
                <span className="text-text font-medium">
                  {producto.proveedorNombre ||
                    (producto.proveedorId && proveedores.length > 0
                      ? proveedores.find((p) => p.id === producto.proveedorId)?.nombre
                      : null) ||
                    (producto.proveedorId ? `Proveedor #${producto.proveedorId}` : 'Sin proveedor')}
                </span>
              </div>
            </div>
          </div>

          {/* Últimos movimientos Kardex */}
          <div className="vidrio rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wider text-text-muted font-semibold">
                Últimos movimientos
              </span>
              <button
                type="button"
                onClick={() => onVerKardex(producto)}
                className="text-xs text-rose-500 hover:text-rose-600 dark:text-rose-400 dark:hover:text-rose-300 font-medium cursor-pointer pointer-coarse:min-h-11"
              >
                Ver todo el Kardex →
              </button>
            </div>

            {loadingRecientes ? (
              <div className="space-y-2 py-2">
                <div className="h-4 bg-slate-200 dark:bg-white/5 rounded animate-pulse w-full" />
                <div className="h-4 bg-slate-200 dark:bg-white/5 rounded animate-pulse w-3/4" />
              </div>
            ) : recientes.length === 0 ? (
              <p className="text-xs text-text-muted italic py-2">
                Sin movimientos registrados para este producto en la sede.
              </p>
            ) : (
              <div className="space-y-2">
                {recientes.map((m) => {
                  const isPositive = m.cantidad > 0;
                  return (
                    <div
                      key={m.id}
                      className="flex items-center justify-between text-xs py-1.5 border-b border-border last:border-0"
                    >
                      <div>
                        <div className="text-text font-medium capitalize">
                          {m.tipo.replace('_', ' ')}
                        </div>
                        <div className="text-[10px] text-text-muted">
                          {new Date(m.fecha).toLocaleDateString()} · {m.motivo || 'Sin motivo'}
                        </div>
                      </div>
                      <div className="text-right">
                        <span
                          className={`font-mono font-bold ${
                            isPositive ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {isPositive ? `+${m.cantidad}` : m.cantidad}
                        </span>
                        <div className="text-[10px] font-mono text-text-muted">
                          Saldo: {m.stockResultante}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-border bg-white/95 dark:bg-[#0d0914]/90 backdrop-blur-md flex flex-col gap-2 sticky bottom-0 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onVerHistorialPrecios(producto)}
              className="py-2 px-3 rounded-xl border border-border superficie-control text-text hover:text-text text-xs font-semibold transition-colors cursor-pointer text-center pointer-coarse:min-h-11"
            >
              Historial precios
            </button>
            <button
              type="button"
              onClick={() => onVerKardex(producto)}
              className="py-2 px-3 rounded-xl border border-border superficie-control text-text hover:text-text text-xs font-semibold transition-colors cursor-pointer text-center pointer-coarse:min-h-11"
            >
              Ver Kardex
            </button>
          </div>
          <div className="flex items-center gap-2">
            {onCambiarEstado && (
              <button
                type="button"
                onClick={() => onCambiarEstado(producto, !producto.isActive)}
                className={`pointer-coarse:min-h-11 flex-1 py-2 px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer text-center ${
                  producto.isActive
                    ? 'border-red-500/30 text-red-600 dark:text-red-400 bg-red-500/10 hover:bg-red-500/20'
                    : 'border-emerald-500/30 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20'
                }`}
              >
                {producto.isActive ? 'Inactivar producto' : 'Activar producto'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onEditar(producto)}
              className="flex-1 py-2 px-3 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold transition-colors cursor-pointer text-center shadow-lg shadow-rose-500/20 pointer-coarse:min-h-11"
            >
              Editar producto
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
