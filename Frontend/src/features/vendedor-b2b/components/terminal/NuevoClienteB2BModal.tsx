'use client';

/**
 * NuevoClienteB2BModal.tsx — Registro de cliente corporativo B2B con validación
 * real del Dígito de Verificación (Módulo 11 DIAN), perfil fiscal RUT y simulación preliminar.
 */

import React, { useMemo } from 'react';
import { CheckCircle2, ShieldAlert, Sparkles } from 'lucide-react';
import { validarNitColombia } from '@inventa/contracts';
import { ModalVidrio } from '../shared/ModalVidrio';
import { Insignia } from '@/components/Insignia';
import type {
  ClienteDto,
  CrearClienteInput,
  EvaluacionCreditoB2BDto,
  PlazoCreditoDias,
  RegimenTributarioRut,
} from '../../types';

interface NuevoClienteB2BModalProps {
  isOpen: boolean;
  onClose: () => void;
  form: CrearClienteInput;
  setCampo: <K extends keyof CrearClienteInput>(campo: K, valor: CrearClienteInput[K]) => void;
  errores: Record<string, string>;
  errorGeneral: string | null;
  evaluacionCredito: EvaluacionCreditoB2BDto | null;
  isSimulandoCredito: boolean;
  isGuardando: boolean;
  onGuardar: (onSuccess: (nuevo: ClienteDto) => void) => void;
  onClienteCreado: (nuevo: ClienteDto) => void;
}

const PRESETS_DEMO_NIT = [
  {
    etiqueta: '900111111-1 · Triple A (890)',
    nit: '900111111-1',
    razonSocial: 'Grupo Industrial Triple A Colombia S.A.S.',
    granContribuyente: true,
    responsableIva: true,
    autorretenedor: false,
    regimen: 'ordinario' as RegimenTributarioRut,
    ica: 11.04,
  },
  {
    etiqueta: '900222222-2 · Riesgo Medio (640)',
    nit: '900222222-2',
    razonSocial: 'Comercializadora Andina del Centro Ltda.',
    granContribuyente: false,
    responsableIva: true,
    autorretenedor: false,
    regimen: 'ordinario' as RegimenTributarioRut,
    ica: 9.66,
  },
  {
    etiqueta: '900333333-3 · Reportado (380)',
    nit: '900333333-3',
    razonSocial: 'Inversiones del Sur en Reestructuración S.A.S.',
    granContribuyente: false,
    responsableIva: true,
    autorretenedor: false,
    regimen: 'simple' as RegimenTributarioRut,
    ica: 6.9,
  },
];

export function NuevoClienteB2BModal({
  isOpen,
  onClose,
  form,
  setCampo,
  errores,
  errorGeneral,
  evaluacionCredito,
  isSimulandoCredito,
  isGuardando,
  onGuardar,
  onClienteCreado,
}: NuevoClienteB2BModalProps) {
  const validacionNit = useMemo(() => {
    if (form.tipoDocumento !== 'NIT' && form.tipoDocumento !== 'RUT') return null;
    if (!form.numeroDocumento || form.numeroDocumento.trim().length < 5) return null;
    return validarNitColombia(form.numeroDocumento, {
      permitirFixturesSandbox: true,
      exigirGuionDv: true,
    });
  }, [form.tipoDocumento, form.numeroDocumento]);

  const aplicarPresetDemo = (preset: (typeof PRESETS_DEMO_NIT)[number]) => {
    setCampo('tipoDocumento', 'NIT');
    setCampo('numeroDocumento', preset.nit);
    setCampo('nombreRazonSocial', preset.razonSocial);
    setCampo('telefono', '6017458900');
    setCampo('email', 'tesoreria@corporativo-demo.co');
    setCampo('direccion', 'Av. El Dorado # 68C - 61 Oficina 504, Bogotá D.C.');
    setCampo('granContribuyente', preset.granContribuyente);
    setCampo('responsableIva', preset.responsableIva);
    setCampo('autorretenedor', preset.autorretenedor);
    setCampo('regimenTributario', preset.regimen);
    setCampo('tarifaIcaPorMil', preset.ica);
    setCampo('actividadCiiu', '4659');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onGuardar((nuevo) => onClienteCreado(nuevo));
  };

  return (
    <ModalVidrio
      open={isOpen}
      onClose={onClose}
      title="Maestro de Cliente Corporativo B2B y Perfil RUT"
      description="Validación real de NIT (Módulo 11 DIAN) y responsabilidades fiscales para cálculo de IVA y retenciones"
      size="2xl"
    >
      {errorGeneral && (
        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-xs font-sans">
          {errorGeneral}
        </div>
      )}

      {/* Barra rápida de NITs semilla para demostración en vivo */}
      <div className="mb-4 p-3 rounded-xl superficie-control border border-brand-500/25 space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-medium text-brand-500">
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Autocompletar NITs semilla (Sandbox Central de Riesgo):</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS_DEMO_NIT.map((p) => (
            <button
              key={p.nit}
              type="button"
              onClick={() => aplicarPresetDemo(p)}
              className="px-2.5 py-1 rounded-lg bg-bg/60 hover:bg-brand-500/15 border border-border hover:border-brand-400/40 text-[11px] font-mono text-text transition-colors cursor-pointer"
            >
              {p.etiqueta}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4 text-xs font-sans">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-text-muted font-medium mb-1">Tipo doc.</label>
            <select
              value={form.tipoDocumento}
              onChange={(e) => setCampo('tipoDocumento', e.target.value as 'NIT' | 'RUT' | 'CC')}
              className="w-full superficie-control rounded-xl px-3 py-2 text-text focus:outline-none cursor-pointer"
            >
              <option value="NIT" className="bg-bg text-text">NIT (DIAN)</option>
              <option value="RUT" className="bg-bg text-text">RUT</option>
              <option value="CC" className="bg-bg text-text">CC</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <div className="flex items-center justify-between mb-1 gap-2">
              <label className="block text-text-muted font-medium">
                Número NIT con Dígito de Verificación *
              </label>
              {validacionNit && !validacionNit.valido && validacionNit.nitFormateado && (
                <button
                  type="button"
                  onClick={() => setCampo('numeroDocumento', validacionNit.nitFormateado!)}
                  className="text-[11px] font-mono font-medium text-brand-500 hover:underline cursor-pointer"
                >
                  Usar DV DIAN: {validacionNit.nitFormateado}
                </button>
              )}
            </div>
            <input
              type="text"
              placeholder="Ej. 900123456-8"
              value={form.numeroDocumento}
              onChange={(e) => setCampo('numeroDocumento', e.target.value)}
              className="w-full superficie-control rounded-xl px-3 py-2 text-text font-mono placeholder-text-muted focus:outline-none"
            />
            {validacionNit && (
              <div
                className={`mt-1.5 flex items-center gap-1.5 text-[11px] ${
                  validacionNit.valido
                    ? 'text-green-600 dark:text-green-400'
                    : 'text-amber-600 dark:text-amber-300'
                }`}
              >
                {validacionNit.valido ? (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                )}
                <span>{validacionNit.mensaje}</span>
              </div>
            )}
            {errores.numeroDocumento && (
              <p className="text-red-600 dark:text-red-400 text-[11px] mt-1">{errores.numeroDocumento}</p>
            )}
          </div>
        </div>

        <div>
          <label className="block text-text-muted font-medium mb-1">Nombre o razón social *</label>
          <input
            type="text"
            placeholder="Ej. Distribuidora Andina S.A.S."
            value={form.nombreRazonSocial}
            onChange={(e) => setCampo('nombreRazonSocial', e.target.value)}
            className="w-full superficie-control rounded-xl px-3 py-2 text-text placeholder-text-muted focus:outline-none"
          />
          {errores.nombreRazonSocial && (
            <p className="text-red-600 dark:text-red-400 text-[11px] mt-1">{errores.nombreRazonSocial}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-text-muted font-medium mb-1">Teléfono corporativo *</label>
            <input
              type="text"
              placeholder="Ej. 3101234567"
              value={form.telefono || ''}
              onChange={(e) => setCampo('telefono', e.target.value)}
              className="w-full superficie-control rounded-xl px-3 py-2 text-text tabular-nums placeholder-text-muted focus:outline-none"
            />
            {errores.telefono && (
              <p className="text-red-600 dark:text-red-400 text-[11px] mt-1">{errores.telefono}</p>
            )}
          </div>
          <div>
            <label className="block text-text-muted font-medium mb-1">Correo recepción FE</label>
            <input
              type="email"
              placeholder="facturacion@empresa.co"
              value={form.email || ''}
              onChange={(e) => setCampo('email', e.target.value)}
              className="w-full superficie-control rounded-xl px-3 py-2 text-text placeholder-text-muted focus:outline-none"
            />
            {errores.email && <p className="text-red-600 dark:text-red-400 text-[11px] mt-1">{errores.email}</p>}
          </div>
          <div>
            <label className="block text-text-muted font-medium mb-1">Dirección fiscal *</label>
            <input
              type="text"
              placeholder="Carrera 45 # 26 - 85"
              value={form.direccion || ''}
              onChange={(e) => setCampo('direccion', e.target.value)}
              className="w-full superficie-control rounded-xl px-3 py-2 text-text placeholder-text-muted focus:outline-none"
            />
            {errores.direccion && (
              <p className="text-red-600 dark:text-red-400 text-[11px] mt-1">{errores.direccion}</p>
            )}
          </div>
        </div>

        {/* Perfil Tributario RUT Colombia */}
        <div className="p-4 rounded-xl superficie-control space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-text">
              Perfil Fiscal RUT (Motor Tributario DIAN)
            </span>
            <Insignia variante="info" tamano="sm">
              ReteFuente · ReteIVA · ReteICA
            </Insignia>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-text-muted font-medium mb-1">Régimen tributario</label>
              <select
                value={form.regimenTributario ?? 'ordinario'}
                onChange={(e) => setCampo('regimenTributario', e.target.value as RegimenTributarioRut)}
                className="w-full superficie-control rounded-xl px-3 py-2 text-text focus:outline-none cursor-pointer"
              >
                <option value="ordinario" className="bg-bg text-text">Régimen Ordinario (Común)</option>
                <option value="simple" className="bg-bg text-text">Régimen Simple (RST)</option>
                <option value="no_responsable" className="bg-bg text-text">No responsable de IVA</option>
              </select>
            </div>
            <div>
              <label className="block text-text-muted font-medium mb-1">Tarifa ICA (‰ por mil)</label>
              <input
                type="number"
                step="0.01"
                min={0}
                max={33}
                value={form.tarifaIcaPorMil ?? 9.66}
                onChange={(e) =>
                  setCampo('tarifaIcaPorMil', e.target.value === '' ? 0 : Number(e.target.value))
                }
                className="w-full superficie-control rounded-xl px-3 py-2 text-text tabular-nums focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-text-muted font-medium mb-1">Actividad CIIU</label>
              <input
                type="text"
                maxLength={10}
                placeholder="Ej. 4659"
                value={form.actividadCiiu ?? ''}
                onChange={(e) => setCampo('actividadCiiu', e.target.value)}
                className="w-full superficie-control rounded-xl px-3 py-2 text-text font-mono focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-bg/50 border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.granContribuyente)}
                onChange={(e) => setCampo('granContribuyente', e.target.checked)}
                className="h-4 w-4 rounded accent-brand-600 cursor-pointer"
              />
              <div>
                <span className="font-medium text-text block">Gran Contribuyente</span>
                <span className="text-[10px] text-text-muted">Retiene 15% de IVA</span>
              </div>
            </label>

            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-bg/50 border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={form.responsableIva ?? true}
                onChange={(e) => setCampo('responsableIva', e.target.checked)}
                className="h-4 w-4 rounded accent-brand-600 cursor-pointer"
              />
              <div>
                <span className="font-medium text-text block">Responsable de IVA</span>
                <span className="text-[10px] text-text-muted">Agente retenedor 2.5%</span>
              </div>
            </label>

            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-bg/50 border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.autorretenedor)}
                onChange={(e) => setCampo('autorretenedor', e.target.checked)}
                className="h-4 w-4 rounded accent-brand-600 cursor-pointer"
              />
              <div>
                <span className="font-medium text-text block">Autorretenedor</span>
                <span className="text-[10px] text-text-muted">Resolución DIAN</span>
              </div>
            </label>
          </div>
        </div>

        {/* Apartado opcional de Evaluación Preliminar Clásica */}
        <div className="p-4 rounded-xl superficie-control space-y-3">
          <label className="flex items-center justify-between cursor-pointer">
            <div>
              <span className="text-xs font-semibold text-text block">
                Pre-solicitud rápida de cupo al Super Admin (opcional)
              </span>
              <span className="text-[11px] text-text-muted">
                También podrás ejecutar el Estudio Completo de Underwriting (Habeas Data + Datacrédito + Pagaré) tras crear el cliente.
              </span>
            </div>
            <input
              type="checkbox"
              checked={Boolean(form.solicitarCredito)}
              onChange={(e) => setCampo('solicitarCredito', e.target.checked)}
              className="h-4 w-4 rounded accent-brand-600 cursor-pointer ml-3 shrink-0"
            />
          </label>

          {form.solicitarCredito && (
            <div className="space-y-3 pt-3 border-t border-border">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Ganancia neta mensual (COP) *</label>
                  <input
                    type="number"
                    min={0}
                    step={100000}
                    placeholder="Ej. 20000000"
                    value={form.gananciaNetaMensual ?? ''}
                    onChange={(e) =>
                      setCampo(
                        'gananciaNetaMensual',
                        e.target.value === '' ? undefined : Number(e.target.value),
                      )
                    }
                    className="w-full superficie-control rounded-xl px-3 py-2 text-text tabular-nums focus:outline-none"
                  />
                  {errores.gananciaNetaMensual && (
                    <p className="text-red-600 dark:text-red-400 text-[11px] mt-1">{errores.gananciaNetaMensual}</p>
                  )}
                </div>

                <div>
                  <label className="block text-text-muted font-medium mb-1">Antigüedad (meses)</label>
                  <input
                    type="number"
                    min={0}
                    max={1200}
                    placeholder="Ej. 24"
                    value={form.antiguedadEmpresaMeses ?? ''}
                    onChange={(e) =>
                      setCampo(
                        'antiguedadEmpresaMeses',
                        e.target.value === '' ? undefined : Number(e.target.value),
                      )
                    }
                    className="w-full superficie-control rounded-xl px-3 py-2 text-text tabular-nums focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-text-muted font-medium mb-1">Plazo solicitado</label>
                  <select
                    value={form.plazoCreditoDias ?? 30}
                    onChange={(e) => setCampo('plazoCreditoDias', Number(e.target.value) as PlazoCreditoDias)}
                    className="w-full superficie-control rounded-xl px-3 py-2 text-text focus:outline-none cursor-pointer"
                  >
                    <option value={15} className="bg-bg text-text">15 días</option>
                    <option value={30} className="bg-bg text-text">30 días</option>
                    <option value={45} className="bg-bg text-text">45 días</option>
                    <option value={60} className="bg-bg text-text">60 días</option>
                  </select>
                </div>
              </div>

              {isSimulandoCredito ? (
                <p className="text-[11px] text-text-muted font-mono">Calculando cupo sugerido...</p>
              ) : evaluacionCredito ? (
                <div className="p-3 rounded-xl bg-bg/50 border border-border flex items-center justify-between gap-2">
                  <span className="text-xs text-text-muted">Cupo sugerido preliminar:</span>
                  <span className="text-sm font-titulos font-semibold tabular-nums text-text">
                    ${evaluacionCredito.cupoSugerido.toLocaleString('es-CO')} COP
                  </span>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-border flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl superficie-control text-xs font-sans font-medium text-text hover:text-text-muted transition-colors cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isGuardando}
            className="px-5 py-2 rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-btn-primario-texto font-sans font-medium text-xs transition-all cursor-pointer shadow-sm shadow-brand-600/30 disabled:opacity-50"
          >
            {isGuardando ? 'Guardando...' : 'Registrar cliente B2B'}
          </button>
        </div>
      </form>
    </ModalVidrio>
  );
}
