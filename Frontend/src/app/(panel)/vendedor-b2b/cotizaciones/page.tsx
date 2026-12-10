'use client';

/**
 * /vendedor-b2b/cotizaciones — Vista dedicada de cotizaciones corporativas B2B,
 * estados de aval, desglose de retenciones RUT y facturación electrónica DIAN inmediata.
 */

import React, { useCallback, useEffect, useState } from 'react';
import { FileText, RefreshCw, CheckCircle2 } from 'lucide-react';
import { PERMISSIONS } from '@inventa/contracts';
import { RequierePermiso } from '@/components/panel/RequierePermiso';
import { Tarjeta } from '@/components/Tarjeta';
import { Insignia } from '@/components/Insignia';
import { formatCOP } from '@/lib/format/moneda';
import { ApiError } from '@/lib/api';
import {
  VendedorB2BLayout,
  RepresentacionGraficaDianModal,
  vendedorB2bService,
  type CotizacionB2BDto,
  type FacturaDto,
} from '@/features/vendedor-b2b';

const BADGE_COT: Record<
  string,
  { label: string; variante: 'warning' | 'success' | 'danger' | 'info' | 'neutral' }
> = {
  pendiente_aval: { label: 'Pendiente aval Admin', variante: 'warning' },
  aprobada: { label: 'Avalada — Lista para facturar', variante: 'success' },
  rechazada: { label: 'Rechazada', variante: 'danger' },
  facturada: { label: 'Facturada electrónicamente', variante: 'info' },
  vencida: { label: 'Vencida', variante: 'neutral' },
};

export default function CotizacionesB2BPage() {
  const [cotizaciones, setCotizaciones] = useState<CotizacionB2BDto[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [facturandoId, setFacturandoId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [facturaEmitida, setFacturaEmitida] = useState<FacturaDto | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setErrorMsg(null);
    try {
      const data = await vendedorB2bService.listarCotizacionesB2B();
      setCotizaciones(data);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const handleFacturar = async (cotizacionId: string) => {
    setFacturandoId(cotizacionId);
    setErrorMsg(null);
    try {
      const res = await vendedorB2bService.facturarCotizacionB2B(cotizacionId);
      setFacturaEmitida(res.factura);
      await cargar();
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError ? err.message : 'No fue posible facturar la cotización aprobada.',
      );
    } finally {
      setFacturandoId(null);
    }
  };

  const aprobadasCount = cotizaciones.filter((c) => c.estado === 'aprobada').length;

  return (
    <RequierePermiso permiso={PERMISSIONS.FACTURACION_CONSULTAR}>
      <VendedorB2BLayout cotizacionesAprobadasCount={aprobadasCount}>
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-titulos font-semibold tracking-[-0.005em] text-text">
                Mis cotizaciones y pedidos B2B
              </h1>
              <p className="text-sm font-sans font-medium text-text-muted mt-1">
                Seguimiento de aval administrativo, liquidación de impuestos/retenciones y facturación electrónica DIAN.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void cargar()}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl superficie-control text-xs font-sans font-medium text-text hover:text-brand-400 transition-colors cursor-pointer self-start sm:self-auto pointer-coarse:min-h-11"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
          </div>

          {errorMsg && (
            <div className="vidrio p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300 text-xs">
              {errorMsg}
            </div>
          )}

          <Tarjeta
            titulo="Cotizaciones corporativas emitidas"
            subtitulo={`${cotizaciones.length} cotización(es) registrada(s) · ${aprobadasCount} lista(s) para facturar`}
            sinRelleno
          >
            {cargando ? (
              <div className="p-8 text-center text-xs font-mono text-text-muted">
                Cargando cotizaciones B2B...
              </div>
            ) : cotizaciones.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <FileText className="w-7 h-7 text-text-muted mx-auto" />
                <p className="text-sm font-titulos font-semibold text-text">
                  Aún no hay cotizaciones B2B
                </p>
                <p className="text-xs text-text-muted">
                  Crea una cotización desde el Catálogo B2B para enviarla a aval del Administrador de Sucursal.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {cotizaciones.map((cot) => {
                  const badge = BADGE_COT[cot.estado] ?? { label: cot.estado, variante: 'neutral' };
                  return (
                    <div key={cot.id} className="p-4 sm:p-5 space-y-3 text-xs font-sans">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold px-2 py-0.5 rounded-md bg-bg/60 border border-border text-text">
                            COT-{String(cot.consecutivo).padStart(4, '0')}
                          </span>
                          <span className="font-semibold text-text">
                            {cot.clienteNombre || 'Cliente B2B'}
                          </span>
                          {cot.clienteDocumento && (
                            <span className="font-mono text-[11px] text-text-muted">
                              ({cot.clienteDocumento})
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <Insignia variante={badge.variante} conPunto>
                            {badge.label}
                          </Insignia>
                          {cot.estadoPedido && (
                            <Insignia variante="brand">Pedido: {cot.estadoPedido}</Insignia>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 text-text-muted tabular-nums">
                        <span>
                          {cot.items.length} ítem(s) · Medio sugerido:{' '}
                          <strong className="text-text">{cot.medioPagoSugerido}</strong> · Vigencia:{' '}
                          {new Date(cot.validaHasta).toLocaleDateString('es-CO')}
                        </span>
                        <div className="flex flex-wrap items-center gap-3">
                          <span>Subtotal: {formatCOP(cot.subtotal)}</span>
                          <span>IVA: {formatCOP(cot.iva)}</span>
                          <strong className="text-sm font-titulos text-text">
                            Total: {formatCOP(cot.total)}
                          </strong>
                          {(cot.totalRetenciones ?? 0) > 0 && (
                            <span className="text-green-500 font-mono">
                              Neto RUT: {formatCOP(cot.netoAPagar ?? cot.total)}
                            </span>
                          )}
                        </div>
                      </div>

                      {cot.estado === 'aprobada' && (
                        <div className="pt-2.5 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-green-600 dark:text-green-400 font-medium inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            Avalada por {cot.aprobadoPorEmail || 'Admin de Sucursal'}. Lista para emitir Factura Electrónica DIAN (CUFE SHA-384).
                          </span>
                          <button
                            type="button"
                            disabled={facturandoId === cot.id}
                            onClick={() => void handleFacturar(cot.id)}
                            className="px-4 py-2 rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-btn-primario-texto font-medium cursor-pointer disabled:opacity-50 pointer-coarse:min-h-11"
                          >
                            {facturandoId === cot.id ? 'Emitiendo FE DIAN...' : 'Facturar y transmitir a DIAN'}
                          </button>
                        </div>
                      )}

                      {cot.estado === 'facturada' && cot.facturaId && (
                        <div className="pt-2 border-t border-border flex justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              setFacturaEmitida({
                                id: cot.facturaId!,
                                consecutivo: cot.consecutivo,
                                clienteId: cot.clienteId,
                                usuarioId: cot.vendedorId,
                                sucursalId: cot.sucursalId,
                                turnoCajaId: null,
                                subtotal: cot.subtotal,
                                iva: cot.iva,
                                total: cot.total,
                                reteFuente: cot.reteFuente,
                                reteIva: cot.reteIva,
                                reteIca: cot.reteIca,
                                totalRetenciones: cot.totalRetenciones,
                                netoAPagar: cot.netoAPagar,
                                estado: 'emitida',
                                fecha: cot.updatedAt,
                                items: [],
                                pagos: [],
                              })
                            }
                            className="px-3.5 py-1.5 rounded-xl superficie-control hover:border-brand-400/40 text-brand-500 font-medium cursor-pointer pointer-coarse:min-h-11"
                          >
                            Ver Representación Gráfica DIAN / RADIAN
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Tarjeta>
        </div>

        <RepresentacionGraficaDianModal
          open={Boolean(facturaEmitida)}
          facturaId={facturaEmitida?.id ?? null}
          facturaResumen={facturaEmitida}
          onClose={() => setFacturaEmitida(null)}
        />
      </VendedorB2BLayout>
    </RequierePermiso>
  );
}
