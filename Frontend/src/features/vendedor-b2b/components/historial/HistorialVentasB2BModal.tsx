'use client';

/**
 * HistorialVentasB2BModal.tsx — Modal para consultar facturas emitidas.
 */

import React, { useState, useEffect } from 'react';
import { Award, QrCode as QrIcon } from 'lucide-react';
import { ModalVidrio } from '../shared/ModalVidrio';
import { Insignia } from '@/components/Insignia';
import type { FacturaDto } from '../../types';
import { vendedorB2bService } from '../../api';
import { RepresentacionGraficaDianModal } from '../dian/RepresentacionGraficaDianModal';

interface HistorialVentasB2BModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function HistorialVentasB2BModal({ isOpen, onClose }: HistorialVentasB2BModalProps) {
  const [facturas, setFacturas] = useState<FacturaDto[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [facturaDianSel, setFacturaDianSel] = useState<FacturaDto | null>(null);

  useEffect(() => {
    if (isOpen) {
      setIsLoading(true);
      vendedorB2bService
        .listarFacturasB2B(30)
        .then(setFacturas)
        .finally(() => setIsLoading(false));
    }
  }, [isOpen]);

  return (
    <ModalVidrio
      open={isOpen}
      onClose={onClose}
      title="Historial de facturación corporativa"
      description="Registro de facturas emitidas y estado ante cartera"
      size="3xl"
      footer={
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="superficie-control rounded-xl px-4 py-2 text-xs font-sans font-medium text-text hover:text-text-muted transition-colors cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      }
    >
      <div className="overflow-x-auto">
        {isLoading ? (
          <div className="py-12 text-center text-text-muted font-mono text-xs">
            Cargando registros de facturación...
          </div>
        ) : facturas.length === 0 ? (
          <div className="py-12 text-center text-text-muted text-xs font-sans">
            No se han emitido facturas aún.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border text-[11px] uppercase tracking-wider font-medium text-text-muted">
                <th className="py-2.5 px-3">Consecutivo</th>
                <th className="py-2.5 px-3">Cliente</th>
                <th className="py-2.5 px-3">Fecha</th>
                <th className="py-2.5 px-3 text-right">Total / Neto</th>
                <th className="py-2.5 px-3 text-center">DIAN / RADIAN</th>
                <th className="py-2.5 px-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {facturas.map((f) => (
                <tr key={f.id} className="fila-tabla text-xs">
                  <td className="py-3 px-3 font-mono font-medium text-text">
                    {f.dian?.numeroDocumentoDian ?? `#${f.consecutivo}`}
                  </td>
                  <td className="py-3 px-3 text-text">
                    <span className="font-medium block truncate max-w-[180px]">
                      {f.clienteNombre || 'Cliente B2B'}
                    </span>
                    {f.clienteDocumento && (
                      <span className="text-[10px] font-mono text-text-muted">{f.clienteDocumento}</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-text-muted tabular-nums">
                    {new Date(f.fecha).toLocaleDateString('es-CO')}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums">
                    <span className="font-titulos font-semibold text-text block">
                      ${f.total.toLocaleString('es-CO')}
                    </span>
                    {f.netoAPagar !== undefined && f.netoAPagar < f.total && (
                      <span className="text-[10px] text-green-500 font-mono">
                        Neto: ${f.netoAPagar.toLocaleString('es-CO')}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <div className="inline-flex flex-wrap items-center justify-center gap-1">
                      <Insignia
                        variante={f.estado === 'emitida' ? 'success' : 'danger'}
                        conPunto
                        tamano="sm"
                      >
                        {f.dian ? 'DIAN 00' : f.estado}
                      </Insignia>
                      {f.dian?.esTituloValor && (
                        <Insignia variante="brand" tamano="sm" icono={<Award className="w-3 h-3" />}>
                          Título Valor
                        </Insignia>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => setFacturaDianSel(f)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl superficie-control hover:border-brand-400/40 text-[11px] font-medium text-brand-500 cursor-pointer"
                    >
                      <QrIcon className="w-3.5 h-3.5" />
                      <span>FE / RADIAN</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <RepresentacionGraficaDianModal
        open={Boolean(facturaDianSel)}
        facturaId={facturaDianSel?.id ?? null}
        facturaResumen={facturaDianSel}
        onClose={() => setFacturaDianSel(null)}
        onActualizado={(docActualizado) => {
          setFacturas((prev) =>
            prev.map((item) =>
              item.id === docActualizado.facturaId ? { ...item, dian: docActualizado } : item,
            ),
          );
        }}
      />
    </ModalVidrio>
  );
}
