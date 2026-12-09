'use client';

/**
 * PosTicketModal.tsx — Comprobante de venta térmico y formato de impresión POS.
 *
 * Excepción de diseño documentada:
 * El contenedor interno `#pos-ticket-print` conserva papel blanco (`bg-white`) y tinta negra (`text-black`)
 * para garantizar legibilidad e impresión térmica estándar de 80 mm en cualquier tema o paleta.
 */

import React from 'react';
import { CheckCircle2, Printer, Plus } from 'lucide-react';
import type { FacturaDto, ClienteDto } from '../types/pos.types';
import { formatoCOP } from '../lib/pos.format';
import { PosModalShell } from './PosModalShell';

interface PosTicketModalProps {
  isOpen: boolean;
  onClose: () => void;
  factura: FacturaDto | null;
  /** null al reimprimir desde el historial (la factura solo trae clienteId). */
  cliente: ClienteDto | null;
  sucursalNombre: string;
  cambioEntregado: number;
  /** productoId → nombre, tomado del carrito al cobrar (la factura solo trae productoId). */
  nombresProducto?: Record<string, string>;
  onNuevaVenta: () => void;
}

export function PosTicketModal({
  isOpen,
  onClose,
  factura,
  cliente,
  sucursalNombre,
  cambioEntregado,
  nombresProducto = {},
  onNuevaVenta,
}: PosTicketModalProps) {
  if (!isOpen || !factura) return null;

  const handleImprimir = () => {
    window.print();
  };

  const fechaFormateada = factura.fecha
    ? new Date(factura.fecha).toLocaleString('es-CO')
    : new Date().toLocaleString('es-CO');

  const consecutivoTexto = `#FAC-${String(factura.consecutivo).padStart(5, '0')}`;

  return (
    <PosModalShell
      isOpen={isOpen}
      onClose={onClose}
      maxWidthClass="max-w-sm"
      titulo="Comprobante de Venta"
      subtitulo={`${sucursalNombre} · ${consecutivoTexto}`}
      iconeSlot={<CheckCircle2 className="w-5 h-5" />}
      headerRight={
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-300 text-[10px] font-bold uppercase">
          <CheckCircle2 className="w-3 h-3" />
          <span>Emitida</span>
        </span>
      }
      footer={
        <div className="w-full grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleImprimir}
            className="btn-3d btn-3d-neutro py-2.5 px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Imprimir</span>
          </button>
          <button
            type="button"
            onClick={onNuevaVenta}
            autoFocus
            className="btn-3d btn-3d-panel py-2.5 px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nueva Venta</span>
          </button>
        </div>
      }
    >
      {/* Ticket Térmico Imprimible de 80 mm (papel blanco + tinta negra) */}
      <div
        id="pos-ticket-print"
        className="bg-white text-black p-5 rounded-xl font-mono text-[11px] leading-relaxed shadow-inner overflow-y-auto max-h-[52vh] select-text"
      >
        {/* Cabecera del Comercio */}
        <div className="text-center border-b border-dashed border-black/30 pb-3 mb-3">
          <h2 className="font-bold text-sm tracking-widest uppercase">INVENTA</h2>
          <p className="text-[10px] text-black/70">SISTEMA ERP &amp; POS COMERCIAL</p>
          <p className="text-[10px] text-black/70 font-semibold">
            {sucursalNombre || 'Sucursal Activa'}
          </p>
          <p className="text-[9px] text-black/50 mt-1">NIT: 900.123.456-7 · IVA Régimen Común</p>
        </div>

        {/* Datos de la Factura */}
        <div className="border-b border-dashed border-black/30 pb-2 mb-2 text-[10px] space-y-0.5">
          <div className="flex justify-between">
            <span className="font-bold">Factura de Venta:</span>
            <span>{consecutivoTexto}</span>
          </div>
          <div className="flex justify-between">
            <span>Fecha:</span>
            <span>{fechaFormateada}</span>
          </div>
          <div className="flex justify-between">
            <span>Cliente:</span>
            <span className="font-semibold truncate max-w-[150px]">
              {cliente?.nombreRazonSocial ?? '—'}
            </span>
          </div>
          <div className="flex justify-between">
            <span>Doc / NIT:</span>
            <span>{cliente?.numeroDocumento ?? '—'}</span>
          </div>
        </div>

        {/* Tabla de Artículos */}
        <div className="border-b border-dashed border-black/30 pb-2 mb-2">
          <div className="flex justify-between font-bold text-[10px] mb-1">
            <span>CANT / DESCRIPCIÓN</span>
            <span>TOTAL</span>
          </div>
          <div className="space-y-1">
            {factura.items.map((it, idx) => (
              <div key={idx} className="flex justify-between items-start text-[10px]">
                <span className="truncate max-w-[190px]">
                  {it.cantidad}x{' '}
                  {nombresProducto[it.productoId] ?? `Prod #${it.productoId.slice(0, 8)}`}
                </span>
                <span className="font-semibold">{formatoCOP(it.subtotal)}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Totales */}
        <div className="space-y-1 text-[11px] border-b border-dashed border-black/30 pb-2 mb-2">
          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span>{formatoCOP(factura.subtotal)}</span>
          </div>
          <div className="flex justify-between">
            <span>IVA (0%):</span>
            <span>{formatoCOP(factura.iva)}</span>
          </div>
          <div className="flex justify-between text-xs font-bold pt-1 border-t border-black/10">
            <span>TOTAL A PAGAR:</span>
            <span>{formatoCOP(factura.total)}</span>
          </div>
        </div>

        {/* Formas de Pago y Devuelta */}
        <div className="space-y-0.5 text-[10px] border-b border-dashed border-black/30 pb-2 mb-2">
          {factura.pagos.map((p, idx) => (
            <div key={idx} className="flex justify-between uppercase">
              <span>Pago ({p.medioPago}):</span>
              <span>{formatoCOP(p.monto)}</span>
            </div>
          ))}
          {cambioEntregado > 0 && (
            <div className="flex justify-between font-bold text-emerald-800">
              <span>Cambio / Devuelta:</span>
              <span>{formatoCOP(cambioEntregado)}</span>
            </div>
          )}
        </div>

        {/* Pie de Página Térmico */}
        <div className="text-center text-[9px] text-black/60 pt-2 space-y-0.5">
          <p className="font-semibold">¡GRACIAS POR SU COMPRA!</p>
          <p>Comprobante generado por Inventa POS</p>
        </div>
      </div>
    </PosModalShell>
  );
}
