'use client';

/**
 * UnderwritingSolicitudModal.tsx — Flujo integral de Solicitud de Crédito y Motor de Riesgo B2B:
 * 1. Autorización de Habeas Data (Ley 1266/2008 y Ley 1581/2012) otorgada por el REPRESENTANTE LEGAL
 *    (nombre, cédula, correo y soporte firmado). La IP que se guarda es solo la del equipo que registra.
 * 2. Referencia de soportes documentales obligatorios (RUT DIAN y Cámara de Comercio <= 30 días).
 * 3. Consulta al Adaptador de Central de Riesgo (Datacrédito / TransUnion Sandbox) con 3 NITs semilla.
 * 4. Matriz de Scoring ponderado (40% externo / 25% interno / 25% capacidad / 10% antigüedad) y Knock-out.
 * 5. Firma del Pagaré Electrónico por el MISMO representante legal con el OTP que llega a su correo
 *    (en Sandbox se acepta cualquier código de 4 a 6 dígitos distinto de 0000).
 */

import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  FileSignature,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { PLAZOS_CREDITO_DIAS } from '@inventa/contracts';
import { Insignia } from '@/components/Insignia';
import { formatCOP } from '@/lib/format/moneda';
import { ApiError } from '@/lib/api';
import { carterasService } from '../../api';
import type {
  ClienteDto,
  EmpresaB2BResumenDto,
  PlazoCreditoDias,
  ResultadoUnderwritingB2BDto,
} from '../../types';
import { ModalVidrio } from '../shared/ModalVidrio';

export interface UnderwritingClienteRef {
  id: string;
  nombreRazonSocial: string;
  tipoDocumento: string;
  numeroDocumento: string;
  gananciaNetaMensual?: number | null;
  antiguedadEmpresaMeses?: number | null;
  plazoCreditoDias?: number | null;
}

export interface UnderwritingSolicitudModalProps {
  open: boolean;
  empresa: UnderwritingClienteRef | EmpresaB2BResumenDto | ClienteDto | null;
  onClose: () => void;
  onCompletado?: (resultado: ResultadoUnderwritingB2BDto) => void;
}

export function UnderwritingSolicitudModal({
  open,
  empresa,
  onClose,
  onCompletado,
}: UnderwritingSolicitudModalProps) {
  const [ganancia, setGanancia] = useState<string>('45000000');
  const [antiguedad, setAntiguedad] = useState<string>('36');
  const [plazo, setPlazo] = useState<PlazoCreditoDias>(60);
  const [cupoSolicitado, setCupoSolicitado] = useState<string>('30000000');
  const [rutRef, setRutRef] = useState<string>('RUT-DIAN-2026-VIGENTE.pdf');
  const [camaraRef, setCamaraRef] = useState<string>('CCB-CERTIFICADO-EXISTENCIA-2026.pdf');
  const [estadosRef, setEstadosRef] = useState<string>('EEFF-AUDITADOS-NIIF-2025.pdf');
  const [habeasData, setHabeasData] = useState<boolean>(false);
  const [repNombre, setRepNombre] = useState<string>('');
  const [repDocumento, setRepDocumento] = useState<string>('');
  const [repCorreo, setRepCorreo] = useState<string>('');
  const [autorizacionRef, setAutorizacionRef] = useState<string>('AUTORIZACION-HABEAS-DATA-FIRMADA.pdf');

  const [otpCode, setOtpCode] = useState<string>('');
  const [aceptaPagare, setAceptaPagare] = useState<boolean>(false);

  const [evaluando, setEvaluando] = useState<boolean>(false);
  const [firmando, setFirmando] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ResultadoUnderwritingB2BDto | null>(null);

  useEffect(() => {
    if (open && empresa) {
      setGanancia(
        empresa.gananciaNetaMensual && empresa.gananciaNetaMensual > 0
          ? String(empresa.gananciaNetaMensual)
          : '45000000',
      );
      setAntiguedad(
        empresa.antiguedadEmpresaMeses !== null && empresa.antiguedadEmpresaMeses !== undefined
          ? String(empresa.antiguedadEmpresaMeses)
          : '36',
      );
      setPlazo(((empresa.plazoCreditoDias as PlazoCreditoDias) || 60) as PlazoCreditoDias);
      setCupoSolicitado('30000000');
      setHabeasData(false);
      setResultado(null);
      setErrorMsg(null);
      setOtpCode('');
      setAceptaPagare(false);
      setRepNombre('');
      setRepDocumento('');
      setRepCorreo('');
    }
  }, [open, empresa]);

  if (!empresa) return null;

  const handleEvaluar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!habeasData) {
      setErrorMsg(
        'Debes marcar la autorización expresa de Habeas Data (Ley 1266/2008 y Ley 1581/2012) antes de consultar centrales de riesgo.',
      );
      return;
    }
    if (!/^\d{5,12}$/.test(repDocumento.trim())) {
      setErrorMsg('Ingresa la cédula del representante legal (solo números). El NIT es de la empresa, no de la persona que autoriza.');
      return;
    }

    setEvaluando(true);
    try {
      const res = await carterasService.evaluarUnderwriting(empresa.id, {
        gananciaNetaMensual: Number(ganancia),
        antiguedadEmpresaMeses: Number(antiguedad || 24),
        plazoSolicitadoDias: plazo,
        cupoSolicitado: cupoSolicitado ? Number(cupoSolicitado) : undefined,
        habeasDataAceptado: true,
        habeasDataVersion: 'v1.0-Ley1266-1581',
        documentoRutReferencia: rutRef.trim(),
        documentoCamaraComercioReferencia: camaraRef.trim(),
        estadosFinancierosReferencia: estadosRef.trim() || undefined,
        representanteLegalNombre: repNombre.trim(),
        representanteLegalDocumento: repDocumento.trim(),
        representanteLegalCorreo: repCorreo.trim(),
        autorizacionHabeasDataReferencia: autorizacionRef.trim(),
      });
      setResultado(res);
      onCompletado?.(res);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Error al evaluar underwriting crediticio.',
      );
    } finally {
      setEvaluando(false);
    }
  };

  const handleFirmarPagare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resultado) return;
    setErrorMsg(null);

    if (!aceptaPagare) {
      setErrorMsg('Debes aceptar la suscripción del pagaré electrónico y su carta de instrucciones.');
      return;
    }

    setFirmando(true);
    try {
      const rep = resultado.solicitud.representanteLegal;
      const res = await carterasService.firmarPagareElectronico(resultado.solicitud.id, {
        firmanteNombre: (rep?.nombre ?? repNombre).trim(),
        firmanteDocumento: (rep?.documento ?? repDocumento).trim(),
        codigoOtpFirma: otpCode.trim(),
        aceptaTerminosPagare: true,
      });
      setResultado(res);
      onCompletado?.(res);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'No fue posible firmar el pagaré electrónico.',
      );
    } finally {
      setFirmando(false);
    }
  };

  const sol = resultado?.solicitud;

  return (
    <ModalVidrio
      open={open}
      onClose={onClose}
      locked={evaluando || firmando}
      title="Estudio de Riesgo B2B (Underwriting) y Pagaré Electrónico"
      description={`${empresa.nombreRazonSocial} · ${empresa.tipoDocumento} ${empresa.numeroDocumento}`}
      size="3xl"
    >
      <div className="space-y-5 text-xs font-sans">
        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/35 text-red-700 dark:text-red-300 flex items-start gap-2.5">
            <AlertOctagon className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Paso 1: Formulario de Solicitud + Habeas Data + Soportes */}
        {!sol && (
          <form onSubmit={handleEvaluar} className="space-y-4">
            <div className="p-3 rounded-xl superficie-control border border-brand-500/25 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] text-text-muted">
                <Sparkles className="w-4 h-4 text-brand-500 shrink-0" />
                <span>
                  Evaluación crediticia en línea con Central de Riesgo, capacidad de pago y cumplimiento Ley 1266/1581.
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-text-muted font-medium mb-1">
                  Ganancia neta mensual *
                </label>
                <input
                  type="number"
                  min={1}
                  step={500000}
                  value={ganancia}
                  onChange={(e) => setGanancia(e.target.value)}
                  className="w-full superficie-control rounded-xl px-3 py-2 text-text tabular-nums focus:outline-none"
                  required
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">
                  Cupo solicitado (COP)
                </label>
                <input
                  type="number"
                  min={1}
                  step={500000}
                  value={cupoSolicitado}
                  onChange={(e) => setCupoSolicitado(e.target.value)}
                  className="w-full superficie-control rounded-xl px-3 py-2 text-text tabular-nums focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">
                  Antigüedad (meses)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1200}
                  value={antiguedad}
                  onChange={(e) => setAntiguedad(e.target.value)}
                  className="w-full superficie-control rounded-xl px-3 py-2 text-text tabular-nums focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-text-muted font-medium mb-1">Plazo solicitado *</label>
                <select
                  value={plazo}
                  onChange={(e) => setPlazo(Number(e.target.value) as PlazoCreditoDias)}
                  className="w-full superficie-control rounded-xl px-3 py-2 text-text focus:outline-none cursor-pointer"
                >
                  {PLAZOS_CREDITO_DIAS.map((d) => (
                    <option key={d} value={d} className="bg-bg text-text">
                      {d} días
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Soportes documentales obligatorios */}
            <div className="p-4 rounded-xl superficie-control space-y-3">
              <p className="font-semibold text-text">
                Expediente Documental de Crédito (RUT y Cámara de Comercio)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">
                    Soporte RUT DIAN *
                  </label>
                  <input
                    type="text"
                    value={rutRef}
                    onChange={(e) => setRutRef(e.target.value)}
                    placeholder="Ej. RUT-2026-FIRMADO.pdf"
                    className="w-full superficie-control rounded-xl px-3 py-2 font-mono text-[11px] text-text focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">
                    Cámara de Comercio (&le; 30d) *
                  </label>
                  <input
                    type="text"
                    value={camaraRef}
                    onChange={(e) => setCamaraRef(e.target.value)}
                    placeholder="Ej. CCB-EXISTENCIA-2026.pdf"
                    className="w-full superficie-control rounded-xl px-3 py-2 font-mono text-[11px] text-text focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">
                    Estados Financieros NIIF
                  </label>
                  <input
                    type="text"
                    value={estadosRef}
                    onChange={(e) => setEstadosRef(e.target.value)}
                    placeholder="Opcional"
                    className="w-full superficie-control rounded-xl px-3 py-2 font-mono text-[11px] text-text focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Representante legal: es QUIEN autoriza el Habeas Data y QUIEN firmará el pagaré */}
            <div className="p-4 rounded-xl superficie-control space-y-3">
              <p className="font-semibold text-text">Representante legal de la empresa (quien autoriza y firma)</p>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-text-muted font-medium mb-1">Nombre completo *</label>
                  <input
                    type="text"
                    value={repNombre}
                    onChange={(e) => setRepNombre(e.target.value)}
                    placeholder="Ej. Carlos Andrés Mendoza"
                    className="w-full superficie-control rounded-xl px-3 py-2 text-text focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Cédula (C.C.) *</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={repDocumento}
                    onChange={(e) => setRepDocumento(e.target.value.replace(/\D/g, ''))}
                    placeholder="Solo números"
                    className="w-full superficie-control rounded-xl px-3 py-2 font-mono text-text focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Correo (recibe el OTP) *</label>
                  <input
                    type="email"
                    value={repCorreo}
                    onChange={(e) => setRepCorreo(e.target.value)}
                    placeholder="representante@empresa.co"
                    className="w-full superficie-control rounded-xl px-3 py-2 text-text focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-text-muted font-medium mb-1">Autorización firmada *</label>
                  <input
                    type="text"
                    value={autorizacionRef}
                    onChange={(e) => setAutorizacionRef(e.target.value)}
                    placeholder="Formato firmado / radicado"
                    className="w-full superficie-control rounded-xl px-3 py-2 font-mono text-[11px] text-text focus:outline-none"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Cláusula Habeas Data obligatoria */}
            <label className="flex items-start gap-3 p-4 rounded-xl bg-brand-500/8 border border-brand-500/30 cursor-pointer">
              <input
                type="checkbox"
                checked={habeasData}
                onChange={(e) => setHabeasData(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-brand-600 cursor-pointer shrink-0"
              />
              <div className="space-y-1">
                <span className="font-semibold text-text block">
                  Autorización expresa de Habeas Data Financiero (Ley 1266 de 2008 y Ley 1581 de 2012) *
                </span>
                <span className="text-[11px] text-text-muted leading-relaxed block">
                  Confirmo que el representante legal indicado arriba firmó la autorización para consultar y reportar el comportamiento crediticio de la empresa ante centrales de riesgo (Datacrédito / TransUnion). Se guarda quién autorizó, el soporte firmado, la fecha y hora, y la IP del equipo desde donde se registra.
                </span>
              </div>
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl superficie-control text-text-muted hover:text-text font-medium cursor-pointer pointer-coarse:min-h-11"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={evaluando}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-btn-primario-texto font-medium disabled:opacity-50 cursor-pointer shadow-sm shadow-brand-600/30 pointer-coarse:min-h-11"
              >
                {evaluando ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                <span>{evaluando ? 'Consultando Central de Riesgo...' : 'Ejecutar Estudio de Riesgo'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Paso 2: Dictamen del Motor de Riesgo + Matriz 40/25/25/10 + Pagaré Electrónico */}
        {sol && (
          <div className="space-y-4">
            {/* Tarjeta de Dictamen Principal */}
            <div
              className={`p-4 rounded-2xl border space-y-2 ${
                sol.decision === 'rechazado_knockout'
                  ? 'bg-red-500/10 border-red-500/35'
                  : sol.decision === 'aprobado_automatico'
                  ? 'bg-green-500/10 border-green-500/35'
                  : 'bg-amber-500/10 border-amber-500/35'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {sol.decision === 'rechazado_knockout' ? (
                    <Lock className="w-5 h-5 text-red-500" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                  )}
                  <h3 className="text-sm font-titulos font-semibold text-text">
                    {sol.decision === 'aprobado_automatico'
                      ? 'Aprobación Automática Triple A (100% Cupo · Plazo 60 días)'
                      : sol.decision === 'aprobado_condicionado'
                      ? 'Aprobación Condicionada — Riesgo Medio (50% Cupo · Plazo 30 días)'
                      : sol.decision === 'rechazado_knockout'
                      ? 'Rechazo Automático por Regla Knock-out (Solo Contado / Transferencia)'
                      : 'Escalamiento a Comité Super Admin'}
                  </h3>
                </div>
                <Insignia
                  variante={
                    sol.decision === 'rechazado_knockout'
                      ? 'danger'
                      : sol.decision === 'aprobado_automatico'
                      ? 'success'
                      : 'warning'
                  }
                  conPunto
                >
                  Score Ponderado: {sol.scoring.scorePonderadoFinal.toFixed(1)} / 100
                </Insignia>
              </div>

              <p className="text-xs text-text leading-relaxed">{sol.justificacionDecision}</p>

              <div className="pt-2 grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                <div className="p-2.5 rounded-xl bg-bg/60 border border-border">
                  <span className="text-text-muted block">Central / Score Bureau</span>
                  <strong className="font-mono text-sm text-text tabular-nums">
                    {sol.reporteCentral.score} ({sol.reporteCentral.calificacion})
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-bg/60 border border-border">
                  <span className="text-text-muted block">Cupo Otorgado</span>
                  <strong className="font-titulos text-sm text-brand-500 tabular-nums">
                    {formatCOP(sol.cupoOtorgado)}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-bg/60 border border-border">
                  <span className="text-text-muted block">Plazo Autorizado</span>
                  <strong className="font-mono text-sm text-text tabular-nums">
                    {sol.plazoOtorgadoDias > 0 ? `${sol.plazoOtorgadoDias} días` : 'Contado (0d)'}
                  </strong>
                </div>
                <div className="p-2.5 rounded-xl bg-bg/60 border border-border">
                  <span className="text-text-muted block">Autorizó (Habeas Data)</span>
                  <strong className="text-[11px] text-text truncate block">
                    {sol.representanteLegal
                      ? `${sol.representanteLegal.nombre} · C.C. ${sol.representanteLegal.documento}`
                      : 'Sin representante registrado'}
                  </strong>
                  <span className="text-[10px] font-mono text-text-muted block truncate">
                    IP de registro: {sol.habeasDataIp}
                  </span>
                </div>
              </div>
            </div>

            {/* Matriz Ponderada de Scoring (40% / 25% / 25% / 10%) */}
            <div className="p-4 rounded-xl superficie-control space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-text">
                  Matriz Ponderada de Scoring Crediticio B2B
                </span>
                <span className="text-[11px] font-mono text-text-muted">
                  {sol.reporteCentral.central}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <div className="p-2.5 rounded-xl bg-bg/50 border border-border">
                  <span className="text-[10px] uppercase text-text-muted block">
                    Historial Externo (40%)
                  </span>
                  <p className="font-mono font-semibold text-text tabular-nums mt-0.5">
                    {sol.scoring.ponderadoExterno40.toFixed(1)} pts{' '}
                    <span className="text-text-muted font-normal">
                      ({sol.scoring.puntajeHistorialExterno100}/100)
                    </span>
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-bg/50 border border-border">
                  <span className="text-[10px] uppercase text-text-muted block">
                    Comportamiento Interno (25%)
                  </span>
                  <p className="font-mono font-semibold text-text tabular-nums mt-0.5">
                    {sol.scoring.ponderadoInterno25.toFixed(1)} pts{' '}
                    <span className="text-text-muted font-normal">
                      ({sol.scoring.puntajeComportamientoInterno100}/100)
                    </span>
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-bg/50 border border-border">
                  <span className="text-[10px] uppercase text-text-muted block">
                    Capacidad Financiera (25%)
                  </span>
                  <p className="font-mono font-semibold text-text tabular-nums mt-0.5">
                    {sol.scoring.ponderadoCapacidad25.toFixed(1)} pts{' '}
                    <span className="text-text-muted font-normal">
                      ({sol.scoring.puntajeCapacidadFinanciera100}/100)
                    </span>
                  </p>
                </div>
                <div className="p-2.5 rounded-xl bg-bg/50 border border-border">
                  <span className="text-[10px] uppercase text-text-muted block">
                    Antigüedad Mercantil (10%)
                  </span>
                  <p className="font-mono font-semibold text-text tabular-nums mt-0.5">
                    {sol.scoring.ponderadoAntiguedad10.toFixed(1)} pts{' '}
                    <span className="text-text-muted font-normal">
                      ({sol.scoring.puntajeAntiguedad100}/100)
                    </span>
                  </p>
                </div>
              </div>

              {sol.scoring.reglaKnockout && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-[11px] font-medium">
                  Knock-out activado: {sol.scoring.reglaKnockout}
                </div>
              )}
            </div>

            {/* Formalización de Pagaré Electrónico Desmaterializado */}
            {sol.pagare.estado === 'pendiente_firma' && (
              <form
                onSubmit={handleFirmarPagare}
                className="p-4 rounded-2xl superficie-control border border-brand-500/35 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileSignature className="w-4 h-4 text-brand-500" />
                    <span className="font-semibold text-text">
                      Formalización de Pagaré Electrónico ({sol.pagare.numeroPagare})
                    </span>
                  </div>
                  <Insignia variante="warning" conPunto tamano="sm">
                    Pendiente firma OTP
                  </Insignia>
                </div>

                <p className="text-[11px] text-text-muted">
                  El pagaré respalda el cupo de{' '}
                  <strong className="text-text">{formatCOP(sol.cupoOtorgado)}</strong>. Lo firma el representante legal
                  {sol.representanteLegal ? (
                    <>
                      {' '}<strong className="text-text">{sol.representanteLegal.nombre}</strong> (C.C. {sol.representanteLegal.documento})
                      con el código OTP enviado a <strong className="text-text">{sol.representanteLegal.correo}</strong>
                    </>
                  ) : (
                    ' con el código OTP enviado a su correo'
                  )}
                  . El código lo digita ÉL, no el vendedor.
                </p>
                <p className="text-[10px] text-amber-600 dark:text-amber-300">
                  Sandbox: no se envía correo real; se acepta cualquier código de 4 a 6 dígitos distinto de 0000.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-text-muted font-medium mb-1">Firmante</label>
                    <p className="w-full superficie-control rounded-xl px-3 py-2 text-text">
                      {sol.representanteLegal
                        ? `${sol.representanteLegal.nombre} · C.C. ${sol.representanteLegal.documento}`
                        : 'Representante legal registrado en la solicitud'}
                    </p>
                  </div>
                  <div>
                    <label className="block text-text-muted font-medium mb-1">
                      Código OTP Firma *
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      className="w-full superficie-control rounded-xl px-3 py-2 font-mono font-semibold text-brand-500 focus:outline-none"
                      required
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[11px] text-text cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aceptaPagare}
                    onChange={(e) => setAceptaPagare(e.target.checked)}
                    className="h-4 w-4 rounded accent-brand-600 cursor-pointer"
                  />
                  <span>
                    Acepto suscribir el Pagaré Electrónico en Blanco y su Carta de Instrucciones conforme al Art. 622 del Código de Comercio.
                  </span>
                </label>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={firmando}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-green-600 hover:bg-green-700 text-white font-medium cursor-pointer disabled:opacity-50 pointer-coarse:min-h-11"
                  >
                    {firmando ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileSignature className="w-3.5 h-3.5" />
                    )}
                    <span>{firmando ? 'Firmando pagaré...' : 'Firmar pagaré'}</span>
                  </button>
                </div>
              </form>
            )}

            {sol.pagare.estado === 'firmado' && (
              <div className="p-4 rounded-2xl bg-green-500/10 border border-green-500/35 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-green-700 dark:text-green-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Pagaré {sol.pagare.numeroPagare} firmado
                    {sol.decision === 'pendiente_superadmin'
                      ? ' — falta la aprobación del Super Admin para activar el cupo'
                      : ' — cupo activo'}
                  </span>
                  <Insignia variante="success" tamano="sm">
                    SHA-256 Sellado
                  </Insignia>
                </div>
                <p className="text-[11px] font-mono text-text-muted break-all">
                  Huella criptográfica SHA-256: {sol.pagare.hashSha256}
                </p>
              </div>
            )}

            <div className="flex items-center justify-between pt-2 border-t border-border">
              <button
                type="button"
                onClick={() => setResultado(null)}
                className="px-3.5 py-2 rounded-xl superficie-control text-text-muted hover:text-text font-medium cursor-pointer pointer-coarse:min-h-11"
              >
                Nueva simulación
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-medium cursor-pointer pointer-coarse:min-h-11"
              >
                Finalizar y volver
              </button>
            </div>
          </div>
        )}
      </div>
    </ModalVidrio>
  );
}
