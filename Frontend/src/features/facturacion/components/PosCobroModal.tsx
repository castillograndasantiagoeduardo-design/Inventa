'use client';

/**
 * PosCobroModal.tsx — Pasarela de liquidación y cobro de la terminal POS.
 */

import React from 'react';
import {
  Banknote,
  CreditCard,
  Smartphone,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import type { MedioPago } from '../types/pos.types';
import { DENOMINACIONES_EFECTIVO } from '../lib/pos.constants';
import { formatoCOP } from '../lib/pos.format';
import { PosModalShell } from './PosModalShell';
import { PosCampo } from './PosCampo';

interface PosCobroModalProps {
  isOpen: boolean;
  onClose: () => void;
  totalVenta: number;
  medioPago: MedioPago;
  onCambiarMedioPago: (medio: MedioPago) => void;
  montoEfectivoRecibido: number;
  onCambiarMontoEfectivo: (monto: number) => void;
  onAgregarDenominacion: (monto: number) => void;
  referenciaTarjeta: string;
  onCambiarReferenciaTarjeta: (ref: string) => void;
  referenciaTransferencia: string;
  onCambiarReferenciaTransferencia: (ref: string) => void;
  cambioDevuelta: number;
  faltanteEfectivo?: number;
  esPagoValido: boolean;
  isEmitiendo: boolean;
  errorEmision: string | null;
  onConfirmarCobro: () => void;
}

const MEDIOS_PAGO: ReadonlyArray<{
  id: MedioPago;
  etiqueta: string;
  /** Etiqueta abreviada para pantallas angostas (< sm). */
  etiquetaCorta?: string;
  icono: React.ReactNode;
}> = [
  { id: 'efectivo', etiqueta: 'Efectivo', icono: <Banknote className="w-5 h-5" /> },
  { id: 'tarjeta', etiqueta: 'Tarjeta', icono: <CreditCard className="w-5 h-5" /> },
  { id: 'transferencia', etiqueta: 'Transferencia', etiquetaCorta: 'Transf.', icono: <Smartphone className="w-5 h-5" /> },
];

export function PosCobroModal({
  isOpen,
  onClose,
  totalVenta,
  medioPago,
  onCambiarMedioPago,
  montoEfectivoRecibido,
  onCambiarMontoEfectivo,
  onAgregarDenominacion,
  referenciaTarjeta,
  onCambiarReferenciaTarjeta,
  referenciaTransferencia,
  onCambiarReferenciaTransferencia,
  cambioDevuelta,
  faltanteEfectivo,
  esPagoValido,
  isEmitiendo,
  errorEmision,
  onConfirmarCobro,
}: PosCobroModalProps) {
  const faltante =
    typeof faltanteEfectivo === 'number'
      ? faltanteEfectivo
      : Math.max(0, totalVenta - montoEfectivoRecibido);
  const montoCubierto = montoEfectivoRecibido >= totalVenta;

  return (
    <PosModalShell
      isOpen={isOpen}
      onClose={onClose}
      bloqueado={isEmitiendo}
      maxWidthClass="max-w-lg"
      titulo="Liquidación de Venta"
      subtitulo="Selecciona el medio de pago y verifica el monto"
      iconeSlot={<CreditCard className="w-5 h-5" />}
      headerRight={
        <div className="px-3 py-1.5 rounded-xl superficie-control text-right">
          <span className="text-[10px] text-text-muted uppercase tracking-wider block">
            Total a Cobrar
          </span>
          <span className="font-titulos font-bold text-lg text-brand-600 dark:text-brand-300 tracking-tight tabular-nums">
            {formatoCOP(totalVenta)}
          </span>
        </div>
      }
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isEmitiendo}
            className="btn-3d btn-3d-neutro px-4 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-40"
          >
            Cancelar (ESC)
          </button>
          <button
            type="button"
            onClick={onConfirmarCobro}
            disabled={!esPagoValido || isEmitiendo}
            className={`px-5 py-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-all ${
              !esPagoValido || isEmitiendo
                ? 'superficie-control text-text-muted cursor-not-allowed opacity-60'
                : 'btn-3d btn-3d-panel cursor-pointer'
            }`}
          >
            {isEmitiendo ? (
              <span>Emitiendo Factura...</span>
            ) : (
              <>
                <span>Emitir y Facturar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {errorEmision && (
          <div className="p-3 rounded-xl bg-red-500/12 border border-red-500/30 text-red-600 dark:text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorEmision}</span>
          </div>
        )}

        {/* Selector de Medios de Pago */}
        <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
          {MEDIOS_PAGO.map((m) => {
            const activo = medioPago === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onCambiarMedioPago(m.id)}
                aria-pressed={activo}
                className={`p-2.5 sm:p-3 min-w-0 min-h-11 rounded-xl flex flex-col items-center gap-1.5 cursor-pointer transition-all ${
                  activo
                    ? 'bg-brand-500/15 border border-brand-500/35 text-brand-600 dark:text-brand-300 shadow-sm'
                    : 'superficie-control text-text-muted hover:text-text'
                }`}
              >
                {m.icono}
                <span className="text-xs font-bold uppercase tracking-wide max-w-full truncate">
                  <span className="sm:hidden">{m.etiquetaCorta ?? m.etiqueta}</span>
                  <span className="hidden sm:inline">{m.etiqueta}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Sección específica de Efectivo */}
        {medioPago === 'efectivo' && (
          <div className="space-y-4">
            <PosCampo
              etiqueta="Monto Recibido del Cliente (COP)"
              htmlFor="pos-monto-efectivo"
              accionDerecha={
                <button
                  type="button"
                  onClick={() => onCambiarMontoEfectivo(totalVenta)}
                  className="text-[11px] font-semibold text-brand-600 dark:text-brand-300 hover:underline cursor-pointer"
                >
                  Monto exacto
                </button>
              }
            >
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted font-semibold text-base pointer-events-none">
                  $
                </span>
                <input
                  id="pos-monto-efectivo"
                  type="number"
                  min={0}
                  step={500}
                  value={montoEfectivoRecibido || ''}
                  onChange={(e) => onCambiarMontoEfectivo(parseFloat(e.target.value) || 0)}
                  placeholder="0"
                  autoFocus
                  className="panel-input pl-9 pr-4 py-3 font-titulos text-2xl font-bold tracking-tight tabular-nums text-text"
                />
              </div>
            </PosCampo>

            {/* Botones de billetes comunes */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {DENOMINACIONES_EFECTIVO.map((billete) => (
                <button
                  key={billete}
                  type="button"
                  onClick={() => onAgregarDenominacion(billete)}
                  className="py-1.5 px-2 rounded-xl superficie-control hover:border-brand-500/35 text-text-muted hover:text-brand-600 dark:hover:text-brand-300 text-[11px] font-semibold tabular-nums transition-colors cursor-pointer"
                >
                  +{formatoCOP(billete)}
                </button>
              ))}
            </div>

            {/* Caja de Devuelta / Cambio */}
            <div className="p-3.5 rounded-2xl vidrio flex items-center justify-between gap-3">
              <div>
                <span className="text-[11px] uppercase font-bold text-text-muted tracking-wider block">
                  Cambio / Devuelta a Entregar
                </span>
                <p className="text-xs text-text-muted mt-0.5 flex items-center gap-1">
                  {!montoCubierto ? (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      <span>Faltan {formatoCOP(faltante)}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      <span>Monto cubierto</span>
                    </>
                  )}
                </p>
              </div>
              <span
                className={`font-titulos font-bold text-2xl tracking-tight tabular-nums ${
                  montoCubierto
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {formatoCOP(cambioDevuelta)}
              </span>
            </div>
          </div>
        )}

        {/* Sección Tarjeta */}
        {medioPago === 'tarjeta' && (
          <PosCampo
            etiqueta="Código de Aprobación / Referencia POS (Opcional)"
            htmlFor="pos-ref-tarjeta"
          >
            <input
              id="pos-ref-tarjeta"
              type="text"
              value={referenciaTarjeta}
              onChange={(e) => onCambiarReferenciaTarjeta(e.target.value)}
              placeholder="Ej. VOUCHER-948271"
              className="panel-input text-xs"
            />
          </PosCampo>
        )}

        {/* Sección Transferencia */}
        {medioPago === 'transferencia' && (
          <PosCampo
            etiqueta="Referencia / Comprobante de Transferencia (Nequi, Daviplata, Bancolombia)"
            htmlFor="pos-ref-transferencia"
          >
            <input
              id="pos-ref-transferencia"
              type="text"
              value={referenciaTransferencia}
              onChange={(e) => onCambiarReferenciaTransferencia(e.target.value)}
              placeholder="Ej. M18920198"
              className="panel-input text-xs"
            />
          </PosCampo>
        )}
      </div>
    </PosModalShell>
  );
}
