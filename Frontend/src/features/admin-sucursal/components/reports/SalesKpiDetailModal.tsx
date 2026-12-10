'use client';

/**
 * SalesKpiDetailModal.tsx — Modal interactivo de auditoría y desglose para las 5 tarjetas KPI
 * del Reporte de Ventas del Administrador de Sucursal.
 *
 * Permite inspeccionar en detalle los comprobantes reales, devoluciones, anulaciones
 * y el cálculo del ticket promedio que respaldan cada cifra del reporte.
 */

import React, { useEffect, useMemo, useState } from 'react';
import {
  DollarSign,
  Receipt,
  AlertOctagon,
  RotateCcw,
  Eye,
  Calculator,
  CheckCircle2,
  Info,
  PackageCheck,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { formatCOP } from '@/lib/format/moneda';
import { branchInvoicingService } from '../../api/branch-invoicing.service';
import type { FacturaSede, DevolucionItemSede } from '../../types/branch-invoicing.types';
import type { ResumenVentasDto } from '../../types/branch-reports.types';
import { InvoiceDetailModal } from '../InvoiceDetailModal';
import { TablaDesplazable } from '@/components/ui/TablaDesplazable';

export type SalesKpiDetailType =
  | 'total_vendido'
  | 'facturas_emitidas'
  | 'ticket_promedio'
  | 'facturas_anuladas'
  | 'devoluciones';

interface SalesKpiDetailModalProps {
  open: boolean;
  type: SalesKpiDetailType | null;
  onClose: () => void;
  sucursalId: number;
  desde: string;
  hasta: string;
  resumen: ResumenVentasDto;
}

interface DevolucionEnriquecida extends DevolucionItemSede {
  folioFactura: string;
  clienteNombre: string;
  productoNombre: string;
  estadoFactura: 'emitida' | 'anulada';
}

const MODAL_META: Record<
  SalesKpiDetailType,
  { title: string; subtitle: string }
> = {
  total_vendido: {
    title: 'Desglose de Total Vendido (Ventas Reales Netas)',
    subtitle:
      'Relación de comprobantes emitidos válidos deduciendo los reembolsos por devolución de mercancía.',
  },
  facturas_emitidas: {
    title: 'Listado de Facturas Emitidas en el Período',
    subtitle:
      'Comprobantes fiscales activos generados en mostrador POS y canal corporativo B2B.',
  },
  ticket_promedio: {
    title: 'Análisis Financiero del Ticket Promedio',
    subtitle:
      'Memoria de cálculo, dispersión por comprobante y participación porcentual sobre la venta neta.',
  },
  facturas_anuladas: {
    title: 'Registro de Facturas Anuladas',
    subtitle:
      'Comprobantes anulados administrativamente con reversión de inventario (excluidos del total vendido).',
  },
  devoluciones: {
    title: 'Detalle de Devoluciones y Reembolsos',
    subtitle:
      'Devoluciones parciales o totales aplicadas sobre facturas emitidas vigentes en el período.',
  },
};

const ETIQUETA_MEDIO_PAGO: Record<string, string> = {
  efectivo: 'Efectivo',
  transferencia: 'Transferencia',
  tarjeta: 'Tarjeta',
  credito_corporativo: 'Crédito B2B',
};

export function SalesKpiDetailModal({
  open,
  type,
  onClose,
  sucursalId,
  desde,
  hasta,
  resumen,
}: SalesKpiDetailModalProps) {
  const [facturas, setFacturas] = useState<FacturaSede[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [facturaDetalle, setFacturaDetalle] = useState<FacturaSede | null>(null);

  useEffect(() => {
    if (!open || !type || !sucursalId) return;

    let cancelado = false;
    const cargarComprobantes = async () => {
      setIsLoading(true);
      setError(null);
      try {
        const dStr = desde.slice(0, 10);
        const hStr = hasta.slice(0, 10);
        const res = await branchInvoicingService.listarFacturas(sucursalId, {
          desde: `${dStr}T00:00:00.000-05:00`,
          hasta: `${hStr}T23:59:59.999-05:00`,
          limite: 100,
          page: 1,
        });
        if (!cancelado) {
          setFacturas(res.items);
        }
      } catch (err) {
        if (!cancelado) {
          setError(
            err instanceof Error
              ? err.message
              : 'No fue posible cargar el listado detallado de comprobantes.',
          );
        }
      } finally {
        if (!cancelado) {
          setIsLoading(false);
        }
      }
    };

    cargarComprobantes();
    return () => {
      cancelado = true;
    };
  }, [open, type, sucursalId, desde, hasta]);

  const facturasEmitidas = useMemo(
    () => facturas.filter((f) => f.estado === 'emitida'),
    [facturas],
  );

  const facturasAnuladas = useMemo(
    () => facturas.filter((f) => f.estado === 'anulada'),
    [facturas],
  );

  const devolucionesEmitidas = useMemo<DevolucionEnriquecida[]>(() => {
    const lista: DevolucionEnriquecida[] = [];
    for (const fac of facturasEmitidas) {
      const mapaItems = new Map(
        (fac.items || []).map((it) => [it.id, it.productoNombre || 'Producto']),
      );
      for (const dev of fac.devoluciones || []) {
        lista.push({
          ...dev,
          folioFactura: fac.folioFormateado,
          clienteNombre: fac.clienteNombre || 'Consumidor Final',
          productoNombre: mapaItems.get(dev.facturaItemId) || 'Producto de factura',
          estadoFactura: fac.estado,
        });
      }
    }
    return lista.sort(
      (a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime(),
    );
  }, [facturasEmitidas]);

  const devolucionesDeAnuladasCount = useMemo(() => {
    return facturasAnuladas.reduce(
      (acc, fac) => acc + (fac.devoluciones?.length ?? 0),
      0,
    );
  }, [facturasAnuladas]);

  const sumaBrutaEmitidas = useMemo(
    () => facturasEmitidas.reduce((acc, f) => acc + f.total, 0),
    [facturasEmitidas],
  );

  const sumaDevueltaEmitidas = useMemo(
    () => facturasEmitidas.reduce((acc, f) => acc + f.totalDevuelto, 0),
    [facturasEmitidas],
  );

  const sumaNetaEmitidas = useMemo(
    () => facturasEmitidas.reduce((acc, f) => acc + f.totalNeto, 0),
    [facturasEmitidas],
  );

  if (!type) return null;

  const meta = MODAL_META[type];

  const renderBotonVerFactura = (fac: FacturaSede) => (
    <button
      type="button"
      onClick={() => setFacturaDetalle(fac)}
      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-border superficie-control text-xs font-sans font-medium text-text hover:border-brand-500/40 hover:text-brand-500 transition-colors cursor-pointer pointer-coarse:min-h-11"
      title={`Inspeccionar comprobante ${fac.folioFormateado}`}
    >
      <Eye className="w-3.5 h-3.5" />
      <span>Detalle</span>
    </button>
  );

  const renderTotalVendido = () => (
    <div className="space-y-4">
      {/* Ecuación contable de conciliación */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3.5 rounded-xl bg-white/[0.02] border border-border">
          <span className="text-[11px] font-sans text-text-muted block">
            Facturación Bruta ({facturasEmitidas.length} emitidas)
          </span>
          <span className="text-lg font-mono font-bold text-text tabular-nums mt-0.5 block">
            {formatCOP(sumaBrutaEmitidas || resumen.totalVendido + resumen.montoDevoluciones)}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/20">
          <span className="text-[11px] font-sans text-amber-600 dark:text-amber-400 block">
            (-) Devoluciones en facturas vigentes
          </span>
          <span className="text-lg font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 block">
            - {formatCOP(sumaDevueltaEmitidas || resumen.montoDevoluciones)}
          </span>
        </div>
        <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
          <span className="text-[11px] font-sans font-semibold text-emerald-600 dark:text-emerald-400 block">
            (=) Total Neto Real Vendido
          </span>
          <span className="text-lg font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 block">
            {formatCOP(sumaNetaEmitidas || resumen.totalVendido)}
          </span>
        </div>
      </div>

      {/* Tabla de facturas reales */}
      {facturasEmitidas.length === 0 ? (
        <div className="p-8 text-center rounded-xl border border-border bg-white/[0.01]">
          <p className="text-sm text-text-muted font-sans">
            No hay facturas emitidas registradas en este rango de fechas.
          </p>
        </div>
      ) : (
        <TablaDesplazable etiqueta="Detalle de comprobantes" className="rounded-xl border border-border overflow-hidden">
          <table className="w-full text-xs text-left font-sans">
            <thead>
              <tr className="border-b border-border bg-white/[0.02] text-[10px] font-mono uppercase tracking-wider text-text-muted">
                <th className="py-2.5 px-3">Folio</th>
                <th className="py-2.5 px-3">Fecha / Hora</th>
                <th className="py-2.5 px-3">Cliente</th>
                <th className="py-2.5 px-3 text-right">Facturado Bruto</th>
                <th className="py-2.5 px-3 text-right">Devolución</th>
                <th className="py-2.5 px-3 text-right">Venta Real Neta</th>
                <th className="py-2.5 px-3 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {facturasEmitidas.map((fac) => (
                <tr key={fac.id} className="hover:bg-white/[0.02] transition-colors">
                  <td className="py-2.5 px-3 font-mono font-bold text-text">
                    {fac.folioFormateado}
                  </td>
                  <td className="py-2.5 px-3 font-mono text-text-muted whitespace-nowrap">
                    {fac.fechaFormateada}
                  </td>
                  <td className="py-2.5 px-3">
                    <span className="font-medium text-text block">
                      {fac.clienteNombre || 'Consumidor Final'}
                    </span>
                    <span className="text-[10px] font-mono text-text-muted">
                      Cajero: {fac.cajeroNombre || '—'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-text-muted">
                    {fac.totalFormateado}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                    {fac.totalDevuelto > 0 ? (
                      <span className="text-amber-600 dark:text-amber-400 font-semibold">
                        - {fac.totalDevueltoFormateado}
                      </span>
                    ) : (
                      <span className="text-text-muted">$ 0</span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {fac.totalNetoFormateado}
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    {renderBotonVerFactura(fac)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border bg-white/[0.03] font-mono font-bold text-xs">
                <td colSpan={3} className="py-3 px-3 font-sans text-text">
                  Total consolidado ({facturasEmitidas.length} comprobantes válidos)
                </td>
                <td className="py-3 px-3 text-right text-text-muted tabular-nums">
                  {formatCOP(sumaBrutaEmitidas)}
                </td>
                <td className="py-3 px-3 text-right text-amber-600 dark:text-amber-400 tabular-nums">
                  {sumaDevueltaEmitidas > 0 ? `- ${formatCOP(sumaDevueltaEmitidas)}` : '$ 0'}
                </td>
                <td className="py-3 px-3 text-right text-emerald-600 dark:text-emerald-400 tabular-nums text-sm">
                  {formatCOP(sumaNetaEmitidas)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </TablaDesplazable>
      )}
    </div>
  );

  const renderFacturasEmitidas = () => {
    const integras = facturasEmitidas.filter((f) => f.totalDevuelto === 0).length;
    const conDevolucion = facturasEmitidas.filter((f) => f.totalDevuelto > 0).length;

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-white/[0.02] border border-border">
            <span className="text-[11px] font-sans text-text-muted block">
              Total Comprobantes Emitidos
            </span>
            <span className="text-lg font-mono font-bold text-text mt-0.5 block">
              {facturasEmitidas.length} transacciones
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-emerald-500/8 border border-emerald-500/20">
            <span className="text-[11px] font-sans text-emerald-600 dark:text-emerald-400 block">
              Ventas Íntegras (Sin devolución)
            </span>
            <span className="text-lg font-mono font-bold text-emerald-600 dark:text-emerald-400 mt-0.5 block">
              {integras} factura(s)
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-blue-500/8 border border-blue-500/20">
            <span className="text-[11px] font-sans text-blue-600 dark:text-blue-400 block">
              Con Devolución Parcial / Total
            </span>
            <span className="text-lg font-mono font-bold text-blue-600 dark:text-blue-400 mt-0.5 block">
              {conDevolucion} factura(s)
            </span>
          </div>
        </div>

        {facturasEmitidas.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-border">
            <p className="text-sm text-text-muted font-sans">
              No se emitieron facturas en el período consultado.
            </p>
          </div>
        ) : (
          <TablaDesplazable etiqueta="Detalle de comprobantes" className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-xs text-left font-sans">
              <thead>
                <tr className="border-b border-border bg-white/[0.02] text-[10px] font-mono uppercase tracking-wider text-text-muted">
                  <th className="py-2.5 px-3">Folio</th>
                  <th className="py-2.5 px-3">Fecha / Hora</th>
                  <th className="py-2.5 px-3">Cliente</th>
                  <th className="py-2.5 px-3 text-center">Canal</th>
                  <th className="py-2.5 px-3">Medio de Pago</th>
                  <th className="py-2.5 px-3 text-center">Estado</th>
                  <th className="py-2.5 px-3 text-right">Monto Neto</th>
                  <th className="py-2.5 px-3 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {facturasEmitidas.map((fac) => {
                  const medios =
                    fac.pagos?.map((p) => ETIQUETA_MEDIO_PAGO[p.medioPago] || p.medioPago).join(', ') ||
                    'Efectivo';
                  return (
                    <tr key={fac.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="py-2.5 px-3 font-mono font-bold text-text">
                        {fac.folioFormateado}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-text-muted whitespace-nowrap">
                        {fac.fechaFormateada}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-medium text-text block">
                          {fac.clienteNombre || 'Consumidor Final'}
                        </span>
                        <span className="text-[10px] font-mono text-text-muted">
                          Doc: {fac.clienteDocumento || '222222222222'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <span className="inline-block px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-blue-500/15 text-blue-600 dark:text-blue-300 border border-blue-500/30">
                          {fac.tipoVenta || 'POS'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-text">{medios}</td>
                      <td className="py-2.5 px-3 text-center">
                        <span
                          className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase border ${
                            fac.totalDevuelto > 0
                              ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-500/30'
                              : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
                          }`}
                        >
                          {fac.totalDevuelto > 0 ? 'Dev. Parcial' : 'Emitida'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-text tabular-nums">
                        {fac.totalNetoFormateado}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {renderBotonVerFactura(fac)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TablaDesplazable>
        )}
      </div>
    );
  };

  const renderTicketPromedio = () => {
    const ordenadasPorNeto = [...facturasEmitidas].sort((a, b) => b.totalNeto - a.totalNeto);
    const mayorFactura = ordenadasPorNeto[0] || null;
    const menorFactura = ordenadasPorNeto[ordenadasPorNeto.length - 1] || null;
    const ticketPromNeto =
      facturasEmitidas.length > 0
        ? Math.round(sumaNetaEmitidas / facturasEmitidas.length)
        : resumen.ticketPromedio;

    return (
      <div className="space-y-4">
        {/* Explicación de la fórmula */}
        <div className="p-4 rounded-xl bg-brand-500/8 border border-brand-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-brand-500 font-sans">
              <Calculator className="w-4 h-4" />
              <span>Fórmula de Cálculo Aplicada</span>
            </div>
            <p className="text-xs text-text-muted font-sans">
              Se divide el <strong className="text-text">Total Neto Vendido</strong> (descontando
              devoluciones) entre el número de{' '}
              <strong className="text-text">Facturas Emitidas Válidas</strong>:
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-black/20 border border-border font-mono text-xs text-right shrink-0">
            <span className="text-text-muted block text-[10px]">
              {formatCOP(sumaNetaEmitidas || resumen.totalVendido)} ÷{' '}
              {facturasEmitidas.length || resumen.totalFacturas} factura(s)
            </span>
            <span className="text-base font-bold text-text tabular-nums">
              = {formatCOP(ticketPromNeto)}
            </span>
          </div>
        </div>

        {/* Rango de tickets (Máximo y Mínimo) */}
        {facturasEmitidas.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {mayorFactura && (
              <div className="p-3.5 rounded-xl bg-white/[0.02] border border-border flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-text-muted font-sans block">
                    Ticket Neto Más Alto ({mayorFactura.folioFormateado})
                  </span>
                  <span className="text-xs font-medium text-text block mt-0.5">
                    {mayorFactura.clienteNombre}
                  </span>
                </div>
                <span className="text-base font-mono font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                  {mayorFactura.totalNetoFormateado}
                </span>
              </div>
            )}
            {menorFactura && (
              <div className="p-3.5 rounded-xl bg-white/[0.02] border border-border flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-text-muted font-sans block">
                    Ticket Neto Más Bajo ({menorFactura.folioFormateado})
                  </span>
                  <span className="text-xs font-medium text-text block mt-0.5">
                    {menorFactura.clienteNombre}
                  </span>
                </div>
                <span className="text-base font-mono font-bold text-text tabular-nums">
                  {menorFactura.totalNetoFormateado}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Tabla de participación por factura */}
        {facturasEmitidas.length > 0 && (
          <TablaDesplazable etiqueta="Detalle de comprobantes" className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-xs text-left font-sans">
              <thead>
                <tr className="border-b border-border bg-white/[0.02] text-[10px] font-mono uppercase tracking-wider text-text-muted">
                  <th className="py-2.5 px-3">Folio</th>
                  <th className="py-2.5 px-3">Cliente</th>
                  <th className="py-2.5 px-3 text-right">Venta Neta</th>
                  <th className="py-2.5 px-3 text-right">% del Total Vendido</th>
                  <th className="py-2.5 px-3 text-right">Vs. Ticket Promedio</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {facturasEmitidas.map((fac) => {
                  const pct =
                    sumaNetaEmitidas > 0
                      ? ((fac.totalNeto / sumaNetaEmitidas) * 100).toFixed(1)
                      : '0.0';
                  const diff = fac.totalNeto - ticketPromNeto;
                  return (
                    <tr key={fac.id} className="hover:bg-white/[0.02]">
                      <td className="py-2.5 px-3 font-mono font-bold text-text">
                        {fac.folioFormateado}
                      </td>
                      <td className="py-2.5 px-3 text-text">
                        {fac.clienteNombre || 'Consumidor Final'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-text tabular-nums">
                        {fac.totalNetoFormateado}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-text-muted tabular-nums">
                        {pct} %
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                        <span
                          className={
                            diff >= 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {diff >= 0 ? `+ ${formatCOP(diff)}` : `- ${formatCOP(Math.abs(diff))}`}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TablaDesplazable>
        )}
      </div>
    );
  };

  const renderFacturasAnuladas = () => {
    const totalAnulado = facturasAnuladas.reduce((acc, f) => acc + f.total, 0);

    return (
      <div className="space-y-4">
        <div className="p-3.5 rounded-xl bg-rose-500/8 border border-rose-500/25 flex items-start gap-3">
          <AlertOctagon className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
          <div className="text-xs font-sans text-text-muted space-y-1">
            <p className="text-text font-medium">
              Tratamiento contable de facturas anuladas
            </p>
            <p>
              Las facturas anuladas reingresan su mercancía al inventario y su valor efectivo pasa a{' '}
              <strong className="text-text">$ 0</strong>. No se suman al Total Vendido ni duplican
              el indicador de Devoluciones.
            </p>
          </div>
        </div>

        {facturasAnuladas.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-border">
            <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
            <p className="text-sm text-text font-medium font-sans">
              Sin facturas anuladas en este período
            </p>
            <p className="text-xs text-text-muted font-sans mt-1">
              Todas las transacciones emitidas se mantienen vigentes.
            </p>
          </div>
        ) : (
          <TablaDesplazable etiqueta="Detalle de comprobantes" className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-xs text-left font-sans">
              <thead>
                <tr className="border-b border-border bg-white/[0.02] text-[10px] font-mono uppercase tracking-wider text-text-muted">
                  <th className="py-2.5 px-3">Folio</th>
                  <th className="py-2.5 px-3">Fecha / Hora</th>
                  <th className="py-2.5 px-3">Cliente</th>
                  <th className="py-2.5 px-3">Cajero</th>
                  <th className="py-2.5 px-3 text-center">Estado</th>
                  <th className="py-2.5 px-3 text-right">Monto Anulado</th>
                  <th className="py-2.5 px-3 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {facturasAnuladas.map((fac) => (
                  <tr key={fac.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3 font-mono font-bold text-text">
                      {fac.folioFormateado}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-text-muted whitespace-nowrap">
                      {fac.fechaFormateada}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-text">
                      {fac.clienteNombre || 'Consumidor Final'}
                    </td>
                    <td className="py-2.5 px-3 text-text-muted">
                      {fac.cajeroNombre || '—'}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase bg-rose-500/15 text-rose-600 dark:text-rose-300 border border-rose-500/30">
                        Anulada
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                      {fac.totalFormateado}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {renderBotonVerFactura(fac)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border bg-white/[0.03] font-mono font-bold text-xs">
                  <td colSpan={5} className="py-3 px-3 font-sans text-text">
                    Total anulado ({facturasAnuladas.length} comprobante(s))
                  </td>
                  <td className="py-3 px-3 text-right text-rose-600 dark:text-rose-400 tabular-nums text-sm">
                    {formatCOP(totalAnulado)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </TablaDesplazable>
        )}
      </div>
    );
  };

  const renderDevoluciones = () => {
    const totalUnidadesDevueltas = devolucionesEmitidas.reduce((acc, d) => acc + d.cantidad, 0);
    const totalMontoDevuelto = devolucionesEmitidas.reduce((acc, d) => acc + d.montoReembolso, 0);

    return (
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-white/[0.02] border border-border">
            <span className="text-[11px] font-sans text-text-muted block">
              Reembolsos Registrados
            </span>
            <span className="text-lg font-mono font-bold text-text mt-0.5 block">
              {devolucionesEmitidas.length} operación(es)
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-white/[0.02] border border-border">
            <span className="text-[11px] font-sans text-text-muted block">
              Unidades Devueltas
            </span>
            <span className="text-lg font-mono font-bold text-text mt-0.5 block">
              {totalUnidadesDevueltas} unidad(es)
            </span>
          </div>
          <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30">
            <span className="text-[11px] font-sans font-semibold text-amber-600 dark:text-amber-400 block">
              Monto Total Reembolsado
            </span>
            <span className="text-lg font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5 block">
              {formatCOP(totalMontoDevuelto || resumen.montoDevoluciones)}
            </span>
          </div>
        </div>

        {devolucionesDeAnuladasCount > 0 && (
          <div className="p-3 rounded-xl bg-blue-500/8 border border-blue-500/20 flex items-start gap-2.5 text-xs font-sans text-text-muted">
            <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
            <span>
              Nota de conciliación: Se excluyeron{' '}
              <strong className="text-text">{devolucionesDeAnuladasCount} devolución(es)</strong>{' '}
              asociadas a facturas que posteriormente fueron anuladas en su totalidad, evitando
              duplicar su saldo con la tarjeta de <em>Facturas anuladas</em>.
            </span>
          </div>
        )}

        {devolucionesEmitidas.length === 0 ? (
          <div className="p-8 text-center rounded-xl border border-border">
            <PackageCheck className="w-6 h-6 text-emerald-500 mx-auto mb-2" />
            <p className="text-sm text-text font-medium font-sans">
              No hay devoluciones sobre facturas emitidas en este período
            </p>
          </div>
        ) : (
          <TablaDesplazable etiqueta="Detalle de comprobantes" className="rounded-xl border border-border overflow-hidden">
            <table className="w-full text-xs text-left font-sans">
              <thead>
                <tr className="border-b border-border bg-white/[0.02] text-[10px] font-mono uppercase tracking-wider text-text-muted">
                  <th className="py-2.5 px-3">Factura</th>
                  <th className="py-2.5 px-3">Fecha / Hora</th>
                  <th className="py-2.5 px-3">Producto / Motivo</th>
                  <th className="py-2.5 px-3 text-center">Cant.</th>
                  <th className="py-2.5 px-3 text-center">Stock</th>
                  <th className="py-2.5 px-3 text-right">Reembolso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {devolucionesEmitidas.map((dev) => (
                  <tr key={dev.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 px-3">
                      <span className="font-mono font-bold text-text block">
                        {dev.folioFactura}
                      </span>
                      <span className="text-[10px] text-text-muted block">
                        {dev.clienteNombre}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-text-muted whitespace-nowrap">
                      {dev.fechaFormateada}
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-semibold text-text block">
                        {dev.productoNombre}
                      </span>
                      <span className="text-[11px] text-text-muted block">
                        Motivo: {dev.motivo}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono font-bold text-text">
                      {dev.cantidad}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${
                          dev.reingresaStock
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30'
                            : 'bg-slate-500/15 text-slate-400 border-slate-500/30'
                        }`}
                      >
                        {dev.reingresaStock ? 'Reingresado' : 'No reingresa'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                      - {dev.montoReembolsoFormateado}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-border bg-white/[0.03] font-mono font-bold text-xs">
                  <td colSpan={3} className="py-3 px-3 font-sans text-text">
                    Total reembolsado en facturas vigentes
                  </td>
                  <td className="py-3 px-3 text-center text-text">
                    {totalUnidadesDevueltas}
                  </td>
                  <td />
                  <td className="py-3 px-3 text-right text-amber-600 dark:text-amber-400 tabular-nums text-sm">
                    - {formatCOP(totalMontoDevuelto)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </TablaDesplazable>
        )}
      </div>
    );
  };

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={meta.title}
        description={`${meta.subtitle} (Período: ${desde} al ${hasta})`}
        size="lg"
        footer={
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl superficie-control border border-border text-xs font-sans font-semibold text-text hover:bg-white/[0.06] transition-colors cursor-pointer pointer-coarse:min-h-11"
          >
            Cerrar desglose
          </button>
        }
      >
        {isLoading ? (
          <div className="space-y-3 py-4">
            <div className="grid grid-cols-3 gap-3">
              <div className="h-16 rounded-xl bg-white/[0.04] animate-pulse" />
              <div className="h-16 rounded-xl bg-white/[0.04] animate-pulse" />
              <div className="h-16 rounded-xl bg-white/[0.04] animate-pulse" />
            </div>
            <div className="h-48 rounded-xl bg-white/[0.04] animate-pulse" />
          </div>
        ) : error ? (
          <div className="p-6 rounded-xl bg-rose-500/10 border border-rose-500/25 text-center space-y-2">
            <p className="text-sm font-semibold text-rose-500 font-sans">
              Error al consultar los comprobantes del período
            </p>
            <p className="text-xs text-text-muted font-sans">{error}</p>
          </div>
        ) : (
          <>
            {type === 'total_vendido' && renderTotalVendido()}
            {type === 'facturas_emitidas' && renderFacturasEmitidas()}
            {type === 'ticket_promedio' && renderTicketPromedio()}
            {type === 'facturas_anuladas' && renderFacturasAnuladas()}
            {type === 'devoluciones' && renderDevoluciones()}
          </>
        )}
      </Modal>

      {/* Modal secundario para inspeccionar una factura completa desde el desglose */}
      <InvoiceDetailModal
        isOpen={Boolean(facturaDetalle)}
        facturaId={facturaDetalle?.id ?? null}
        onClose={() => setFacturaDetalle(null)}
      />
    </>
  );
}
