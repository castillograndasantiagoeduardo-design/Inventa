'use client';

/**
 * TransferResultCard.tsx — Tarjeta de confirmación tras completar una transferencia entre sucursales.
 *
 * Muestra el stock restante en origen, el stock resultante en destino y un enlace directo
 * al Kardex de movimientos filtrado por el producto transferido.
 */

import React from 'react';
import Link from 'next/link';
import { CheckCircle2, ArrowRight, ExternalLink, X } from 'lucide-react';
import { Tarjeta } from '../Tarjeta';
import { Insignia } from '../Insignia';
import type { ResultadoTransferenciaConContexto } from '../../hooks/useTransferenciaMercancia';

export interface TransferResultCardProps {
  resultado: ResultadoTransferenciaConContexto;
  sucursalOrigenNombre: string;
  onDismiss?: () => void;
}

const formateadorCantidad = new Intl.NumberFormat('es-CO');

export function TransferResultCard({
  resultado,
  sucursalOrigenNombre,
  onDismiss,
}: TransferResultCardProps) {
  const kardexHref = `/admin-sucursal/inventario/movimientos?productoId=${encodeURIComponent(
    resultado.productoId,
  )}`;

  return (
    <Tarjeta className="p-5 border border-emerald-500/35 bg-emerald-500/5">
      <div className="space-y-4">
        {/* Cabecera de confirmación */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-titulos font-semibold text-text">
                  Transferencia completada
                </h3>
                <Insignia variante="success" tamano="sm">
                  {formateadorCantidad.format(resultado.cantidad)} uds movidas
                </Insignia>
              </div>
              <p className="text-xs font-sans text-text-muted mt-0.5">{resultado.mensaje}</p>
            </div>
          </div>

          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Cerrar resumen de transferencia"
              className="w-8 h-8 rounded-lg superficie-control text-text-muted hover:text-text flex items-center justify-center cursor-pointer shrink-0 pointer-coarse:min-h-11 pointer-coarse:min-w-11"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Producto y ruta */}
        <div className="superficie-control rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="min-w-0">
            <span className="text-[11px] text-text-muted block">Producto transferido</span>
            <span className="font-semibold text-text">{resultado.productoNombre}</span>
            {resultado.productoSku && (
              <span className="ml-2 font-mono text-text-muted">({resultado.productoSku})</span>
            )}
          </div>

          <div className="flex items-center gap-2 text-text">
            <span className="font-medium">{sucursalOrigenNombre}</span>
            <ArrowRight className="w-3.5 h-3.5 text-brand-500 shrink-0" />
            <span className="font-semibold text-brand-600 dark:text-brand-300">
              {resultado.sucursalDestinoNombre}
            </span>
          </div>
        </div>

        {/* Saldos resultantes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="vidrio rounded-xl p-3.5 border border-border">
            <span className="text-[11px] text-text-muted block">
              Stock restante en origen ({sucursalOrigenNombre})
            </span>
            <span className="text-xl font-titulos font-semibold text-text tabular-nums mt-1 block">
              {formateadorCantidad.format(resultado.stockRestanteOrigen)} uds
            </span>
          </div>

          <div className="vidrio rounded-xl p-3.5 border border-emerald-500/30 bg-emerald-500/10">
            <span className="text-[11px] text-emerald-700 dark:text-emerald-300 block">
              Stock resultante en destino ({resultado.sucursalDestinoNombre})
            </span>
            <span className="text-xl font-titulos font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums mt-1 block">
              {formateadorCantidad.format(resultado.stockResultanteDestino)} uds
            </span>
          </div>
        </div>

        {resultado.motivo && (
          <p className="text-xs text-text-muted">
            <span className="font-medium text-text">Motivo registrado:</span> {resultado.motivo}
          </p>
        )}

        {/* Enlace al Kardex de movimientos */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
          <span className="text-[11px] font-mono text-text-muted">
            Salida: {resultado.movimientoSalidaId.slice(0, 8)} · Entrada:{' '}
            {resultado.movimientoEntradaId.slice(0, 8)}
          </span>
          <Link
            href={kardexHref}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl superficie-control hover:border-brand-500/40 text-xs font-semibold text-brand-600 dark:text-brand-300 transition-colors pointer-coarse:min-h-11"
          >
            <span>Ver en Kardex de movimientos</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </Tarjeta>
  );
}
