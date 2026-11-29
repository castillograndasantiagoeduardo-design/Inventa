import { DomainError, Result } from '@inventa/shared-kernel';
import type {
  EstadoPagareElectronico,
  PlazoCreditoDias,
  ResultadoUnderwritingB2BDto,
} from '@inventa/contracts';
import type { IClienteRepository } from '../../domain/repositories/IClienteRepository.ts';
import type { ICarteraRepository } from '../../domain/repositories/ICarteraRepository.ts';
import type { ISolicitudCreditoB2BRepository } from '../../domain/repositories/ISolicitudCreditoB2BRepository.ts';
import type { ICentralRiesgoGateway } from '../ports/ICentralRiesgoGateway.ts';
import type { IPagareElectronicoGateway } from '../ports/IPagareElectronicoGateway.ts';
import {
  ClienteNoEncontradoError,
  ClienteRequeridoParaVentaB2BError,
  DecisionCreditoInvalidaError,
  HabeasDataRequeridoError,
  SoportesCreditoIncompletosError,
} from '../../domain/errors/FacturacionErrors.ts';
import { ValidadorNitDian } from '../../domain/services/ValidadorNitDian.ts';
import { MotorScoringUnderwritingB2B } from '../../domain/services/MotorScoringUnderwritingB2B.ts';
import type { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
  ACCIONES_AUDITORIA,
  type ActorAuditoria,
  ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

export interface EvaluarUnderwritingCreditoRequest {
  clienteId: string;
  gananciaNetaMensual: number;
  antiguedadEmpresaMeses: number;
  plazoSolicitadoDias: PlazoCreditoDias;
  cupoSolicitado?: number;
  habeasDataAceptado: boolean;
  habeasDataVersion?: string;
  documentoRutReferencia: string;
  documentoCamaraComercioReferencia: string;
  estadosFinancierosReferencia?: string | null;
  observacionFinanciera?: string | null;
  autoFirmarPagareDemo?: boolean;
  actor: ActorAuditoria;
}

export class EvaluarUnderwritingCreditoB2BUseCase {
  constructor(
    private readonly clienteRepository: IClienteRepository,
    private readonly solicitudRepository: ISolicitudCreditoB2BRepository,
    private readonly centralRiesgoGateway: ICentralRiesgoGateway,
    private readonly pagareGateway: IPagareElectronicoGateway,
    private readonly auditor: IAuditor,
    private readonly carteraRepository?: ICarteraRepository,
  ) {}

  public async execute(
    request: EvaluarUnderwritingCreditoRequest,
  ): Promise<Result<ResultadoUnderwritingB2BDto, DomainError>> {
    if (!request.habeasDataAceptado) {
      return Result.fail(new HabeasDataRequeridoError());
    }

    const rutRef = request.documentoRutReferencia?.trim() ?? '';
    const camaraRef = request.documentoCamaraComercioReferencia?.trim() ?? '';
    if (rutRef.length < 4 || camaraRef.length < 4) {
      return Result.fail(new SoportesCreditoIncompletosError());
    }

    const cliente = await this.clienteRepository.findById(request.clienteId);
    if (!cliente) {
      return Result.fail(new ClienteNoEncontradoError());
    }
    if (!cliente.esB2B) {
      return Result.fail(
        new ClienteRequeridoParaVentaB2BError(
          'El motor de riesgo y underwriting B2B aplica exclusivamente a empresas corporativas (B2B).',
        ),
      );
    }

    const validacionNit = ValidadorNitDian.validarDocumentoClienteB2B(
      cliente.tipoDocumento,
      cliente.numeroDocumento,
      { permitirFixturesSandbox: true, exigirGuionDv: cliente.numeroDocumento.includes('-') },
    );
    if (validacionNit.isFailure) {
      return Result.fail(validacionNit.error);
    }

    const nitBase =
      validacionNit.value?.nitBase ??
      cliente.numeroDocumento.split('-')[0].replace(/\D/g, '');

    // Consultar comportamiento histórico interno del cliente en Inventa
    let creditosPagadosCount = 0;
    let creditosEnMoraActivaCount = 0;
    let diasMoraHistoricaMaximaInterna = 0;

    if (this.carteraRepository) {
      const historico = await this.carteraRepository.listarCreditosPorCliente(cliente.id);
      for (const c of historico) {
        if (c.estaPagado) creditosPagadosCount++;
        const moraActual = c.diasMora();
        if (moraActual >= 1) creditosEnMoraActivaCount++;
        if (moraActual > diasMoraHistoricaMaximaInterna) {
          diasMoraHistoricaMaximaInterna = moraActual;
        }
      }
    }

    // Consultar Central de Riesgo externa (vía Puerto / Adaptador)
    const reporteCentral = await this.centralRiesgoGateway.consultarHistorialCrediticio({
      nitCompleto: cliente.numeroDocumento,
      nitBase,
      razonSocial: cliente.nombreRazonSocial,
    });

    // Ejecutar matriz de scoring ponderado (40% externo / 25% interno / 25% capacidad / 10% antigüedad)
    const evaluacion = MotorScoringUnderwritingB2B.evaluar({
      reporteCentral,
      gananciaNetaMensual: request.gananciaNetaMensual,
      antiguedadEmpresaMeses: request.antiguedadEmpresaMeses,
      plazoSolicitadoDias: request.plazoSolicitadoDias,
      cupoSolicitado: request.cupoSolicitado,
      comportamientoInterno: {
        creditosPagadosCount,
        creditosEnMoraActivaCount,
        diasMoraHistoricaMaximaInterna,
      },
    });

    const ahora = new Date();
    const ipCliente = request.actor.ip ?? '127.0.0.1';
    const solicitudId = crypto.randomUUID();

    let pagareNumero: string | null = null;
    let pagareEstado: EstadoPagareElectronico = 'no_requerido';
    let pagareHashSha256: string | null = null;
    let pagareFirmadoNombre: string | null = null;
    let pagareFirmadoDocumento: string | null = null;
    let pagareFirmadoEn: Date | null = null;
    let pagareFirmadoIp: string | null = null;
    let creditoOperativoInmediato = false;

    if (evaluacion.requierePagareElectronico && evaluacion.cupoOtorgado > 0) {
      const pagareGen = await this.pagareGateway.generarPagareEnBlanco({
        solicitudId,
        clienteDocumento: cliente.numeroDocumento,
        clienteRazonSocial: cliente.nombreRazonSocial,
        cupoOtorgado: evaluacion.cupoOtorgado,
        plazoDias: evaluacion.plazoOtorgadoDias,
      });
      pagareNumero = pagareGen.numeroPagare;
      pagareEstado = 'pendiente_firma';

      if (request.autoFirmarPagareDemo && (evaluacion.decision === 'aprobado_automatico' || evaluacion.decision === 'aprobado_condicionado')) {
        const firmaAuto = await this.pagareGateway.firmarPagareConOtp({
          numeroPagare: pagareNumero,
          clienteDocumento: cliente.numeroDocumento,
          cupoOtorgado: evaluacion.cupoOtorgado,
          firmanteNombre: `Rep. Legal ${cliente.nombreRazonSocial}`,
          firmanteDocumento: nitBase,
          codigoOtp: '999999',
          ipFirmante: ipCliente,
          fechaFirma: ahora,
        });
        if (firmaAuto.valido && firmaAuto.hashSha256) {
          pagareEstado = 'firmado';
          pagareHashSha256 = firmaAuto.hashSha256;
          pagareFirmadoNombre = `Rep. Legal ${cliente.nombreRazonSocial}`;
          pagareFirmadoDocumento = nitBase;
          pagareFirmadoEn = ahora;
          pagareFirmadoIp = ipCliente;
          creditoOperativoInmediato = true;
        }
      }
    }

    const solicitudGuardada = await this.solicitudRepository.crear({
      id: solicitudId,
      clienteId: cliente.id,
      solicitadoPor: request.actor.usuarioId,
      habeasDataAceptado: true,
      habeasDataFecha: ahora,
      habeasDataIp: ipCliente,
      habeasDataVersion: request.habeasDataVersion ?? 'v1.0-Ley1266-1581',
      documentoRutReferencia: rutRef,
      documentoCamaraComercioReferencia: camaraRef,
      estadosFinancierosReferencia: request.estadosFinancierosReferencia?.trim() || null,
      gananciaNetaMensual: request.gananciaNetaMensual,
      antiguedadEmpresaMeses: request.antiguedadEmpresaMeses,
      plazoSolicitadoDias: request.plazoSolicitadoDias,
      cupoBaseCapacidad: evaluacion.cupoBaseCapacidad,
      reporteCentral,
      scoring: evaluacion.scoring,
      decision: evaluacion.decision,
      porcentajeCupoAplicado: evaluacion.porcentajeCupoAplicado,
      cupoOtorgado: evaluacion.cupoOtorgado,
      plazoOtorgadoDias: evaluacion.plazoOtorgadoDias,
      justificacionDecision: evaluacion.justificacionDecision,
      pagareNumero,
      pagareEstado,
      pagareHashSha256,
      pagareFirmadoNombre,
      pagareFirmadoDocumento,
      pagareFirmadoEn,
      pagareFirmadoIp,
    });

    if (!this.clienteRepository.solicitarCredito || !this.clienteRepository.decidirCredito) {
      return Result.fail(
        new DecisionCreditoInvalidaError('Repositorio de clientes sin soporte completo de crédito B2B.'),
      );
    }

    const nivelRiesgo =
      evaluacion.decision === 'aprobado_automatico'
        ? 'bajo'
        : evaluacion.decision === 'aprobado_condicionado'
        ? 'medio'
        : 'alto';

    await this.clienteRepository.solicitarCredito(cliente.id, {
      gananciaNetaMensual: request.gananciaNetaMensual,
      antiguedadEmpresaMeses: request.antiguedadEmpresaMeses,
      plazoCreditoDias: evaluacion.plazoOtorgadoDias > 0 ? evaluacion.plazoOtorgadoDias : request.plazoSolicitadoDias,
      cupoCreditoSugerido: evaluacion.cupoOtorgado,
      nivelRiesgoCredito: nivelRiesgo,
      estadoCredito: 'pendiente_aprobacion',
      observacionFinanciera: request.observacionFinanciera?.trim() || `Underwriting ${solicitudId.slice(0, 8)} — Score ${reporteCentral.score}`,
    });

    let clienteActualizado = await this.clienteRepository.findById(cliente.id);

    if (evaluacion.decision === 'rechazado_knockout') {
      clienteActualizado = await this.clienteRepository.decidirCredito(cliente.id, {
        creditoHabilitado: false,
        estadoCredito: 'rechazado',
        cupoCreditoAprobado: 0,
        plazoCreditoDias: 0,
        creditoAprobadoPor: request.actor.usuarioId,
        creditoAprobadoEn: ahora,
        motivoDecisionCredito: evaluacion.justificacionDecision.slice(0, 255),
      });
    } else if (creditoOperativoInmediato) {
      clienteActualizado = await this.clienteRepository.decidirCredito(cliente.id, {
        creditoHabilitado: true,
        estadoCredito: 'aprobado',
        cupoCreditoAprobado: evaluacion.cupoOtorgado,
        plazoCreditoDias: evaluacion.plazoOtorgadoDias,
        creditoAprobadoPor: request.actor.usuarioId,
        creditoAprobadoEn: ahora,
        motivoDecisionCredito: evaluacion.justificacionDecision.slice(0, 255),
      });
    }

    const clienteFinal = clienteActualizado ?? cliente;

    await this.auditor.registrar({
      actor: request.actor,
      accion: ACCIONES_AUDITORIA.CREAR,
      entidad: ENTIDADES_AUDITORIA.SOLICITUDES_CREDITO_B2B,
      entidadId: solicitudGuardada.id,
      detalles: {
        despues: {
          clienteId: cliente.id,
          habeasDataFecha: ahora.toISOString(),
          habeasDataIp: ipCliente,
          scoreExterno: reporteCentral.score,
          scorePonderadoFinal: evaluacion.scoring.scorePonderadoFinal,
          decision: evaluacion.decision,
          cupoOtorgado: evaluacion.cupoOtorgado,
          plazoOtorgadoDias: evaluacion.plazoOtorgadoDias,
          pagareNumero,
          pagareEstado,
        },
      },
    });

    const jsonCliente = clienteFinal.toJSON();
    return Result.ok({
      solicitud: solicitudGuardada,
      cliente: {
        ...jsonCliente,
        creditoAprobadoEn: jsonCliente.creditoAprobadoEn
          ? jsonCliente.creditoAprobadoEn.toISOString()
          : null,
      },
      creditoOperativoInmediato,
    });
  }
}
