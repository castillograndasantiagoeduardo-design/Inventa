'use client';

/**
 * PosAlertModal.tsx — Modal para enviar una alerta operativa urgente al Administrador de Sucursal.
 */

import React, { useState } from 'react';
import { Bell, AlertTriangle, CheckCircle2, Send } from 'lucide-react';
import { Button3D } from '@/components/ui/Button3D';
import { posService } from '../api/pos.service';
import { OPCIONES_ALERTA_POS } from '../lib/pos.constants';
import { extraerMensajeError } from '../lib/pos.errors';
import { PosModalShell } from './PosModalShell';
import { PosCampo } from './PosCampo';

interface PosAlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  sucursalId: number;
  sucursalNombre: string;
}

export function PosAlertModal({
  isOpen,
  onClose,
  sucursalId,
  sucursalNombre,
}: PosAlertModalProps) {
  const [motivo, setMotivo] = useState<string>(
    OPCIONES_ALERTA_POS[0]?.valor ?? 'autorizacion_descuento',
  );
  const [descripcion, setDescripcion] = useState<string>('');
  const [prioridad, setPrioridad] = useState<'normal' | 'urgente'>('normal');
  const [isSending, setIsSending] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!descripcion.trim() || descripcion.trim().length < 5) {
      setErrorMsg('Describe brevemente el requerimiento (mínimo 5 caracteres).');
      return;
    }

    setIsSending(true);
    try {
      const etiquetaMotivo =
        OPCIONES_ALERTA_POS.find((o) => o.valor === motivo)?.etiqueta ?? motivo;
      await posService.enviarAlertaAdmin({
        sucursalId,
        motivo: etiquetaMotivo,
        descripcion: descripcion.trim(),
        prioridad,
      });
      setSuccessMsg('Alerta enviada inmediatamente al panel del Administrador.');
      setDescripcion('');
      setTimeout(() => {
        setSuccessMsg(null);
        onClose();
      }, 1100);
    } catch (err: unknown) {
      setErrorMsg(extraerMensajeError(err, 'No se pudo enviar la alerta.'));
    } finally {
      setIsSending(false);
    }
  };

  return (
    <PosModalShell
      isOpen={isOpen}
      onClose={onClose}
      bloqueado={isSending}
      maxWidthClass="max-w-md"
      titulo="Alertar a Administrador"
      subtitulo={`Notificación directa a Gerencia · ${sucursalNombre}`}
      iconeSlot={<Bell className="w-5 h-5" />}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isSending}
            className="btn-3d btn-3d-neutro px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
          >
            Cancelar
          </button>

          {prioridad === 'urgente' ? (
            <Button3D
              type="submit"
              form="pos-alert-form"
              variant="danger"
              size="panel"
              disabled={isSending}
              className="text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>{isSending ? 'Enviando...' : 'Enviar Alerta Urgente'}</span>
            </Button3D>
          ) : (
            <button
              type="submit"
              form="pos-alert-form"
              disabled={isSending}
              className="btn-3d btn-3d-panel px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Enviando...' : 'Enviar Alerta'}</span>
            </button>
          )}
        </>
      }
    >
      <form id="pos-alert-form" onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-500/12 border border-red-500/30 text-red-600 dark:text-red-300 text-xs flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <PosCampo etiqueta="Motivo de la Solicitud" htmlFor="pos-alert-motivo" requerido>
          <select
            id="pos-alert-motivo"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            className="panel-input text-xs"
          >
            {OPCIONES_ALERTA_POS.map((op) => (
              <option key={op.valor} value={op.valor}>
                {op.etiqueta}
              </option>
            ))}
          </select>
        </PosCampo>

        <PosCampo etiqueta="Nivel de Prioridad">
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setPrioridad('normal')}
              className={`py-2.5 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                prioridad === 'normal'
                  ? 'bg-brand-500/15 border border-brand-500/35 text-brand-600 dark:text-brand-300'
                  : 'superficie-control text-text-muted hover:text-text'
              }`}
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Normal</span>
            </button>

            <button
              type="button"
              onClick={() => setPrioridad('urgente')}
              className={`py-2.5 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                prioridad === 'urgente'
                  ? 'bg-red-500/15 border border-red-500/40 text-red-600 dark:text-red-300'
                  : 'superficie-control text-text-muted hover:text-text'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Urgente</span>
            </button>
          </div>
        </PosCampo>

        <PosCampo
          etiqueta="Detalle / Observación para el Administrador"
          htmlFor="pos-alert-descripcion"
          requerido
          ayuda="Incluye el consecutivo de factura, SKU o monto si aplica."
        >
          <textarea
            id="pos-alert-descripcion"
            rows={3}
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            placeholder="Ej. Cliente en caja solicita descuento del 10% por compra mayorista de 20 unidades..."
            required
            className="panel-input text-xs resize-none"
          />
        </PosCampo>
      </form>
    </PosModalShell>
  );
}
