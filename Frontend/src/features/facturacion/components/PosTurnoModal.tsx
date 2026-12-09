'use client';

/**
 * PosTurnoModal.tsx — Modal para Apertura y Cierre (Arqueo) del Turno de Caja en POS.
 */

import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  Lock,
  Building2,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { Button3D } from '@/components/ui/Button3D';
import type { TurnoCajaDto } from '../types/pos.types';
import { MONTOS_RAPIDOS_APERTURA } from '../lib/pos.constants';
import { formatoCOP } from '../lib/pos.format';
import { PosModalShell } from './PosModalShell';
import { PosCampo } from './PosCampo';

interface PosTurnoModalProps {
  isOpen: boolean;
  onClose: () => void;
  turnoActivo: TurnoCajaDto | null;
  sucursalNombre: string;
  ventasEfectivo: number;
  ventasOtros: number;
  cantidadFacturas: number;
  efectivoEsperado: number;
  isSubmitting: boolean;
  error: string | null;
  onAbrirTurno: (fondoInicial: number) => Promise<TurnoCajaDto>;
  onCerrarTurno: (fondoFinal: number) => Promise<TurnoCajaDto>;
  esObligatorioAbrir?: boolean;
}

export function PosTurnoModal({
  isOpen,
  onClose,
  turnoActivo,
  sucursalNombre,
  ventasEfectivo,
  ventasOtros,
  cantidadFacturas,
  efectivoEsperado,
  isSubmitting,
  error,
  onAbrirTurno,
  onCerrarTurno,
  esObligatorioAbrir = false,
}: PosTurnoModalProps) {
  const [montoInput, setMontoInput] = useState<string>('100000');
  const [resumenCierre, setResumenCierre] = useState<TurnoCajaDto | null>(null);

  const esModoApertura = !turnoActivo;

  useEffect(() => {
    if (isOpen) {
      setResumenCierre(null);
      if (esModoApertura) {
        setMontoInput('100000');
      } else {
        setMontoInput(String(efectivoEsperado));
      }
    }
  }, [isOpen, esModoApertura, efectivoEsperado]);

  const handleAbrir = async (e: React.FormEvent) => {
    e.preventDefault();
    const valor = parseFloat(montoInput) || 0;
    try {
      await onAbrirTurno(valor);
      onClose();
    } catch {
      // El hook usePosTurno ya normaliza y almacena el mensaje de error
    }
  };

  const handleCerrar = async (e: React.FormEvent) => {
    e.preventDefault();
    const valor = parseFloat(montoInput) || 0;
    try {
      const resultado = await onCerrarTurno(valor);
      setResumenCierre(resultado);
    } catch {
      // El hook usePosTurno ya normaliza y almacena el mensaje de error
    }
  };

  const valorNumerico = parseFloat(montoInput) || 0;
  const diferenciaArqueo = valorNumerico - efectivoEsperado;

  if (resumenCierre) {
    const diferenciaFinal = (resumenCierre.fondoFinal ?? 0) - efectivoEsperado;
    return (
      <PosModalShell
        isOpen={isOpen}
        onClose={() => {
          setResumenCierre(null);
          onClose();
        }}
        maxWidthClass="max-w-md"
        titulo="Turno Cerrado con Éxito"
        subtitulo={`Arqueo registrado en ${sucursalNombre} · ${cantidadFacturas} factura(s)`}
        iconeSlot={<CheckCircle2 className="w-5 h-5" />}
        footer={
          <button
            type="button"
            onClick={() => {
              setResumenCierre(null);
              onClose();
            }}
            className="btn-3d btn-3d-panel w-full py-2.5 px-4 text-xs font-semibold cursor-pointer"
          >
            Finalizar y Continuar
          </button>
        }
      >
        <div className="space-y-4">
          <div className="vidrio rounded-xl p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-text-muted">Fondo Inicial:</span>
              <span className="font-mono font-semibold text-text tabular-nums">
                {formatoCOP(resumenCierre.fondoInicial)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-muted">Ventas en Efectivo:</span>
              <span className="font-mono font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                +{formatoCOP(ventasEfectivo)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-text-muted">Efectivo Esperado:</span>
              <span className="font-mono font-semibold text-text tabular-nums">
                {formatoCOP(efectivoEsperado)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2.5 border-t border-border">
              <span className="font-semibold text-text">Fondo Final Declarado:</span>
              <span className="font-titulos font-bold text-base text-brand-600 dark:text-brand-300 tabular-nums">
                {formatoCOP(resumenCierre.fondoFinal ?? 0)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-border">
              <span className="text-text-muted">Diferencia de Arqueo:</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  diferenciaFinal === 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : diferenciaFinal > 0
                      ? 'text-brand-600 dark:text-brand-300'
                      : 'text-red-600 dark:text-red-400'
                }`}
              >
                {diferenciaFinal === 0
                  ? 'Caja cuadrada ($ 0)'
                  : diferenciaFinal > 0
                    ? `Sobrante +${formatoCOP(diferenciaFinal)}`
                    : `Faltante -${formatoCOP(Math.abs(diferenciaFinal))}`}
              </span>
            </div>
          </div>
        </div>
      </PosModalShell>
    );
  }

  return (
    <PosModalShell
      isOpen={isOpen}
      onClose={onClose}
      bloqueado={isSubmitting || esObligatorioAbrir}
      maxWidthClass="max-w-md"
      titulo={esModoApertura ? 'Apertura de Turno de Caja' : 'Cierre y Arqueo de Turno'}
      subtitulo={
        esModoApertura
          ? 'Registra la base de efectivo inicial para habilitar la facturación'
          : 'Verifica el efectivo físico en gaveta antes de cerrar tu sesión'
      }
      iconeSlot={
        esModoApertura ? <KeyRound className="w-5 h-5" /> : <Lock className="w-5 h-5" />
      }
      headerRight={
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg superficie-control text-[11px] font-medium text-text-muted">
          <Building2 className="w-3.5 h-3.5 text-brand-500" />
          <span className="truncate max-w-[110px]">{sucursalNombre}</span>
        </span>
      }
      footer={
        esModoApertura ? (
          <>
            {!esObligatorioAbrir && (
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="btn-3d btn-3d-neutro px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
              >
                Cancelar
              </button>
            )}
            <button
              type="submit"
              form="pos-turno-apertura-form"
              disabled={isSubmitting}
              className="btn-3d btn-3d-panel px-5 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <span>{isSubmitting ? 'Abriendo Turno...' : 'Abrir Turno de Caja'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="btn-3d btn-3d-neutro px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
            >
              Cancelar
            </button>
            <Button3D
              type="submit"
              form="pos-turno-cierre-form"
              variant="danger"
              size="panel"
              disabled={isSubmitting}
              className="text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{isSubmitting ? 'Cerrando Turno...' : 'Confirmar Arqueo y Cerrar'}</span>
            </Button3D>
          </>
        )
      }
    >
      {error && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/12 border border-red-500/30 text-red-600 dark:text-red-300 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {esModoApertura ? (
        <form id="pos-turno-apertura-form" onSubmit={handleAbrir} className="space-y-4">
          <PosCampo
            etiqueta="Fondo Inicial / Base de Caja (COP)"
            htmlFor="pos-fondo-inicial"
            requerido
            ayuda="Efectivo disponible en gaveta para dar cambio al iniciar la jornada."
          >
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted font-semibold text-base pointer-events-none">
                $
              </span>
              <input
                id="pos-fondo-inicial"
                type="number"
                min={0}
                step={1000}
                value={montoInput}
                onChange={(e) => setMontoInput(e.target.value)}
                required
                autoFocus
                className="panel-input pl-9 pr-4 py-3 font-titulos text-2xl font-bold tracking-tight tabular-nums text-text"
              />
            </div>
          </PosCampo>

          <div className="space-y-1.5">
            <span className="block text-[10px] font-semibold uppercase tracking-wider text-text-muted">
              Montos Rápidos de Apertura
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {MONTOS_RAPIDOS_APERTURA.map((val) => {
                const activo = valorNumerico === val;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setMontoInput(String(val))}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold tabular-nums transition-all cursor-pointer ${
                      activo
                        ? 'bg-brand-500/15 border border-brand-500/35 text-brand-600 dark:text-brand-300'
                        : 'superficie-control text-text-muted hover:text-text'
                    }`}
                  >
                    {formatoCOP(val)}
                  </button>
                );
              })}
            </div>
          </div>
        </form>
      ) : (
        <form id="pos-turno-cierre-form" onSubmit={handleCerrar} className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            <div className="vidrio rounded-xl p-3">
              <span className="text-[10px] uppercase tracking-wider text-text-muted block">
                Base Inicial
              </span>
              <span className="text-sm font-bold text-text font-mono tabular-nums mt-0.5 block">
                {formatoCOP(turnoActivo?.fondoInicial ?? 0)}
              </span>
            </div>
            <div className="vidrio rounded-xl p-3">
              <span className="text-[10px] uppercase tracking-wider text-text-muted block">
                Ventas Efectivo ({cantidadFacturas})
              </span>
              <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 font-mono tabular-nums mt-0.5 block">
                +{formatoCOP(ventasEfectivo)}
              </span>
            </div>
            <div className="vidrio rounded-xl p-3">
              <span className="text-[10px] uppercase tracking-wider text-text-muted block">
                Otras Formas Pago
              </span>
              <span className="text-sm font-bold text-text font-mono tabular-nums mt-0.5 block">
                {formatoCOP(ventasOtros)}
              </span>
            </div>
            <div className="vidrio rounded-xl p-3 border border-brand-500/30 bg-brand-500/10">
              <span className="text-[10px] uppercase tracking-wider text-brand-600 dark:text-brand-300 font-semibold block">
                Efectivo Esperado
              </span>
              <span className="text-sm font-bold text-brand-600 dark:text-brand-300 font-mono tabular-nums mt-0.5 block">
                {formatoCOP(efectivoEsperado)}
              </span>
            </div>
          </div>

          <PosCampo
            etiqueta="Efectivo Físico Contado en Caja (COP)"
            htmlFor="pos-fondo-final"
            requerido
            accionDerecha={
              <button
                type="button"
                onClick={() => setMontoInput(String(efectivoEsperado))}
                className="text-[11px] font-semibold text-brand-600 dark:text-brand-300 hover:underline cursor-pointer"
              >
                Usar monto esperado
              </button>
            }
          >
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted font-semibold text-base pointer-events-none">
                $
              </span>
              <input
                id="pos-fondo-final"
                type="number"
                min={0}
                step={500}
                value={montoInput}
                onChange={(e) => setMontoInput(e.target.value)}
                required
                autoFocus
                className="panel-input pl-9 pr-4 py-3 font-titulos text-2xl font-bold tracking-tight tabular-nums text-text"
              />
            </div>
          </PosCampo>

          {/* Indicador semántico en vivo de diferencia de arqueo */}
          <div
            className={`p-3 rounded-xl border flex items-center justify-between gap-2 text-xs ${
              diferenciaArqueo === 0
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-300'
                : diferenciaArqueo > 0
                  ? 'bg-brand-500/10 border-brand-500/30 text-brand-600 dark:text-brand-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300'
            }`}
          >
            <div className="flex items-center gap-2">
              {diferenciaArqueo === 0 ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              <div>
                <span className="font-semibold block">
                  {diferenciaArqueo === 0
                    ? 'Caja cuadrada'
                    : diferenciaArqueo > 0
                      ? 'Sobrante en caja'
                      : 'Faltante en caja'}
                </span>
                <span className="text-[11px] opacity-85">
                  {diferenciaArqueo === 0
                    ? 'El conteo físico coincide exactamente con el esperado'
                    : diferenciaArqueo > 0
                      ? 'El efectivo contado supera el saldo esperado del turno'
                      : 'Verifica billetes y monedas antes de confirmar el cierre'}
                </span>
              </div>
            </div>
            <span className="font-titulos font-bold text-sm tabular-nums shrink-0">
              {diferenciaArqueo > 0 ? '+' : diferenciaArqueo < 0 ? '-' : ''}
              {formatoCOP(Math.abs(diferenciaArqueo))}
            </span>
          </div>
        </form>
      )}
    </PosModalShell>
  );
}
