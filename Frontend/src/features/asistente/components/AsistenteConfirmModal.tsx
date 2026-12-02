'use client';

import React from 'react';
import type { ConfirmacionPendienteToolDTO } from '@inventa/contracts';
import { Button3D, Modal, Spinner } from '@/components/ui';

interface AsistenteConfirmModalProps {
  confirmacion: ConfirmacionPendienteToolDTO | null;
  confirmando: boolean;
  onCancelar: () => void;
  onConfirmar: () => Promise<void>;
}

export function AsistenteConfirmModal({
  confirmacion,
  confirmando,
  onCancelar,
  onConfirmar,
}: AsistenteConfirmModalProps) {
  const entradas = confirmacion
    ? Object.entries(confirmacion.argumentos ?? {}).filter(
        ([, v]) => v !== undefined && v !== null && v !== '',
      )
    : [];

  return (
    <Modal
      open={Boolean(confirmacion)}
      onClose={onCancelar}
      locked={confirmando}
      size="md"
      title="Confirmar operación"
      description="Esta acción modificará información en Inventa. Verifica los parámetros antes de ejecutarla."
      footer={
        <>
          <Button3D
            type="button"
            size="panel-sm"
            variant="navy"
            onClick={onCancelar}
            disabled={confirmando}
          >
            Cancelar
          </Button3D>
          <Button3D
            type="button"
            size="panel-sm"
            variant="success"
            onClick={() => void onConfirmar()}
            disabled={confirmando}
          >
            {confirmando ? (
              <>
                <Spinner size={14} label="Ejecutando…" />
                <span>Ejecutando…</span>
              </>
            ) : (
              <span>Confirmar y ejecutar</span>
            )}
          </Button3D>
        </>
      }
    >
      {confirmacion && (
        <div className="space-y-4">
          <div className="superficie-control rounded-xl border border-border p-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
                Herramienta
              </span>
              <span className="font-mono text-xs text-brand-600 dark:text-brand-300">
                {confirmacion.tool}
              </span>
            </div>
            <p className="text-sm font-medium text-text">{confirmacion.resumen}</p>
          </div>

          {entradas.length > 0 && (
            <div className="rounded-xl border border-border overflow-hidden">
              <table className="w-full text-xs font-sans">
                <thead>
                  <tr className="border-b border-border bg-slate-900/4 dark:bg-white/4">
                    <th className="px-3 py-2 text-left text-[11px] uppercase tracking-wider font-medium text-text-muted">
                      Parámetro
                    </th>
                    <th className="px-3 py-2 text-left text-[11px] uppercase tracking-wider font-medium text-text-muted">
                      Valor
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {entradas.map(([clave, valor]) => (
                    <tr key={clave}>
                      <td className="px-3 py-2 font-mono text-[11px] text-text-muted">
                        {clave}
                      </td>
                      <td className="px-3 py-2 font-normal text-text tabular-nums">
                        {typeof valor === 'object' ? JSON.stringify(valor) : String(valor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
