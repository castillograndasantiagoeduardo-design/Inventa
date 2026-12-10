'use client';

/**
 * PosCarritoMovil.tsx — Presentación responsive del carrito del POS.
 *
 * - `PosContenedorCarrito`: desde `md` es la columna lateral del carrito (en flujo normal);
 *   por debajo de `md` se convierte en hoja inferior modal (foco atrapado, Esc para cerrar)
 *   que solo se muestra cuando `abierto` es true.
 * - `PosBarraCarritoMovil`: barra fija inferior (< md) con resumen "Carrito (n) · total"
 *   y acceso directo a cobrar.
 */

import React, { useId } from 'react';
import { ChevronUp, CreditCard, ShoppingCart, X } from 'lucide-react';
import { useCajonAccesible } from '@/hooks/useCajonAccesible';
import { formatoCOP } from '../lib/pos.format';

interface PosContenedorCarritoProps {
  abierto: boolean;
  onCerrar: () => void;
  children: React.ReactNode;
}

export function PosContenedorCarrito({ abierto, onCerrar, children }: PosContenedorCarritoProps) {
  const tituloId = useId();
  const ref = useCajonAccesible<HTMLDivElement>(abierto, onCerrar, { cerrarSiCoincide: '(min-width: 768px)' });

  return (
    <>
      {abierto && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm md:hidden"
          aria-hidden="true"
          onClick={onCerrar}
        />
      )}
      <div
        ref={ref}
        role={abierto ? 'dialog' : undefined}
        aria-modal={abierto ? true : undefined}
        aria-labelledby={abierto ? tituloId : undefined}
        tabIndex={abierto ? -1 : undefined}
        className={`${
          abierto
            ? 'fixed inset-x-0 bottom-0 z-40 h-[88dvh] flex flex-col gap-2 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] outline-none'
            : 'hidden'
        } md:static md:z-auto md:h-auto md:flex md:flex-col md:p-0 md:shrink-0`}
      >
        {abierto && (
          <div className="flex items-center justify-between gap-2 px-2 md:hidden">
            <span id={tituloId} className="font-titulos text-sm font-semibold text-text">
              Orden actual
            </span>
            <button
              type="button"
              onClick={onCerrar}
              aria-label="Cerrar carrito"
              className="min-h-11 min-w-11 rounded-xl superficie-control text-text-muted hover:text-text inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {children}
      </div>
    </>
  );
}

interface PosBarraCarritoMovilProps {
  cantidadArticulos: number;
  total: number;
  tieneItems: boolean;
  onAbrirCarrito: () => void;
  onCobrar: () => void;
}

export function PosBarraCarritoMovil({
  cantidadArticulos,
  total,
  tieneItems,
  onAbrirCarrito,
  onCobrar,
}: PosBarraCarritoMovilProps) {
  return (
    <div className="md:hidden relative z-20 vidrio-fuerte border-t border-border px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center gap-2 select-none">
      <button
        type="button"
        onClick={onAbrirCarrito}
        aria-haspopup="dialog"
        className="flex-1 min-w-0 min-h-12 px-3 rounded-xl superficie-control flex items-center gap-2.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
      >
        <ShoppingCart className="w-4 h-4 text-brand-500 shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] text-text-muted">Carrito ({cantidadArticulos})</span>
          <span className="block font-titulos font-semibold text-base text-text tabular-nums truncate">
            {formatoCOP(total)}
          </span>
        </span>
        <ChevronUp className="w-4 h-4 text-text-muted shrink-0" />
      </button>
      <button
        type="button"
        onClick={onCobrar}
        disabled={!tieneItems}
        className={`min-h-12! px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0 transition-all ${
          tieneItems ? 'btn-3d btn-3d-panel cursor-pointer' : 'superficie-control text-text-muted cursor-not-allowed'
        }`}
      >
        <CreditCard className="w-4 h-4" />
        <span>Cobrar</span>
      </button>
    </div>
  );
}
