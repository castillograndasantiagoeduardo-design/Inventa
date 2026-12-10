'use client';

/**
 * PosHistorialDrawer.tsx — Cajón lateral con el historial de facturas emitidas por el cajero.
 */

import React, { useState, useEffect, useCallback } from 'react';
import { ReceiptText, Printer, AlertTriangle, RefreshCw } from 'lucide-react';
import { posService } from '../api/pos.service';
import type { FacturaDto } from '../types/pos.types';
import { formatoCOP } from '../lib/pos.format';
import { extraerMensajeError } from '../lib/pos.errors';
import { PosDrawerShell } from './PosDrawerShell';
import { PosEstadoVacio } from './PosEstadoVacio';

interface PosHistorialDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  sucursalId: number;
  onVerTicket: (factura: FacturaDto) => void;
}

export function PosHistorialDrawer({
  isOpen,
  onClose,
  sucursalId,
  onVerTicket,
}: PosHistorialDrawerProps) {
  const [facturas, setFacturas] = useState<FacturaDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const cargarFacturas = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const lista = await posService.listarFacturas({ sucursalId, limite: 30 });
      setFacturas(lista);
    } catch (err: unknown) {
      setError(extraerMensajeError(err, 'Error al cargar el historial de ventas.'));
    } finally {
      setIsLoading(false);
    }
  }, [sucursalId]);

  useEffect(() => {
    if (isOpen && sucursalId) {
      void cargarFacturas();
    }
  }, [isOpen, sucursalId, cargarFacturas]);

  return (
    <PosDrawerShell
      isOpen={isOpen}
      onClose={onClose}
      titulo="Historial de Comprobantes"
      subtitulo="Últimas 30 facturas emitidas en esta sede"
      iconeSlot={<ReceiptText className="w-5 h-5" />}
      headerRight={
        <button
          type="button"
          onClick={() => void cargarFacturas()}
          disabled={isLoading}
          title="Actualizar listado"
          aria-label="Actualizar historial de comprobantes"
          className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 rounded-lg superficie-control text-text-muted hover:text-text flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
        </button>
      }
    >
      <div className="space-y-2.5">
        {error && (
          <div className="p-3 rounded-xl bg-red-500/12 border border-red-500/30 text-red-600 dark:text-red-300 text-xs flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span className="truncate">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void cargarFacturas()}
              className="text-[11px] font-semibold underline shrink-0 cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={idx}
                className="vidrio rounded-xl p-3.5 animate-pulse space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <div className="h-3.5 w-24 rounded bg-brand-500/15" />
                  <div className="h-3.5 w-16 rounded bg-brand-500/10" />
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-border">
                  <div className="h-4 w-28 rounded bg-brand-500/15" />
                  <div className="h-7 w-24 rounded-lg bg-brand-500/10" />
                </div>
              </div>
            ))}
          </div>
        ) : facturas.length === 0 ? (
          <PosEstadoVacio
            icono={<ReceiptText className="w-5 h-5" />}
            titulo="No hay facturas registradas aún"
            descripcion="Los comprobantes que emitas en este turno aparecerán aquí para consulta o reimpresión."
          />
        ) : (
          facturas.map((fac) => (
            <div
              key={fac.id}
              className="vidrio rounded-xl p-3.5 transition-all hover:border-brand-500/35"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs font-bold text-brand-600 dark:text-brand-300 font-mono">
                  #FAC-{String(fac.consecutivo).padStart(5, '0')}
                </span>
                <span
                  className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${
                    fac.estado === 'emitida'
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                      : 'bg-red-500/15 text-red-600 dark:text-red-300 border border-red-500/30'
                  }`}
                >
                  {fac.estado}
                </span>
              </div>

              <div className="text-[11px] text-text-muted flex items-center justify-between mb-2.5">
                <span>
                  {fac.fecha
                    ? new Date(fac.fecha).toLocaleTimeString('es-CO', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : 'Hoy'}
                </span>
                <span>{fac.items.length} ítem(s)</span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border">
                <span className="font-titulos font-bold text-base text-text tracking-tight tabular-nums">
                  {formatoCOP(fac.total)}
                </span>
                <button
                  type="button"
                  onClick={() => onVerTicket(fac)}
                  className="px-2.5 py-1.5 rounded-lg superficie-control hover:border-brand-500/35 text-[11px] font-medium text-text inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5 text-brand-500" />
                  <span>Reimprimir</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </PosDrawerShell>
  );
}
