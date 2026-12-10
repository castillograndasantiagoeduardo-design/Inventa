'use client';

import React from 'react';
import type { ConfirmacionPendienteToolDTO } from '@inventa/contracts';
import { AlertTriangle } from 'lucide-react';
import { Button3D, Modal, Spinner } from '@/components/ui';
import { Insignia } from '@/features/admin-sucursal/components/Insignia';
import { obtenerEtiquetaTool } from '../data/tools.labels';

interface AsistenteConfirmModalProps {
  confirmacion: ConfirmacionPendienteToolDTO | null;
  confirmando: boolean;
  onCancelar: () => void;
  onConfirmar: () => Promise<void>;
}

const ETIQUETAS_PARAMETROS: Record<string, string> = {
  producto: 'Producto',
  productoId: 'ID de producto',
  nombre: 'Nombre',
  sku: 'SKU',
  sucursal: 'Sucursal',
  sucursalId: 'Sucursal',
  cantidad: 'Cantidad',
  tipo: 'Tipo de ajuste',
  motivo: 'Motivo',
  observacion: 'Observación',
  precioCompra: 'Precio de compra',
  precioVenta: 'Precio de venta',
  categoria: 'Categoría',
  categoriaId: 'Categoría',
  proveedor: 'Proveedor',
  proveedorId: 'Proveedor',
  stockMinimo: 'Stock mínimo',
};

function formatearClaveParametro(clave: string): string {
  if (ETIQUETAS_PARAMETROS[clave]) return ETIQUETAS_PARAMETROS[clave];
  const separada = clave.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').trim();
  return separada.charAt(0).toUpperCase() + separada.slice(1);
}

function esCodigoClave(clave: string): boolean {
  return clave === 'sku' || clave.toLowerCase().endsWith('id');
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
      description={confirmacion?.resumen}
      footer={
        <>
          <button
            type="button"
            onClick={onCancelar}
            disabled={confirmando}
            className="superficie-control rounded-xl px-4 py-2 text-xs font-medium text-text hover:border-brand-500/45 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
          >
            Cancelar
          </button>
          <Button3D
            type="button"
            size="panel-sm"
            onClick={() => void onConfirmar()}
            disabled={confirmando}
          >
            {confirmando ? (
              <>
                <Spinner size={14} label="Confirmando…" />
                <span>Confirmando…</span>
              </>
            ) : (
              <span>Confirmar</span>
            )}
          </Button3D>
        </>
      }
    >
      {confirmacion && (
        <div className="space-y-4">
          <Insignia
            variante="warning"
            icono={<AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />}
          >
            Esta acción modifica datos
          </Insignia>

          <dl className="superficie-control rounded-xl divide-y divide-border overflow-hidden">
            <div className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs">
              <dt className="font-normal text-text-muted">Acción</dt>
              <dd className="font-medium text-text text-right">
                {obtenerEtiquetaTool(confirmacion.tool)}
              </dd>
            </div>

            {entradas.map(([clave, valor]) => (
              <div
                key={clave}
                className="flex items-center justify-between gap-4 px-4 py-2.5 text-xs"
              >
                <dt className="font-normal text-text-muted">
                  {formatearClaveParametro(clave)}
                </dt>
                <dd
                  className={`font-medium text-text text-right tabular-nums ${
                    esCodigoClave(clave) ? 'font-mono text-xs' : ''
                  }`}
                >
                  {typeof valor === 'object' ? JSON.stringify(valor) : String(valor)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </Modal>
  );
}
