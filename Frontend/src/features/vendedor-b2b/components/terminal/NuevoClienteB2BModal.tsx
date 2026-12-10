'use client';

/**
 * NuevoClienteB2BModal.tsx — Registro de cliente corporativo B2B con validación
 * real del Dígito de Verificación (Módulo 11 DIAN), perfil fiscal RUT y simulación preliminar.
 */

import React, { useMemo } from 'react';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import { validarNitColombia } from '@inventa/contracts';
import { ModalVidrio } from '../shared/ModalVidrio';
import { Insignia } from '@/components/Insignia';
import type {
  ClienteDto,
  CrearClienteInput,
  RegimenTributarioRut,
} from '../../types';

interface NuevoClienteB2BModalProps {
  isOpen: boolean;
  onClose: () => void;
  form: CrearClienteInput;
  setCampo: <K extends keyof CrearClienteInput>(campo: K, valor: CrearClienteInput[K]) => void;
  errores: Record<string, string>;
  errorGeneral: string | null;
  isGuardando: boolean;
  onGuardar: (onSuccess: (nuevo: ClienteDto) => void) => void;
  onClienteCreado: (nuevo: ClienteDto) => void;
}

export function NuevoClienteB2BModal({
  isOpen,
  onClose,
  form,
  setCampo,
  errores,
  errorGeneral,
  isGuardando,
  onGuardar,
  onClienteCreado,
}: NuevoClienteB2BModalProps) {
  const validacionNit = useMemo(() => {
    if (form.tipoDocumento !== 'NIT') return null;
    if (!form.numeroDocumento || form.numeroDocumento.trim().length < 5) return null;
    return validarNitColombia(form.numeroDocumento, {
      exigirGuionDv: true,
    });
  }, [form.tipoDocumento, form.numeroDocumento]);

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

      <form onSubmit={handleSubmit} className="space-y-4 text-xs font-sans">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-text-muted font-medium mb-1">Tipo doc.</label>
            <select
              value={form.tipoDocumento}
              onChange={(e) => setCampo('tipoDocumento', e.target.value as 'NIT' | 'CC')}
              className="w-full superficie-control rounded-xl px-3 py-2 text-text focus:outline-none cursor-pointer"
            >
              <option value="NIT" className="bg-bg text-text">NIT (DIAN)</option>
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
                  className="text-[11px] font-mono font-medium text-brand-500 hover:underline cursor-pointer pointer-coarse:min-h-11"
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
              <label className="block text-text-muted font-medium mb-1">Régimen de renta</label>
              <select
                value={form.regimenTributario ?? 'ordinario'}
                onChange={(e) => setCampo('regimenTributario', e.target.value as RegimenTributarioRut)}
                className="w-full superficie-control rounded-xl px-3 py-2 text-text focus:outline-none cursor-pointer"
              >
                <option value="ordinario" className="bg-bg text-text">Régimen Ordinario (Común)</option>
                <option value="simple" className="bg-bg text-text">Régimen Simple (RST)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-bg/50 border border-border cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.agenteRetenedorIca)}
                onChange={(e) => setCampo('agenteRetenedorIca', e.target.checked)}
                className="h-4 w-4 rounded accent-brand-600 cursor-pointer"
              />
              <div>
                <span className="font-medium text-text block">Agente retenedor de ICA</span>
                <span className="text-[10px] text-text-muted">Aplica la tarifa ICA de tu empresa</span>
              </div>
            </label>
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
                <span className="text-[10px] text-text-muted">Te retiene 15% del IVA</span>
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
                <span className="text-[10px] text-text-muted">Cobra IVA en sus ventas</span>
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

        {/* El cupo de crédito NO se pide aquí: el único camino es el Estudio de crédito (Underwriting). */}
        <div className="p-3 rounded-xl bg-bg/50 border border-border text-[11px] text-text-muted">
          ¿La empresa necesita crédito? Después de registrarla, abre <span className="font-semibold text-text">Estudio de crédito</span>:
          ahí el representante legal autoriza el Habeas Data, se consulta la central de riesgo y se firma el pagaré.
        </div>

        <div className="pt-3 border-t border-border flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl superficie-control text-xs font-sans font-medium text-text hover:text-text-muted transition-colors cursor-pointer pointer-coarse:min-h-11"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isGuardando}
            className="px-5 py-2 rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-btn-primario-texto font-sans font-medium text-xs transition-all cursor-pointer shadow-sm shadow-brand-600/30 disabled:opacity-50 pointer-coarse:min-h-11"
          >
            {isGuardando ? 'Guardando...' : 'Registrar cliente B2B'}
          </button>
        </div>
      </form>
    </ModalVidrio>
  );
}
