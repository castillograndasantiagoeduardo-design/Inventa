'use client';

/**
 * PosCarrito.tsx — Panel lateral de la orden de venta activa (Carrito + Cliente + Totales).
 */

import React from 'react';
import {
  UserRound,
  ShoppingCart,
  Trash2,
  CreditCard,
  Plus,
  Minus,
} from 'lucide-react';
import type { ItemCarritoPos, ClienteDto } from '../types/pos.types';
import { formatoCOP } from '../lib/pos.format';
import { PosEstadoVacio } from './PosEstadoVacio';

interface PosCarritoProps {
  items: ItemCarritoPos[];
  cliente: ClienteDto | null;
  onAbrirModalCliente: () => void;
  onActualizarCantidad: (productoId: string, cantidad: number) => void;
  onEliminarItem: (productoId: string) => void;
  onLimpiarCarrito: () => void;
  onIniciarCobro: () => void;
  totales: {
    subtotalBruto: number;
    totalDescuentos: number;
    subtotal: number;
    iva: number;
    total: number;
    cantidadArticulos: number;
    tieneItems: boolean;
  };
  tieneTurnoAbierto: boolean;
}

export function PosCarrito({
  items,
  cliente,
  onAbrirModalCliente,
  onActualizarCantidad,
  onEliminarItem,
  onLimpiarCarrito,
  onIniciarCobro,
  totales,
  tieneTurnoAbierto,
}: PosCarritoProps) {
  const listoParaCobrar = totales.tieneItems && tieneTurnoAbierto && Boolean(cliente);

  return (
    <aside className="w-full md:w-[320px] lg:w-[360px] xl:w-[390px] shrink-0 flex flex-col flex-1 min-h-0 md:flex-none md:h-full vidrio-fuerte rounded-2xl border border-border overflow-hidden select-none">
      {/* 1. Tarjeta de Cliente Asignado */}
      <div className="p-3.5 border-b border-border flex items-center justify-between gap-2">
        <div className="min-w-0">
          <span className="text-[10px] uppercase tracking-wider text-text-muted font-semibold block">
            Cliente de la Factura
          </span>
          {cliente ? (
            <>
              <h4 className="text-xs font-bold text-text truncate">{cliente.nombreRazonSocial}</h4>
              <p className="text-[11px] text-text-muted font-mono">
                {cliente.tipoDocumento}: {cliente.numeroDocumento} ·{' '}
                <span className="text-brand-600 dark:text-brand-300 font-semibold">
                  {cliente.tipoCliente === 'B2B' ? 'B2B · Contado' : 'Mostrador B2C'}
                </span>
              </p>
            </>
          ) : (
            <>
              <h4 className="text-xs font-bold text-text-muted truncate">
                Sin cliente seleccionado
              </h4>
              <p className="text-[11px] text-text-muted">Elige o registra un cliente</p>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onAbrirModalCliente}
          className="px-2.5 py-1.5 rounded-xl superficie-control hover:border-brand-500/35 text-xs text-brand-600 dark:text-brand-300 transition-colors cursor-pointer shrink-0 font-medium inline-flex items-center gap-1.5 pointer-coarse:min-h-11"
        >
          <UserRound className="w-3.5 h-3.5" />
          <span>{cliente ? 'Cambiar' : 'Seleccionar'}</span>
        </button>
      </div>

      {/* 2. Cabecera del Carrito */}
      <div className="px-3.5 py-2 border-b border-border flex items-center justify-between">
        <span className="text-xs font-semibold text-text-muted">
          Detalle de Orden ({totales.cantidadArticulos} uds)
        </span>
        {totales.tieneItems && (
          <button
            type="button"
            onClick={onLimpiarCarrito}
            className="text-[11px] text-red-500 dark:text-red-400 hover:text-red-600 transition-colors cursor-pointer font-medium inline-flex items-center gap-1 pointer-coarse:py-3.5 pointer-coarse:-my-3.5"
          >
            <Trash2 className="w-3 h-3" />
            <span>Vaciar</span>
          </button>
        )}
      </div>

      {/* 3. Lista de Artículos en el Carrito */}
      <div className="flex-1 overflow-y-auto overscroll-contain p-2.5 space-y-2 min-h-[120px] md:min-h-[200px] custom-scrollbar">
        {!totales.tieneItems ? (
          <PosEstadoVacio
            icono={<ShoppingCart className="w-5 h-5" />}
            titulo="El carrito de venta está vacío"
            descripcion="Escanea un código o selecciona un producto del catálogo para comenzar."
            className="h-full"
          />
        ) : (
          items.map((item) => (
            <div
              key={item.productoId}
              className="p-2.5 rounded-xl vidrio flex flex-col gap-2 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h5 className="text-xs font-semibold text-text leading-snug line-clamp-1">
                    {item.nombre}
                  </h5>
                  <span className="text-[10px] font-mono text-text-muted">
                    {item.sku} · {formatoCOP(item.precioUnitario)} c/u
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => onEliminarItem(item.productoId)}
                  className="w-7 h-7 pointer-coarse:w-11 pointer-coarse:h-11 rounded-lg superficie-control text-text-muted hover:text-red-500 flex items-center justify-center cursor-pointer transition-colors shrink-0"
                  title="Quitar artículo"
                  aria-label={`Quitar ${item.nombre}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="flex items-center justify-between pt-1 border-t border-border">
                {/* Control de Cantidad (+/- de mínimo 32px) */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onActualizarCantidad(item.productoId, item.cantidad - 1)}
                    aria-label={`Disminuir cantidad de ${item.nombre}`}
                    className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 rounded-lg superficie-control hover:border-brand-500/40 text-text flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center text-xs font-bold text-text font-mono tabular-nums">
                    {item.cantidad}
                  </span>
                  <button
                    type="button"
                    onClick={() => onActualizarCantidad(item.productoId, item.cantidad + 1)}
                    disabled={item.cantidad >= item.stockDisponible}
                    aria-label={`Aumentar cantidad de ${item.nombre}`}
                    className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 rounded-lg superficie-control hover:border-brand-500/40 disabled:opacity-30 text-text flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Subtotal de línea */}
                <span className="font-titulos font-bold text-sm text-brand-600 dark:text-brand-300 tracking-tight tabular-nums">
                  {formatoCOP(item.subtotal)}
                </span>
              </div>
            </div>
          ))
        )}
      </div>

      {/* 4. Resumen Financiero y Botón de Cobro */}
      <div className="p-4 border-t border-border space-y-3">
        <div className="space-y-1 text-xs">
          <div className="flex justify-between text-text-muted">
            <span>Subtotal:</span>
            <span className="font-mono tabular-nums">{formatoCOP(totales.subtotalBruto)}</span>
          </div>
          {totales.totalDescuentos > 0 && (
            <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
              <span>Descuentos:</span>
              <span className="font-mono tabular-nums">
                -{formatoCOP(totales.totalDescuentos)}
              </span>
            </div>
          )}
          <div className="flex justify-between text-text-muted">
            <span>IVA (0%):</span>
            <span className="font-mono tabular-nums">{formatoCOP(totales.iva)}</span>
          </div>
          <div className="flex justify-between items-baseline pt-2 border-t border-border">
            <span className="text-xs font-bold uppercase text-text tracking-wider">
              Total a Pagar
            </span>
            <span className="font-titulos font-bold text-2xl text-brand-600 dark:text-brand-300 tracking-tight tabular-nums">
              {formatoCOP(totales.total)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={onIniciarCobro}
          disabled={!listoParaCobrar}
          className={`w-full min-h-12 pointer-coarse:min-h-12! py-3 px-4 rounded-xl text-sm font-bold tracking-wide flex items-center justify-center gap-2 transition-all ${
            !listoParaCobrar
              ? 'superficie-control text-text-muted cursor-not-allowed'
              : 'btn-3d btn-3d-panel cursor-pointer'
          }`}
        >
          <CreditCard className="w-4 h-4 shrink-0" />
          <span>
            {!tieneTurnoAbierto
              ? 'Abre turno para cobrar'
              : !cliente
                ? 'Selecciona un cliente'
                : 'Cobrar orden (F4)'}
          </span>
        </button>
      </div>
    </aside>
  );
}
