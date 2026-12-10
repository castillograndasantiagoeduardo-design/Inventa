'use client';

/**
 * RepresentacionGraficaDianModal.tsx — Representación Gráfica de Factura Electrónica DIAN
 * (CUFE real en SHA-384 + Código QR SVG + Máquina de Estados de Eventos RADIAN 030/032/033/034).
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  Loader2,
  Printer,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { QrCode } from '@/components/ui/QrCode';
import { Insignia } from '@/components/Insignia';
import { formatCOP } from '@/lib/format/moneda';
import { ApiError } from '@/lib/api';
import { vendedorB2bService } from '../../api';
import type {
  CodigoEventoRadian,
  FacturaDto,
  FacturaElectronicaDianDto,
} from '../../types';
import { ModalVidrio } from '../shared/ModalVidrio';

export interface RepresentacionGraficaDianModalProps {
  open: boolean;
  facturaId: string | null;
  facturaResumen?: FacturaDto | null;
  onClose: () => void;
  onActualizado?: (doc: FacturaElectronicaDianDto) => void;
}

/**
 * En la vida real 030, 031, 032 y 033 los emite el COMPRADOR desde su propio sistema;
 * solo el 034 lo registra el VENDEDOR. Aquí el vendedor los simula para la demo (Sandbox).
 */
const EVENTOS_ORDEN: Array<{
  codigo: CodigoEventoRadian;
  titulo: string;
  subtitulo: string;
  emisor: 'comprador' | 'vendedor';
}> = [
  {
    codigo: '030',
    titulo: '030 · Acuse de recibo',
    subtitulo: 'El comprador confirma que recibió la factura',
    emisor: 'comprador',
  },
  {
    codigo: '032',
    titulo: '032 · Recibo bien/servicio',
    subtitulo: 'El comprador confirma que recibió la mercancía',
    emisor: 'comprador',
  },
  {
    codigo: '031',
    titulo: '031 · Reclamo',
    subtitulo: 'El comprador rechaza la factura (≤ 3 días hábiles desde 032). No llega a título valor',
    emisor: 'comprador',
  },
  {
    codigo: '033',
    titulo: '033 · Aceptación expresa',
    subtitulo: 'El comprador acepta → Título Valor',
    emisor: 'comprador',
  },
  {
    codigo: '034',
    titulo: '034 · Aceptación tácita',
    subtitulo: '3 días hábiles sin reclamo desde 032 → Título Valor',
    emisor: 'vendedor',
  },
];

export function RepresentacionGraficaDianModal({
  open,
  facturaId,
  facturaResumen,
  onClose,
  onActualizado,
}: RepresentacionGraficaDianModalProps) {
  const [dianDoc, setDianDoc] = useState<FacturaElectronicaDianDto | null>(null);
  const [cargando, setCargando] = useState<boolean>(false);
  const [procesandoEvento, setProcesandoEvento] = useState<CodigoEventoRadian | null>(null);
  const [emitiendo, setEmitiendo] = useState<boolean>(false);
  const [copiadoCufe, setCopiadoCufe] = useState<boolean>(false);
  const [mostrarCadenaCufe, setMostrarCadenaCufe] = useState<boolean>(false);
  const [mensajeOk, setMensajeOk] = useState<string | null>(null);
  const [mensajeError, setMensajeError] = useState<string | null>(null);

  const cargarDocumento = useCallback(async () => {
    if (!facturaId) return;
    setCargando(true);
    setMensajeError(null);
    try {
      const doc = await vendedorB2bService.obtenerFacturaDian(facturaId);
      setDianDoc(doc);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        try {
          const emitido = await vendedorB2bService.emitirFacturaDian(facturaId);
          setDianDoc(emitido);
          onActualizado?.(emitido);
        } catch (errEmision) {
          setMensajeError(
            errEmision instanceof Error
              ? errEmision.message
              : 'No se pudo emitir el documento electrónico DIAN.',
          );
        }
      } else {
        setMensajeError(
          err instanceof Error ? err.message : 'Error consultando representación gráfica DIAN.',
        );
      }
    } finally {
      setCargando(false);
    }
  }, [facturaId, onActualizado]);

  useEffect(() => {
    if (open && facturaId) {
      setMensajeOk(null);
      setMensajeError(null);
      setMostrarCadenaCufe(false);
      if (facturaResumen?.dian) {
        setDianDoc(facturaResumen.dian);
      }
      void cargarDocumento();
    } else if (!open) {
      setDianDoc(null);
    }
  }, [open, facturaId, facturaResumen, cargarDocumento]);

  if (!open || !facturaId) return null;

  const handleCopiarCufe = () => {
    if (!dianDoc?.cufe) return;
    void navigator.clipboard.writeText(dianDoc.cufe).then(() => {
      setCopiadoCufe(true);
      setTimeout(() => setCopiadoCufe(false), 2000);
    });
  };

  const handleSimularRechazoDian = async () => {
    setEmitiendo(true);
    setMensajeError(null);
    setMensajeOk(null);
    try {
      await vendedorB2bService.emitirFacturaDian(facturaId, {
        forzarSimulacionErrorCuadre: true,
      });
    } catch (err) {
      setMensajeError(
        err instanceof ApiError
          ? `Simulación de Validación Previa DIAN exitosa: el adaptador bloqueó el envío con "${err.message}".`
          : 'Rechazo simulado ejecutado.',
      );
    } finally {
      setEmitiendo(false);
    }
  };

  const handleRegistrarEvento = async (codigo: CodigoEventoRadian) => {
    let observacion = `Evento RADIAN ${codigo} simulado desde la consola B2B (Sandbox)`;
    if (codigo === '031') {
      const motivo = window.prompt('Motivo del reclamo del comprador (mínimo 10 caracteres):', '');
      if (motivo === null) return;
      observacion = motivo.trim();
    }
    setProcesandoEvento(codigo);
    setMensajeError(null);
    setMensajeOk(null);
    try {
      const res = await vendedorB2bService.registrarEventoRadian(facturaId, {
        codigoEvento: codigo,
        observacion,
      });
      setDianDoc(res.documentoDian);
      onActualizado?.(res.documentoDian);
      setMensajeOk(
        `Evento RADIAN ${codigo} (${res.evento.descripcionEvento}) validado con CUDE SHA-384.${
          res.documentoDian.esTituloValor
            ? ' ¡La factura quedó constituida legalmente como TÍTULO VALOR!'
            : ''
        }`,
      );
    } catch (err) {
      setMensajeError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Transición RADIAN rechazada.',
      );
    } finally {
      setProcesandoEvento(null);
    }
  };

  const codigosRegistrados = new Set(dianDoc?.eventosRadian.map((e) => e.codigoEvento) ?? []);

  return (
    <ModalVidrio
      open={open}
      onClose={onClose}
      title="Representación Gráfica Factura Electrónica DIAN & Consola RADIAN"
      description={
        dianDoc
          ? `${dianDoc.numeroDocumentoDian} · Ambiente ${dianDoc.ambiente} (${dianDoc.ambienteEtiqueta})`
          : 'Validación previa UBL 2.1, CUFE SHA-384 y trazabilidad de Título Valor'
      }
      size="4xl"
    >
      <div className="space-y-5 text-xs font-sans">
        {mensajeError && (
          <div className="p-3.5 rounded-xl bg-amber-500/12 border border-amber-500/35 text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-amber-500" />
            <span>{mensajeError}</span>
          </div>
        )}

        {mensajeOk && (
          <div className="p-3.5 rounded-xl bg-green-500/12 border border-green-500/35 text-green-800 dark:text-green-200 flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-green-500" />
            <span>{mensajeOk}</span>
          </div>
        )}

        {cargando && !dianDoc ? (
          <div className="py-12 text-center space-y-2 text-text-muted">
            <Loader2 className="w-6 h-6 animate-spin mx-auto text-brand-500" />
            <p className="font-mono">Transmitiendo y validando documento electrónico ante MockDianService...</p>
          </div>
        ) : dianDoc ? (
          <>
            {/* Encabezado Oficial Emisor / Adquirente / QR DIAN */}
            <div className="p-4 rounded-2xl superficie-control border border-border flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-sm px-2.5 py-1 rounded-lg bg-brand-500/15 text-brand-600 dark:text-brand-300 border border-brand-500/30">
                    {dianDoc.numeroDocumentoDian}
                  </span>
                  <Insignia
                    variante={dianDoc.estadoDian === 'validada' ? 'success' : 'danger'}
                    conPunto
                  >
                    DIAN {dianDoc.codigoRespuestaDian}: {dianDoc.estadoDian === 'validada' ? 'Validado' : 'Rechazado'}
                    {dianDoc.ambiente === '2' ? ' (simulado)' : ''}
                  </Insignia>
                  {dianDoc.esTituloValor ? (
                    <Insignia variante="brand" icono={<Award className="w-3.5 h-3.5" />}>
                      TÍTULO VALOR RADIAN ({dianDoc.estadoRadianActual}){dianDoc.ambiente === '2' ? ' · simulado' : ''}
                    </Insignia>
                  ) : (
                    <Insignia variante="neutral">
                      RADIAN: {dianDoc.estadoRadianActual ?? 'Sin eventos'}
                    </Insignia>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-text-muted block">
                      Emisor / Facturador Electrónico
                    </span>
                    <p className="font-semibold text-text">{dianDoc.razonSocialEmisor}</p>
                    <p className="font-mono text-[11px] text-text-muted">NIT: {dianDoc.nitEmisor}</p>
                    <p className="text-[10px] text-text-muted mt-0.5">{dianDoc.resolucionDian}</p>
                  </div>

                  <div>
                    <span className="text-[10px] uppercase tracking-wider text-text-muted block">
                      Adquirente Corporativo B2B
                    </span>
                    <p className="font-semibold text-text">{dianDoc.razonSocialAdquirente}</p>
                    <p className="font-mono text-[11px] text-text-muted">NIT: {dianDoc.nitAdquirente}</p>
                    <p className="text-[10px] text-text-muted mt-0.5">
                      Validación DIAN: {new Date(dianDoc.fechaValidacion).toLocaleString('es-CO')}
                    </p>
                  </div>
                </div>

                {facturaResumen && (
                  <div className="pt-2 border-t border-border flex flex-wrap gap-4 text-xs tabular-nums">
                    <span>
                      Subtotal: <strong className="text-text">{formatCOP(facturaResumen.subtotal)}</strong>
                    </span>
                    <span>
                      IVA: <strong className="text-text">{formatCOP(facturaResumen.iva)}</strong>
                    </span>
                    <span>
                      Total FE: <strong className="text-brand-500">{formatCOP(facturaResumen.total)}</strong>
                    </span>
                    {(facturaResumen.totalRetenciones ?? 0) > 0 && (
                      <span>
                        Retenciones RUT:{' '}
                        <strong className="text-amber-500">
                          -{formatCOP(facturaResumen.totalRetenciones ?? 0)}
                        </strong>
                      </span>
                    )}
                    {facturaResumen.netoAPagar !== undefined && (
                      <span>
                        Neto a pagar:{' '}
                        <strong className="text-green-500">{formatCOP(facturaResumen.netoAPagar)}</strong>
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Código QR Oficial de Verificación DIAN */}
              <div className="p-2.5 rounded-2xl bg-white shadow-md shrink-0 self-center flex flex-col items-center gap-1">
                <QrCode
                  value={dianDoc.qrContenido}
                  size={132}
                  ariaLabel={`QR verificación DIAN factura ${dianDoc.numeroDocumentoDian}`}
                />
                <span className="text-[9px] font-mono text-slate-700 font-semibold">
                  Escaneo Verificación DIAN
                </span>
              </div>
            </div>

            {/* Bloque Criptográfico CUFE SHA-384 (96 hex) */}
            <div className="p-4 rounded-2xl superficie-control space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-text">
                  CUFE Oficial Criptográfico (SHA-384 · 96 caracteres hexadecimales)
                </span>
                <div className="flex items-center gap-2">
                  {dianDoc.cadenaConcatenadaCufe && (
                    <button
                      type="button"
                      onClick={() => setMostrarCadenaCufe((v) => !v)}
                      className="text-[11px] text-brand-500 hover:underline inline-flex items-center gap-1 cursor-pointer pointer-coarse:min-h-11"
                    >
                      <FileCode2 className="w-3.5 h-3.5" />
                      <span>{mostrarCadenaCufe ? 'Ocultar cadena DIAN' : 'Ver cadena concatenada'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopiarCufe}
                    className="px-2.5 py-1 rounded-lg bg-bg/60 border border-border text-[11px] text-text hover:border-brand-400/40 inline-flex items-center gap-1 cursor-pointer pointer-coarse:min-h-11"
                  >
                    {copiadoCufe ? (
                      <>
                        <Check className="w-3 h-3 text-green-500" />
                        <span className="text-green-500">Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copiar CUFE</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <p className="p-2.5 rounded-xl bg-bg/70 border border-border font-mono text-[11px] text-brand-600 dark:text-brand-300 break-all select-all">
                {dianDoc.cufe}
              </p>

              {mostrarCadenaCufe && dianDoc.cadenaConcatenadaCufe && (
                <div className="p-2.5 rounded-xl bg-bg/40 border border-border space-y-1">
                  <span className="text-[10px] uppercase text-text-muted block">
                    Semilla Anexo Técnico 1.9 DIAN (NumFac + FecFac + HorFac + ValFac +Impuestos + ValTot + NitOFE + NumAdq + ClTec + Ambiente):
                  </span>
                  <p className="font-mono text-[10px] text-text-muted break-all">
                    {dianDoc.cadenaConcatenadaCufe}
                  </p>
                </div>
              )}
            </div>

            {/* Máquina de Estados de Eventos RADIAN (030 -> 032 -> 033 / 034) */}
            <div className="p-4 rounded-2xl superficie-control space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-titulos font-semibold text-sm text-text">
                    Máquina de Estados RADIAN — Constitución de Título Valor (Art. 772 C. de Co.)
                  </h3>
                  <p className="text-[11px] text-text-muted">
                    Orden legal: 030 (Acuse) → 032 (Recibo) → dentro de 3 días hábiles: 031 (Reclamo) o 033 (Aceptación); si no hay reclamo, el vendedor registra 034. Días hábiles con festivos de Colombia y hora de Bogotá.
                  </p>
                </div>
                {dianDoc.diasHabilesDesdeRecibo032 !== null && (
                  <Insignia
                    variante={dianDoc.elegibleAceptacionTacita034 ? 'success' : 'info'}
                    tamano="sm"
                  >
                    Días hábiles desde 032: {dianDoc.diasHabilesDesdeRecibo032}d
                  </Insignia>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {EVENTOS_ORDEN.map((ev) => {
                  const registrado = codigosRegistrados.has(ev.codigo);
                  const bloqueadoPorTitulo =
                    (dianDoc.esTituloValor || codigosRegistrados.has('031')) && !registrado;
                  const cargandoBtn = procesandoEvento === ev.codigo;

                  return (
                    <div
                      key={ev.codigo}
                      className={`p-3 rounded-xl border flex flex-col justify-between gap-2.5 ${
                        registrado
                          ? 'bg-green-500/10 border-green-500/35'
                          : 'bg-bg/50 border-border'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono font-semibold text-xs text-text">
                            {ev.titulo}
                          </span>
                          {registrado && <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />}
                        </div>
                        <p className="text-[11px] text-text-muted mt-1 leading-snug">
                          {ev.subtitulo}
                        </p>
                        <p className="text-[10px] text-text-muted mt-1 italic">
                          {ev.emisor === 'comprador' ? 'Lo emite el comprador (aquí se simula)' : 'Lo registra el vendedor'}
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={registrado || bloqueadoPorTitulo || Boolean(procesandoEvento)}
                        onClick={() => void handleRegistrarEvento(ev.codigo)}
                        className={`pointer-coarse:min-h-11 w-full py-1.5 px-2.5 rounded-lg text-[11px] font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                          registrado
                            ? 'bg-green-500/20 text-green-700 dark:text-green-300'
                            : 'bg-brand-600 hover:bg-brand-700 text-white'
                        }`}
                      >
                        {cargandoBtn ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : registrado ? (
                          <span>Registrado</span>
                        ) : (
                          <>
                            <Send className="w-3 h-3" />
                            <span>{ev.emisor === 'comprador' ? 'Simular' : 'Registrar'} {ev.codigo}</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Bitácora de eventos CUDE registrados */}
              {dianDoc.eventosRadian.length > 0 && (
                <div className="pt-2 space-y-1.5">
                  <span className="text-[11px] font-semibold text-text-muted block">
                    Historial inmutable de eventos RADIAN (CUDE SHA-384):
                  </span>
                  <div className="divide-y divide-border rounded-xl bg-bg/50 border border-border">
                    {dianDoc.eventosRadian.map((ev) => (
                      <div key={ev.id} className="p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px]">
                        <div>
                          <span className="font-mono font-semibold text-brand-500 mr-2">
                            [{ev.codigoEvento}]
                          </span>
                          <span className="font-medium text-text">{ev.descripcionEvento}</span>
                          <span className="text-text-muted ml-2 tabular-nums">
                            ({new Date(ev.fechaEvento).toLocaleString('es-CO')})
                          </span>
                        </div>
                        <span className="font-mono text-[10px] text-text-muted truncate max-w-[260px]" title={ev.cude}>
                          CUDE: {ev.cude.slice(0, 28)}...
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Pie de acciones + Simulación de Rechazo DIAN */}
            <div className="pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={emitiendo}
                onClick={() => void handleSimularRechazoDian()}
                className="px-3 py-2 rounded-xl bg-amber-500/12 hover:bg-amber-500/20 border border-amber-500/30 text-amber-700 dark:text-amber-300 text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 pointer-coarse:min-h-11"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Simular rechazo matemático DIAN (Regla FAU04)</span>
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => globalThis.print()}
                  className="px-3.5 py-2 rounded-xl superficie-control text-text font-medium inline-flex items-center gap-1.5 cursor-pointer pointer-coarse:min-h-11"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimir FE</span>
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-medium cursor-pointer pointer-coarse:min-h-11"
                >
                  Cerrar
                </button>
              </div>
            </div>
          </>
        ) : null}
      </div>
    </ModalVidrio>
  );
}
