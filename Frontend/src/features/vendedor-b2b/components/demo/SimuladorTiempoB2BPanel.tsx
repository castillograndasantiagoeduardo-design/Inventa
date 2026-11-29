'use client';

/**
 * SimuladorTiempoB2BPanel.tsx — Consola interactiva de demostración Sandbox B2B:
 * 1. "Simular paso del tiempo (+35 días)" sobre una factura a crédito para activar mora,
 *    intereses diarios solo sobre capital (sin anatocismo, tope 1.5 x IBC), bloqueo de cupo a $0
 *    y habilitación del Aviso Previo Ley 2157 (20 días calendario).
 * 2. "+5 días hábiles RADIAN" para disparar la Aceptación Tácita 034 tras el recibo 032.
 * 3. Barra ejecutiva de Edades de Cartera (Al día, 1-30d, 31-60d, 61-90d, +90d).
 */

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FastForward,
  FileWarning,
  Loader2,
  Lock,
  RotateCcw,
  Sparkles,
  Timer,
} from 'lucide-react';
import { Tarjeta } from '@/components/Tarjeta';
import { Insignia } from '@/components/Insignia';
import { formatCOP } from '@/lib/format/moneda';
import { ApiError } from '@/lib/api';
import { carterasService } from '../../api';
import type {
  AvisoPrevioLey2157Dto,
  CreditoB2BDto,
  EdadesCarteraResumenDto,
  ResultadoSimulacionTiempoB2BDto,
} from '../../types';
import { ModalVidrio } from '../shared/ModalVidrio';

export interface EdadesCarteraBarProps {
  edades?: EdadesCarteraResumenDto | null;
  interesesMoraTotales?: number;
}

export function EdadesCarteraBar({
  edades,
  interesesMoraTotales = 0,
}: EdadesCarteraBarProps) {
  if (!edades) return null;

  const tramos = [
    { key: 'al_dia', label: 'Al día (Vigente)', valor: edades.alDia, color: 'text-green-500 border-green-500/30 bg-green-500/8' },
    { key: '0_30', label: '1 - 30 días mora', valor: edades.de0a30, color: 'text-amber-500 border-amber-500/30 bg-amber-500/8' },
    { key: '31_60', label: '31 - 60 días mora', valor: edades.de31a60, color: 'text-orange-500 border-orange-500/35 bg-orange-500/10' },
    { key: '61_90', label: '61 - 90 días mora', valor: edades.de61a90, color: 'text-red-500 border-red-500/35 bg-red-500/10' },
    { key: 'mas_90', label: '+90 días (Jurídico)', valor: edades.mas90, color: 'text-rose-500 border-rose-500/40 bg-rose-500/12' },
  ];

  return (
    <Tarjeta
      titulo="Clasificación de Cartera por Edades y Liquidación Legal de Mora"
      subtitulo="Intereses calculados exclusivamente sobre capital insoluto (prohibido anatocismo / IVA) · Tope Usura 1.5 × IBC (29.25% E.A.)"
      accion={
        interesesMoraTotales > 0 ? (
          <Insignia variante="danger" conPunto>
            Interés mora causado (solo capital): {formatCOP(interesesMoraTotales)}
          </Insignia>
        ) : (
          <Insignia variante="success" conPunto>
            0 intereses moratorios activos
          </Insignia>
        )
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
        {tramos.map((t) => (
          <div key={t.key} className={`p-3 rounded-xl border ${t.color}`}>
            <span className="text-[11px] font-medium block opacity-90">{t.label}</span>
            <strong className="mt-1 block text-sm sm:text-base font-titulos font-semibold tabular-nums">
              {formatCOP(t.valor)}
            </strong>
          </div>
        ))}
      </div>
    </Tarjeta>
  );
}

export interface SimuladorTiempoB2BPanelProps {
  creditos: CreditoB2BDto[];
  onSimulacionAplicada?: () => void;
}

export function SimuladorTiempoB2BPanel({
  creditos,
  onSimulacionAplicada,
}: SimuladorTiempoB2BPanelProps) {
  const creditosActivos = creditos.filter((c) => c.estado !== 'pagado' && c.saldo > 0);
  const [creditoSelId, setCreditoSelId] = useState<string>('');
  const [ejecutando, setEjecutando] = useState<string | null>(null);
  const [ultimoResultado, setUltimoResultado] = useState<ResultadoSimulacionTiempoB2BDto | null>(
    null,
  );
  const [avisoLey2157, setAvisoLey2157] = useState<AvisoPrevioLey2157Dto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (creditosActivos.length === 0) {
      setCreditoSelId('');
      return;
    }
    if (!creditoSelId || !creditosActivos.some((c) => c.id === creditoSelId)) {
      setCreditoSelId(creditosActivos[0].id);
    }
  }, [creditosActivos, creditoSelId]);

  const creditoActual = creditosActivos.find((c) => c.id === creditoSelId) ?? null;

  const ejecutarModo = async (
    modo: 'avanzar_mora_35d' | 'avanzar_radian_5d' | 'restaurar',
  ) => {
    if (!creditoActual) return;
    setEjecutando(modo);
    setErrorMsg(null);
    try {
      const res = await carterasService.simularPasoTiempoCredito(creditoActual.id, { modo });
      setUltimoResultado(res);
      onSimulacionAplicada?.();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'No se pudo ejecutar la simulación de tiempo.',
      );
    } finally {
      setEjecutando(null);
    }
  };

  const handleEmitirAvisoLey2157 = async () => {
    if (!creditoActual) return;
    setEjecutando('ley2157');
    setErrorMsg(null);
    try {
      const aviso = await carterasService.enviarAvisoLey2157(creditoActual.id);
      setAvisoLey2157(aviso);
      onSimulacionAplicada?.();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'No fue posible emitir el aviso previo Ley 2157.',
      );
    } finally {
      setEjecutando(null);
    }
  };

  return (
    <>
      <div className="vidrio p-4 sm:p-5 rounded-2xl border border-brand-500/35 space-y-3.5 text-xs font-sans">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="p-2 rounded-xl bg-brand-500/15 text-brand-500 shrink-0">
              <Timer className="w-4 h-4" />
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-titulos font-semibold text-sm text-text">
                  Laboratorio Interactivo Sandbox — Simulador de Paso del Tiempo B2B
                </h3>
                <Insignia variante="brand" tamano="sm" icono={<Sparkles className="w-3 h-3" />}>
                  Demo en Vivo
                </Insignia>
              </div>
              <p className="text-[11px] text-text-muted">
                Adelanta el reloj sobre una obligación a crédito para demostrar en vivo mora, interés sin anatocismo, bloqueo de cupo a $0 y alerta Ley 2157.
              </p>
            </div>
          </div>
        </div>

        {creditosActivos.length === 0 ? (
          <div className="p-3 rounded-xl superficie-control text-text-muted text-[11px]">
            Emite primero una factura B2B a <strong className="text-text">Crédito corporativo</strong> para habilitar los controles del simulador sobre esa obligación.
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
              <select
                value={creditoSelId}
                onChange={(e) => setCreditoSelId(e.target.value)}
                className="flex-1 superficie-control rounded-xl px-3 py-2 text-xs text-text font-mono focus:outline-none cursor-pointer"
              >
                {creditosActivos.map((c) => (
                  <option key={c.id} value={c.id} className="bg-bg text-text">
                    FAC-{String(c.facturaConsecutivo).padStart(4, '0')} · {c.clienteNombre} · Saldo:{' '}
                    {formatCOP(c.saldo)} · Capital: {formatCOP(c.saldoCapital ?? c.saldo)} ·{' '}
                    {c.diasMora > 0 ? `EN MORA (${c.diasMora}d)` : 'AL DÍA'}
                    {(c.diasSimuladosOffset ?? 0) > 0 ? ` [+${c.diasSimuladosOffset}d sim]` : ''}
                  </option>
                ))}
              </select>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={Boolean(ejecutando)}
                  onClick={() => void ejecutarModo('avanzar_mora_35d')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-b from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700 text-white font-semibold text-xs shadow-sm cursor-pointer disabled:opacity-50"
                >
                  {ejecutando === 'avanzar_mora_35d' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FastForward className="w-3.5 h-3.5" />
                  )}
                  <span>Simular paso del tiempo (+35 días)</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(ejecutando)}
                  onClick={() => void ejecutarModo('avanzar_radian_5d')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl superficie-control hover:border-brand-400/40 text-brand-500 font-medium text-xs cursor-pointer disabled:opacity-50"
                >
                  {ejecutando === 'avanzar_radian_5d' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FastForward className="w-3.5 h-3.5" />
                  )}
                  <span>+5d hábiles RADIAN (034 Tácita)</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(ejecutando) || (creditoActual?.diasMora ?? 0) <= 0}
                  onClick={() => void handleEmitirAvisoLey2157()}
                  title={
                    (creditoActual?.diasMora ?? 0) > 0
                      ? 'Generar comunicación previa de 20 días calendario antes de reporte negativo'
                      : 'Simula primero la entrada en mora (+35 días) para emitir el aviso Ley 2157'
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/35 text-red-600 dark:text-red-300 font-medium text-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  {ejecutando === 'ley2157' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <FileWarning className="w-3.5 h-3.5" />
                  )}
                  <span>Aviso Previo Ley 2157 (20d)</span>
                </button>

                <button
                  type="button"
                  disabled={Boolean(ejecutando)}
                  onClick={() => void ejecutarModo('restaurar')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl superficie-control text-text-muted hover:text-text font-medium text-xs cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Restaurar hoy</span>
                </button>
              </div>
            </div>

            {creditoActual && creditoActual.diasMora > 0 && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px]">
                <div>
                  <span className="text-text-muted block">Estado / Edad Mora</span>
                  <strong className="text-red-500 font-semibold">
                    {creditoActual.diasMora} días ({creditoActual.edadCartera ?? 'en_mora'})
                  </strong>
                </div>
                <div>
                  <span className="text-text-muted block">Base Capital Puro (Sin IVA)</span>
                  <strong className="font-mono text-text tabular-nums">
                    {formatCOP(creditoActual.saldoCapital ?? creditoActual.saldo)}
                  </strong>
                </div>
                <div>
                  <span className="text-text-muted block">Interés Mora Causado</span>
                  <strong className="font-mono text-amber-500 tabular-nums">
                    {formatCOP(creditoActual.interesesMoraCausados ?? 0)}
                  </strong>
                </div>
                <div>
                  <span className="text-text-muted block">Tasa Usura Aplicada</span>
                  <strong className="font-mono text-text tabular-nums">
                    {creditoActual.tasaUsuraEa ?? 29.25}% E.A.
                  </strong>
                </div>
                <div>
                  <span className="text-text-muted block">Cupo Operativo Cliente</span>
                  <strong className="text-red-500 font-semibold inline-flex items-center gap-1">
                    <Lock className="w-3 h-3" /> $0 (Bloqueado Día +1)
                  </strong>
                </div>
              </div>
            )}
          </div>
        )}

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {ultimoResultado && (
          <div className="p-3 rounded-xl bg-brand-500/10 border border-brand-500/30 text-text flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-brand-500 shrink-0 mt-0.5" />
            <span className="text-[11px] leading-relaxed">{ultimoResultado.resumenDemo}</span>
          </div>
        )}
      </div>

      {/* Modal de Comunicación Previa Ley 2157 de 2021 ("Borregón y Cuenta Nueva" — 20 días calendario) */}
      <ModalVidrio
        open={Boolean(avisoLey2157)}
        onClose={() => setAvisoLey2157(null)}
        title="Comunicación Previa al Reporte Negativo — Ley 2157 de 2021 (Habeas Data)"
        description={
          avisoLey2157
            ? `${avisoLey2157.clienteNombre} · FAC-${String(avisoLey2157.facturaConsecutivo).padStart(4, '0')}`
            : ''
        }
        size="xl"
      >
        {avisoLey2157 && (
          <div className="space-y-4 text-xs font-sans">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl superficie-control">
                <span className="text-text-muted block text-[11px]">Días en mora actual</span>
                <strong className="text-sm font-mono text-red-500">{avisoLey2157.diasMora} días</strong>
              </div>
              <div className="p-3 rounded-xl superficie-control">
                <span className="text-text-muted block text-[11px]">Plazo legal de gracia</span>
                <strong className="text-sm font-mono text-amber-500">
                  {avisoLey2157.diasCalendarioRestantes} días calendario restantes
                </strong>
              </div>
              <div className="p-3 rounded-xl superficie-control">
                <span className="text-text-muted block text-[11px]">Habilitación reporte centrales</span>
                <strong className="text-sm font-mono text-text">
                  {new Date(avisoLey2157.fechaHabilitacionReporteCentrales).toLocaleDateString('es-CO')}
                </strong>
              </div>
            </div>

            <div className="p-4 rounded-xl bg-bg/70 border border-border font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-text">
              {avisoLey2157.textoLegalNotificacion}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setAvisoLey2157(null)}
                className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-medium cursor-pointer"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </ModalVidrio>
    </>
  );
}
