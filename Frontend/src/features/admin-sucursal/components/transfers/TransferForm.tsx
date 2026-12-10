'use client';

/**
 * TransferForm.tsx — Formulario operativo para transferir mercancía entre sucursales (RF-ADM-B18).
 *
 * Características:
 * - Sucursal origen de solo lectura (sede asignada al usuario).
 * - Selector de sucursal destino cargada desde GET /inventario/transferencias/destinos.
 * - Buscador y selector de productos activos con stockActual > 0 (por nombre o SKU).
 * - Validación cliente de cantidad (entero > 0 y <= stock disponible) y motivo opcional (máx. 255).
 * - Vista previa en vivo del saldo resultante en origen antes de confirmar.
 */

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Package,
  Search,
  AlertTriangle,
  X,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { Tarjeta } from '../Tarjeta';
import { Insignia } from '../Insignia';
import type {
  ProductoInventarioSede,
  SucursalDestinoTransferencia,
} from '../../types/branch-inventory.types';
import type { EjecutarTransferenciaInput } from '../../hooks/useTransferenciaMercancia';

export interface TransferFormProps {
  sucursalOrigenId: number;
  sucursalOrigenNombre: string;
  destinos: SucursalDestinoTransferencia[];
  productosDisponibles: ProductoInventarioSede[];
  isSubmitting: boolean;
  errorExterno?: string | null;
  onLimpiarErrorExterno?: () => void;
  onConfirmar: (
    input: EjecutarTransferenciaInput,
  ) => Promise<{ ok: boolean; error?: string }>;
}

const formateadorCantidad = new Intl.NumberFormat('es-CO');

export function TransferForm({
  sucursalOrigenId,
  sucursalOrigenNombre,
  destinos,
  productosDisponibles,
  isSubmitting,
  errorExterno,
  onLimpiarErrorExterno,
  onConfirmar,
}: TransferFormProps) {
  const [sucursalDestinoId, setSucursalDestinoId] = useState<string>('');
  const [busquedaProducto, setBusquedaProducto] = useState<string>('');
  const [productoId, setProductoId] = useState<string>('');
  const [cantidadTexto, setCantidadTexto] = useState<string>('');
  const [motivo, setMotivo] = useState<string>('');
  const [errorLocal, setErrorLocal] = useState<string | null>(null);

  const productosFiltrados = useMemo(() => {
    const q = busquedaProducto.trim().toLowerCase();
    if (!q) return productosDisponibles;
    return productosDisponibles.filter(
      (p) =>
        p.nombre.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q),
    );
  }, [productosDisponibles, busquedaProducto]);

  const productoSeleccionado = useMemo(
    () => productosDisponibles.find((p) => p.id === productoId) ?? null,
    [productosDisponibles, productoId],
  );

  const destinoSeleccionado = useMemo(
    () => destinos.find((d) => String(d.id) === sucursalDestinoId) ?? null,
    [destinos, sucursalDestinoId],
  );

  const stockDisponible = productoSeleccionado?.stockActual ?? 0;
  const cantidadNumerica = cantidadTexto.trim() === '' ? 0 : Number(cantidadTexto);
  const esEnteroValido =
    cantidadTexto.trim() !== '' &&
    Number.isInteger(cantidadNumerica) &&
    cantidadNumerica > 0;
  const excedeStock = Boolean(productoSeleccionado && cantidadNumerica > stockDisponible);
  const saldoResultanteOrigen = Math.max(0, stockDisponible - (esEnteroValido ? cantidadNumerica : 0));

  const formularioListo =
    Boolean(sucursalDestinoId) &&
    Boolean(productoSeleccionado) &&
    esEnteroValido &&
    !excedeStock &&
    motivo.trim().length <= 255 &&
    !isSubmitting;

  const limpiarMensajesError = () => {
    if (errorLocal) setErrorLocal(null);
    if (errorExterno) onLimpiarErrorExterno?.();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorLocal(null);

    if (!sucursalDestinoId) {
      setErrorLocal('Selecciona una sucursal destino para continuar.');
      return;
    }

    const destinoIdNum = Number(sucursalDestinoId);
    if (destinoIdNum === sucursalOrigenId) {
      setErrorLocal('La sucursal de destino debe ser distinta a la sucursal de origen.');
      return;
    }

    if (!productoSeleccionado) {
      setErrorLocal('Selecciona un producto con existencias disponibles.');
      return;
    }

    if (!esEnteroValido) {
      setErrorLocal('Ingresa una cantidad entera mayor a 0.');
      return;
    }

    if (excedeStock) {
      setErrorLocal(
        `La cantidad (${formateadorCantidad.format(cantidadNumerica)}) supera el stock disponible (${formateadorCantidad.format(stockDisponible)} uds).`,
      );
      return;
    }

    if (motivo.trim().length > 255) {
      setErrorLocal('El motivo no puede superar los 255 caracteres.');
      return;
    }

    const res = await onConfirmar({
      productoId: productoSeleccionado.id,
      sucursalDestinoId: destinoIdNum,
      cantidad: cantidadNumerica,
      motivo: motivo.trim() || null,
    });

    if (res.ok) {
      setSucursalDestinoId('');
      setBusquedaProducto('');
      setProductoId('');
      setCantidadTexto('');
      setMotivo('');
      setErrorLocal(null);
    } else if (res.error) {
      setErrorLocal(res.error);
    }
  };

  const mensajeErrorVisible = errorLocal ?? errorExterno ?? null;

  return (
    <Tarjeta className="p-6">
      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        {/* Encabezado interno */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-brand-500/15 border border-brand-500/30 text-brand-600 dark:text-brand-300 flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-titulos font-semibold text-text">
                Nueva transferencia entre sucursales
              </h2>
              <p className="text-xs font-sans text-text-muted">
                Descuenta existencias en origen y genera entrada automática en destino.
              </p>
            </div>
          </div>
          <Insignia variante="brand" tamano="sm">
            Atómica · Doble Kardex
          </Insignia>
        </div>

        {/* Alerta de error */}
        {mensajeErrorVisible && (
          <div
            role="alert"
            className="p-3.5 rounded-xl bg-red-500/12 border border-red-500/30 text-red-600 dark:text-red-300 text-xs font-medium flex items-start justify-between gap-3"
          >
            <div className="flex items-start gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{mensajeErrorVisible}</span>
            </div>
            <button
              type="button"
              onClick={limpiarMensajesError}
              aria-label="Cerrar mensaje de error"
              className="text-red-600 dark:text-red-300 hover:text-text cursor-pointer shrink-0 pointer-coarse:min-h-11"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Fila 1: Sucursal Origen (solo lectura) y Sucursal Destino */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="transfer-origen"
              className="block text-xs font-medium text-text-muted"
            >
              Sucursal origen
            </label>
            <div
              id="transfer-origen"
              aria-readonly="true"
              className="superficie-control rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-sm text-text"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Building2 className="w-4 h-4 text-brand-500 shrink-0" />
                <span className="font-medium truncate">{sucursalOrigenNombre}</span>
              </div>
              <span className="text-xs font-mono text-text-muted shrink-0">
                ID #{sucursalOrigenId}
              </span>
            </div>
            <p className="text-[11px] text-text-muted">
              Sede asignada a tu usuario (solo lectura).
            </p>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="transfer-destino"
              className="block text-xs font-medium text-text-muted"
            >
              Sucursal destino *
            </label>
            <select
              id="transfer-destino"
              value={sucursalDestinoId}
              onChange={(e) => {
                limpiarMensajesError();
                setSucursalDestinoId(e.target.value);
              }}
              disabled={isSubmitting || destinos.length === 0}
              className="panel-input text-sm cursor-pointer disabled:opacity-50"
              required
            >
              <option value="">
                {destinos.length === 0
                  ? 'No hay otras sucursales activas disponibles'
                  : 'Selecciona la sucursal destino...'}
              </option>
              {destinos.map((dest) => (
                <option key={dest.id} value={String(dest.id)}>
                  {dest.nombre}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-text-muted">
              Solo se muestran sucursales activas distintas a la sede de origen.
            </p>
          </div>
        </div>

        {/* Fila 2: Buscador y selector de producto con stock > 0 */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="transfer-buscar-producto"
              className="block text-xs font-medium text-text-muted"
            >
              Producto a transferir *
            </label>
            <span className="text-[11px] text-text-muted tabular-nums">
              {formateadorCantidad.format(productosDisponibles.length)} producto(s) activo(s) con
              stock
            </span>
          </div>

          {/* Buscador por nombre o SKU */}
          <div className="relative">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="transfer-buscar-producto"
              type="text"
              value={busquedaProducto}
              onChange={(e) => {
                limpiarMensajesError();
                setBusquedaProducto(e.target.value);
              }}
              placeholder="Buscar producto por nombre o SKU..."
              disabled={isSubmitting || productosDisponibles.length === 0}
              className="panel-input pl-10 pr-9 text-sm"
            />
            {busquedaProducto && (
              <button
                type="button"
                onClick={() => setBusquedaProducto('')}
                aria-label="Limpiar búsqueda de producto"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text cursor-pointer pointer-coarse:min-h-11"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Lista seleccionable de productos filtrados */}
          <div
            role="listbox"
            aria-label="Productos disponibles para transferir"
            className="max-h-56 overflow-y-auto custom-scrollbar rounded-xl border border-border superficie-control divide-y divide-border"
          >
            {productosDisponibles.length === 0 ? (
              <div className="p-6 text-center text-xs text-text-muted">
                No hay productos activos con stock disponible en esta sucursal.
              </div>
            ) : productosFiltrados.length === 0 ? (
              <div className="p-6 text-center text-xs text-text-muted">
                No se encontraron productos que coincidan con &ldquo;{busquedaProducto}&rdquo;.
              </div>
            ) : (
              productosFiltrados.map((prod) => {
                const seleccionado = prod.id === productoId;
                return (
                  <button
                    key={prod.id}
                    type="button"
                    role="option"
                    aria-selected={seleccionado}
                    onClick={() => {
                      limpiarMensajesError();
                      setProductoId(prod.id);
                    }}
                    className={`pointer-coarse:min-h-11 w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      seleccionado
                        ? 'bg-brand-500/15 text-text'
                        : 'hover:bg-brand-500/5 text-text'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <Package
                        className={`w-4 h-4 shrink-0 ${
                          seleccionado ? 'text-brand-500' : 'text-text-muted'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text truncate">{prod.nombre}</p>
                        <p className="text-[11px] font-mono text-text-muted truncate">
                          SKU: {prod.sku}
                          {prod.categoriaNombre ? ` · ${prod.categoriaNombre}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Insignia
                        variante={
                          prod.estadoStock === 'bajo' || prod.estadoStock === 'critico'
                            ? 'warning'
                            : 'success'
                        }
                        tamano="sm"
                      >
                        <span className="font-mono tabular-nums">
                          {formateadorCantidad.format(prod.stockActual)} uds
                        </span>
                      </Insignia>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Ficha del producto elegido */}
          {productoSeleccionado && (
            <div className="p-3.5 rounded-xl bg-brand-500/10 border border-brand-500/30 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[11px] uppercase tracking-wider text-brand-600 dark:text-brand-300 font-medium block">
                  Producto seleccionado
                </span>
                <p className="text-sm font-semibold text-text truncate">
                  {productoSeleccionado.nombre}
                </p>
                <p className="text-xs font-mono text-text-muted">
                  SKU: {productoSeleccionado.sku}
                </p>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-text-muted block">Stock disponible en origen</span>
                <span className="text-lg font-titulos font-semibold text-brand-600 dark:text-brand-300 tabular-nums">
                  {formateadorCantidad.format(stockDisponible)} uds
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Fila 3: Cantidad y Motivo opcional */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="transfer-cantidad"
              className="block text-xs font-medium text-text-muted"
            >
              Cantidad a transferir *
            </label>
            <input
              id="transfer-cantidad"
              type="number"
              inputMode="numeric"
              min={1}
              max={stockDisponible || undefined}
              step={1}
              value={cantidadTexto}
              onChange={(e) => {
                limpiarMensajesError();
                setCantidadTexto(e.target.value);
              }}
              placeholder="Ej. 10"
              disabled={isSubmitting || !productoSeleccionado}
              className={`panel-input font-mono text-sm tabular-nums ${
                excedeStock ? 'border-red-500 text-red-600 dark:text-red-300' : ''
              }`}
              required
            />
            {excedeStock ? (
              <p className="text-[11px] text-red-600 dark:text-red-300 font-medium">
                Excede el stock disponible ({formateadorCantidad.format(stockDisponible)} uds).
              </p>
            ) : cantidadTexto.trim() !== '' && !esEnteroValido ? (
              <p className="text-[11px] text-red-600 dark:text-red-300 font-medium">
                Debe ser un número entero mayor a 0.
              </p>
            ) : (
              <p className="text-[11px] text-text-muted">
                Entero positivo hasta el stock disponible.
              </p>
            )}
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="transfer-motivo"
                className="block text-xs font-medium text-text-muted"
              >
                Motivo / observación (opcional)
              </label>
              <span className="text-[11px] font-mono text-text-muted tabular-nums">
                {motivo.length}/255
              </span>
            </div>
            <textarea
              id="transfer-motivo"
              rows={2}
              maxLength={255}
              value={motivo}
              onChange={(e) => {
                limpiarMensajesError();
                setMotivo(e.target.value);
              }}
              placeholder="Ej. Reabastecimiento por alta demanda en sede destino..."
              disabled={isSubmitting}
              className="panel-input text-sm resize-none"
            />
          </div>
        </div>

        {/* Vista previa del saldo resultante en origen antes de confirmar */}
        {productoSeleccionado && (
          <div className="vidrio rounded-xl p-4 border border-border space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-text-muted">
                Vista previa del saldo resultante en {sucursalOrigenNombre}
              </span>
              {destinoSeleccionado && (
                <span className="text-xs text-text-muted inline-flex items-center gap-1.5">
                  <span className="truncate max-w-[160px]">{sucursalOrigenNombre}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                  <span className="font-medium text-text truncate max-w-[160px]">
                    {destinoSeleccionado.nombre}
                  </span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="superficie-control rounded-xl p-2.5">
                <span className="text-[11px] text-text-muted block">Stock actual</span>
                <span className="text-base font-titulos font-semibold text-text tabular-nums">
                  {formateadorCantidad.format(stockDisponible)}
                </span>
              </div>

              <div className="superficie-control rounded-xl p-2.5">
                <span className="text-[11px] text-text-muted block">A transferir</span>
                <span className="text-base font-titulos font-semibold text-brand-600 dark:text-brand-300 tabular-nums">
                  {esEnteroValido ? `-${formateadorCantidad.format(cantidadNumerica)}` : '0'}
                </span>
              </div>

              <div
                className={`rounded-xl p-2.5 border ${
                  excedeStock
                    ? 'bg-red-500/12 border-red-500/35 text-red-600 dark:text-red-300'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                }`}
              >
                <span className="text-[11px] block opacity-85">Saldo resultante</span>
                <span className="text-base font-titulos font-semibold tabular-nums">
                  {excedeStock
                    ? formateadorCantidad.format(stockDisponible - cantidadNumerica)
                    : formateadorCantidad.format(saldoResultanteOrigen)}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Acciones */}
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-border">
          <button
            type="button"
            onClick={() => {
              setSucursalDestinoId('');
              setBusquedaProducto('');
              setProductoId('');
              setCantidadTexto('');
              setMotivo('');
              limpiarMensajesError();
            }}
            disabled={isSubmitting}
            className="btn-3d btn-3d-neutro px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40 pointer-coarse:min-h-11"
          >
            Limpiar
          </button>

          <button
            type="submit"
            disabled={!formularioListo}
            className={`pointer-coarse:min-h-11 px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-all ${
              formularioListo
                ? 'btn-3d btn-3d-panel cursor-pointer'
                : 'superficie-control text-text-muted cursor-not-allowed opacity-60'
            }`}
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Procesando transferencia...</span>
              </>
            ) : (
              <>
                <ArrowLeftRight className="w-4 h-4" />
                <span>Confirmar transferencia</span>
              </>
            )}
          </button>
        </div>
      </form>
    </Tarjeta>
  );
}
