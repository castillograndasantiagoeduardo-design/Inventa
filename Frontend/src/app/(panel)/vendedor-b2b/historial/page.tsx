'use client';

/**
 * /vendedor-b2b/historial — Vista dedicada de Historial de Facturación Electrónica B2B,
 * consulta de CUFE SHA-384, código QR DIAN y máquina de estados RADIAN (030/032/033/034).
 */

import React, { useCallback, useEffect, useState } from 'react';
import { Award, QrCode as QrIcon, Receipt, RefreshCw } from 'lucide-react';
import { PERMISSIONS } from '@inventa/contracts';
import { RequierePermiso } from '@/components/panel/RequierePermiso';
import { Tarjeta } from '@/components/Tarjeta';
import { Insignia } from '@/components/Insignia';
import { formatCOP } from '@/lib/format/moneda';
import {
  VendedorB2BLayout,
  RepresentacionGraficaDianModal,
  vendedorB2bService,
  type FacturaDto,
} from '@/features/vendedor-b2b';
import { TablaDesplazable } from '@/components/ui/TablaDesplazable';

export default function HistorialFacturasB2BPage() {
  const [facturas, setFacturas] = useState<FacturaDto[]>([]);
  const [cargando, setCargando] = useState<boolean>(true);
  const [facturaSel, setFacturaSel] = useState<FacturaDto | null>(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const lista = await vendedorB2bService.listarFacturasB2B(50);
      setFacturas(lista);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <RequierePermiso permiso={PERMISSIONS.FACTURACION_CONSULTAR}>
      <VendedorB2BLayout>
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-titulos font-semibold tracking-[-0.005em] text-text">
                Historial de Facturación Electrónica B2B & RADIAN
              </h1>
              <p className="text-sm font-sans font-medium text-text-muted mt-1">
                Consulta CUFE SHA-384, representación gráfica QR y estado de Título Valor (030 / 032 / 033 / 034).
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

          <Tarjeta
            titulo="Facturas corporativas emitidas"
            subtitulo={`${facturas.length} factura(s) electrónica(s) en registro`}
            sinRelleno
          >
            {cargando ? (
              <div className="p-8 text-center text-xs font-mono text-text-muted">
                Cargando facturas electrónicas B2B...
              </div>
            ) : facturas.length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <Receipt className="w-7 h-7 text-text-muted mx-auto" />
                <p className="text-sm font-titulos font-semibold text-text">
                  Sin facturas B2B emitidas aún
                </p>
                <p className="text-xs text-text-muted">
                  Cuando factures una cotización B2B avalada aparecerá aquí con su CUFE SHA-384 y eventos RADIAN.
                </p>
              </div>
            ) : (
              <TablaDesplazable etiqueta="Facturas electrónicas B2B">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-border text-[11px] uppercase tracking-wider font-medium text-text-muted">
                      <th className="py-3 px-4">Documento DIAN</th>
                      <th className="py-3 px-4">Adquirente B2B</th>
                      <th className="py-3 px-4">Fecha</th>
                      <th className="py-3 px-4 text-right">Subtotal / IVA</th>
                      <th className="py-3 px-4 text-right">Total / Neto</th>
                      <th className="py-3 px-4">Estado DIAN & RADIAN</th>
                      <th className="py-3 px-4 text-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border text-xs font-sans">
                    {facturas.map((f) => (
                      <tr key={f.id} className="hover:bg-white/[0.02]">
                        <td className="py-3.5 px-4 font-mono font-semibold text-text">
                          {f.dian?.numeroDocumentoDian ?? `FAC-${String(f.consecutivo).padStart(4, '0')}`}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="font-medium text-text block">
                            {f.clienteNombre || 'Empresa B2B'}
                          </span>
                          {f.clienteDocumento && (
                            <span className="text-[11px] font-mono text-text-muted">
                              NIT {f.clienteDocumento}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 tabular-nums text-text-muted">
                          {new Date(f.fecha).toLocaleDateString('es-CO')}
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums">
                          <span className="text-text block">{formatCOP(f.subtotal)}</span>
                          <span className="text-[11px] text-text-muted">IVA: {formatCOP(f.iva)}</span>
                        </td>
                        <td className="py-3.5 px-4 text-right tabular-nums">
                          <strong className="font-titulos text-text block">
                            {formatCOP(f.total)}
                          </strong>
                          {f.netoAPagar !== undefined && f.netoAPagar < f.total && (
                            <span className="text-[11px] font-mono text-green-500">
                              Neto: {formatCOP(f.netoAPagar)}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Insignia
                              variante={f.estado === 'emitida' ? 'success' : 'danger'}
                              conPunto
                              tamano="sm"
                            >
                              {f.dian ? 'DIAN 00 Validada' : f.estado}
                            </Insignia>
                            {f.dian?.esTituloValor ? (
                              <Insignia
                                variante="brand"
                                tamano="sm"
                                icono={<Award className="w-3 h-3" />}
                              >
                                Título Valor ({f.dian.estadoRadianActual})
                              </Insignia>
                            ) : f.dian?.estadoRadianActual ? (
                              <Insignia variante="info" tamano="sm">
                                RADIAN {f.dian.estadoRadianActual}
                              </Insignia>
                            ) : null}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setFacturaSel(f)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[11px] font-medium cursor-pointer pointer-coarse:min-h-11"
                          >
                            <QrIcon className="w-3.5 h-3.5" />
                            <span>Ver FE / RADIAN</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TablaDesplazable>
            )}
          </Tarjeta>
        </div>

        <RepresentacionGraficaDianModal
          open={Boolean(facturaSel)}
          facturaId={facturaSel?.id ?? null}
          facturaResumen={facturaSel}
          onClose={() => setFacturaSel(null)}
          onActualizado={(docActualizado) => {
            setFacturas((prev) =>
              prev.map((item) =>
                item.id === docActualizado.facturaId ? { ...item, dian: docActualizado } : item,
              ),
            );
          }}
        />
      </VendedorB2BLayout>
    </RequierePermiso>
  );
}
