import { desc, eq, inArray } from 'drizzle-orm';
import type {
  CalificacionCentralRiesgo,
  DecisionUnderwritingB2B,
  EstadoPagareElectronico,
  SolicitudCreditoUnderwritingDto,
} from '@inventa/contracts';
import type {
  CrearSolicitudUnderwritingDatos,
  ISolicitudCreditoB2BRepository,
  RegistrarFirmaPagareDatos,
} from '@inventa/core';
import type { Database } from '../../client.ts';
import {
  type SolicitudCreditoB2BRecord,
  solicitudes_credito_b2b,
} from '../../schema/b2b-colombia.schema.ts';

function mapSolicitudRow(row: SolicitudCreditoB2BRecord): SolicitudCreditoUnderwritingDto {
  const moraActiva = Number(row.mora_activa_dias_externa ?? 0);
  const moraHist = Number(row.mora_historica_dias_externa ?? 0);

  return {
    id: row.id_solicitud,
    clienteId: row.cliente_id,
    solicitadoPor: row.solicitado_por,
    habeasDataAceptado: row.habeas_data_aceptado === 1,
    habeasDataFecha: row.habeas_data_fecha.toISOString(),
    habeasDataIp: row.habeas_data_ip,
    habeasDataVersion: row.habeas_data_version,
    habeasDataSoporteReferencia: row.habeas_data_soporte_ref ?? null,
    representanteLegal: row.representante_legal_documento
      ? {
        nombre: row.representante_legal_nombre ?? '',
        documento: row.representante_legal_documento,
        correo: row.representante_legal_correo ?? '',
      }
      : null,
    documentoRutReferencia: row.documento_rut_ref,
    documentoCamaraComercioReferencia: row.documento_camara_comercio_ref,
    estadosFinancierosReferencia: row.estados_financieros_ref ?? null,
    gananciaNetaMensual: Number(row.ganancia_neta_mensual),
    antiguedadEmpresaMeses: Number(row.antiguedad_empresa_meses),
    plazoSolicitadoDias: Number(row.plazo_solicitado_dias),
    cupoBaseCapacidad: Number(row.cupo_base_capacidad),
    reporteCentral: {
      nitConsultado: '',
      nitBase: '',
      central: row.central_consultada,
      score: Number(row.score_externo),
      calificacion: row.calificacion_externa as CalificacionCentralRiesgo,
      diasMoraActiva: moraActiva,
      moraHistoricaMaximaDias: moraHist,
      obligacionesVigentesExternas: moraActiva > 0 ? 3 : 2,
      endeudamientoTotalCop: 0,
      reporteNegativoActivo: moraActiva > 30 || Number(row.score_externo) < 480,
      esNitSemillaDemo: row.es_nit_semilla_demo === 1,
      resumenEjecutivo: row.resumen_central,
      fechaConsulta: row.created_at.toISOString(),
    },
    scoring: {
      puntajeHistorialExterno100: Number(row.puntaje_externo_100),
      ponderadoExterno40: Number(row.ponderado_externo_40),
      puntajeComportamientoInterno100: Number(row.puntaje_interno_100),
      ponderadoInterno25: Number(row.ponderado_interno_25),
      puntajeCapacidadFinanciera100: Number(row.puntaje_capacidad_100),
      ponderadoCapacidad25: Number(row.ponderado_capacidad_25),
      puntajeAntiguedad100: Number(row.puntaje_antiguedad_100),
      ponderadoAntiguedad10: Number(row.ponderado_antiguedad_10),
      scorePonderadoFinal: Number(row.score_ponderado_final),
      knockoutDisparado: row.regla_knockout !== null && row.regla_knockout !== undefined,
      reglaKnockout: row.regla_knockout ?? null,
    },
    decision: row.decision as DecisionUnderwritingB2B,
    cupoOtorgado: Number(row.cupo_otorgado),
    plazoOtorgadoDias: Number(row.plazo_otorgado_dias),
    porcentajeCupoAplicado: Number(row.porcentaje_cupo_aplicado),
    justificacionDecision: row.justificacion_decision,
    pagare: {
      numeroPagare: row.pagare_numero ?? null,
      estado: row.pagare_estado as EstadoPagareElectronico,
      hashSha256: row.pagare_hash_sha256 ?? null,
      firmadoPorNombre: row.pagare_firmado_nombre ?? null,
      firmadoPorDocumento: row.pagare_firmado_documento ?? null,
      firmadoEn: row.pagare_firmado_en ? row.pagare_firmado_en.toISOString() : null,
      firmadoIp: row.pagare_firmado_ip ?? null,
    },
    createdAt: row.created_at.toISOString(),
  };
}

export class DrizzleSolicitudCreditoB2BRepository implements ISolicitudCreditoB2BRepository {
  constructor(private readonly db: Database) {}

  public async crear(
    datos: CrearSolicitudUnderwritingDatos,
  ): Promise<SolicitudCreditoUnderwritingDto> {
    await this.db.insert(solicitudes_credito_b2b).values({
      id_solicitud: datos.id,
      cliente_id: datos.clienteId,
      solicitado_por: datos.solicitadoPor,
      habeas_data_aceptado: datos.habeasDataAceptado ? 1 : 0,
      habeas_data_fecha: datos.habeasDataFecha,
      habeas_data_ip: datos.habeasDataIp,
      habeas_data_version: datos.habeasDataVersion,
      habeas_data_soporte_ref: datos.habeasDataSoporteReferencia,
      representante_legal_nombre: datos.representanteLegalNombre,
      representante_legal_documento: datos.representanteLegalDocumento,
      representante_legal_correo: datos.representanteLegalCorreo,
      documento_rut_ref: datos.documentoRutReferencia,
      documento_camara_comercio_ref: datos.documentoCamaraComercioReferencia,
      estados_financieros_ref: datos.estadosFinancierosReferencia,
      ganancia_neta_mensual: datos.gananciaNetaMensual.toFixed(2),
      antiguedad_empresa_meses: datos.antiguedadEmpresaMeses,
      plazo_solicitado_dias: datos.plazoSolicitadoDias,
      cupo_base_capacidad: datos.cupoBaseCapacidad.toFixed(2),
      central_consultada: datos.reporteCentral.central,
      score_externo: datos.reporteCentral.score,
      calificacion_externa: datos.reporteCentral.calificacion,
      mora_activa_dias_externa: datos.reporteCentral.diasMoraActiva,
      mora_historica_dias_externa: datos.reporteCentral.moraHistoricaMaximaDias,
      es_nit_semilla_demo: datos.reporteCentral.esNitSemillaDemo ? 1 : 0,
      resumen_central: datos.reporteCentral.resumenEjecutivo,
      puntaje_externo_100: datos.scoring.puntajeHistorialExterno100.toFixed(2),
      ponderado_externo_40: datos.scoring.ponderadoExterno40.toFixed(2),
      puntaje_interno_100: datos.scoring.puntajeComportamientoInterno100.toFixed(2),
      ponderado_interno_25: datos.scoring.ponderadoInterno25.toFixed(2),
      puntaje_capacidad_100: datos.scoring.puntajeCapacidadFinanciera100.toFixed(2),
      ponderado_capacidad_25: datos.scoring.ponderadoCapacidad25.toFixed(2),
      puntaje_antiguedad_100: datos.scoring.puntajeAntiguedad100.toFixed(2),
      ponderado_antiguedad_10: datos.scoring.ponderadoAntiguedad10.toFixed(2),
      score_ponderado_final: datos.scoring.scorePonderadoFinal.toFixed(2),
      regla_knockout: datos.scoring.reglaKnockout,
      decision: datos.decision,
      porcentaje_cupo_aplicado: datos.porcentajeCupoAplicado.toFixed(2),
      cupo_otorgado: datos.cupoOtorgado.toFixed(2),
      plazo_otorgado_dias: datos.plazoOtorgadoDias,
      justificacion_decision: datos.justificacionDecision,
      pagare_numero: datos.pagareNumero,
      pagare_estado: datos.pagareEstado,
      pagare_hash_sha256: datos.pagareHashSha256 ?? null,
      pagare_firmado_nombre: datos.pagareFirmadoNombre ?? null,
      pagare_firmado_documento: datos.pagareFirmadoDocumento ?? null,
      pagare_firmado_en: datos.pagareFirmadoEn ?? null,
      pagare_firmado_ip: datos.pagareFirmadoIp ?? null,
    });

    const creada = await this.obtenerPorId(datos.id);
    if (!creada) {
      throw new Error(`No se pudo recuperar la solicitud de underwriting creada: ${datos.id}`);
    }
    return {
      ...creada,
      reporteCentral: datos.reporteCentral,
    };
  }

  public async obtenerPorId(solicitudId: string): Promise<SolicitudCreditoUnderwritingDto | null> {
    const [row] = await this.db
      .select()
      .from(solicitudes_credito_b2b)
      .where(eq(solicitudes_credito_b2b.id_solicitud, solicitudId))
      .limit(1);
    return row ? mapSolicitudRow(row) : null;
  }

  public async listarPorCliente(
    clienteId: string,
    limite = 10,
  ): Promise<SolicitudCreditoUnderwritingDto[]> {
    const rows = await this.db
      .select()
      .from(solicitudes_credito_b2b)
      .where(eq(solicitudes_credito_b2b.cliente_id, clienteId))
      .orderBy(desc(solicitudes_credito_b2b.created_at))
      .limit(limite);
    return rows.map(mapSolicitudRow);
  }

  public async obtenerUltimasPorClientes(
    clienteIds: string[],
  ): Promise<Record<string, SolicitudCreditoUnderwritingDto>> {
    if (clienteIds.length === 0) return {};

    const rows = await this.db
      .select()
      .from(solicitudes_credito_b2b)
      .where(inArray(solicitudes_credito_b2b.cliente_id, clienteIds))
      .orderBy(desc(solicitudes_credito_b2b.created_at));

    const resultado: Record<string, SolicitudCreditoUnderwritingDto> = {};
    for (const row of rows) {
      if (!resultado[row.cliente_id]) {
        resultado[row.cliente_id] = mapSolicitudRow(row);
      }
    }
    return resultado;
  }

  public async registrarFirmaPagare(
    datos: RegistrarFirmaPagareDatos,
  ): Promise<SolicitudCreditoUnderwritingDto> {
    await this.db
      .update(solicitudes_credito_b2b)
      .set({
        pagare_estado: 'firmado',
        pagare_hash_sha256: datos.hashSha256,
        pagare_firmado_nombre: datos.firmadoPorNombre,
        pagare_firmado_documento: datos.firmadoPorDocumento,
        pagare_firmado_en: datos.firmadoEn,
        pagare_firmado_ip: datos.firmadoIp,
      })
      .where(eq(solicitudes_credito_b2b.id_solicitud, datos.solicitudId));

    const actualizada = await this.obtenerPorId(datos.solicitudId);
    if (!actualizada) {
      throw new Error(`No se encontró solicitud tras firma de pagaré: ${datos.solicitudId}`);
    }
    return actualizada;
  }
}
