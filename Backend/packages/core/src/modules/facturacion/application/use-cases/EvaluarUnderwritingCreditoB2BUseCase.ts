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
  RolNoAutorizadoCrearClienteB2BError,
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
  representanteLegalNombre: string;
  representanteLegalDocumento: string;
  representanteLegalCorreo: string;
  autorizacionHabeasDataReferencia: string;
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
    // El cajero de mostrador no puede pedir estudios de crédito corporativo (regla traída de main).
    if (
      Array.isArray(request.actor.permisos) &&
      !request.actor.permisos.includes('facturacion:vender-b2b') &&
      !request.actor.permisos.includes('facturacion:cotizar-b2b') &&
      !request.actor.permisos.includes('facturacion:aprobar-credito-b2b')
    ) {
      return Result.fail(
        new RolNoAutorizadoCrearClienteB2BError(
          'El rol de cajero de mostrador no está autorizado para solicitar estudios de crédito corporativo B2B.',
        ),
      );
    }

    if (!request.habeasDataAceptado) {
      return Result.fail(new HabeasDataRequeridoError());
    }

    // La autorización la otorga el representante legal (titular), con soporte firmado.
    const representanteNombre = request.representanteLegalNombre?.trim() ?? '';
    const representanteDocumento = request.representanteLegalDocumento?.trim() ?? '';
    const representanteCorreo = request.representanteLegalCorreo?.trim() ?? '';
    const autorizacionRef = request.autorizacionHabeasDataReferencia?.trim() ?? '';
    if (
      representanteNombre.length < 3 ||
      !/^\d{5,12}$/.test(representanteDocumento) ||
      !representanteCorreo.includes('@') ||
      autorizacionRef.length < 4
    ) {
      return Result.fail(
        new HabeasDataRequeridoError(
          'La autorización de Habeas Data debe otorgarla el representante legal: registra su nombre, cédula, correo y el soporte firmado.',
        ),
      );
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
      { exigirGuionDv: cliente.numeroDocumento.includes('-') },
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
    // IP del equipo desde el que se REGISTRA la solicitud (normalmente el del vendedor).
    // La prueba de la autorización es el soporte firmado por el representante legal.
    const ipRegistro = request.actor.ip ?? 'no-disponible';
    const solicitudId = crypto.randomUUID();

    // El cupo NUNCA queda operativo en este paso: el pagaré lo firma después el representante legal
    // con el OTP que le llega a SU correo (FirmarPagareElectronicoUseCase).
    let pagareNumero: string | null = null;
    let pagareEstado: EstadoPagareElectronico = 'no_requerido';
    const creditoOperativoInmediato = false;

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
    }

    const solicitudGuardada = await this.solicitudRepository.crear({
      id: solicitudId,
      clienteId: cliente.id,
      solicitadoPor: request.actor.usuarioId,
      habeasDataAceptado: true,
      habeasDataFecha: ahora,
      habeasDataIp: ipRegistro,
      habeasDataVersion: request.habeasDataVersion ?? 'v1.0-Ley1266-1581',
      habeasDataSoporteReferencia: autorizacionRef,
      representanteLegalNombre: representanteNombre,
      representanteLegalDocumento: representanteDocumento,
      representanteLegalCorreo: representanteCorreo,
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
          habeasDataIpRegistro: ipRegistro,
          habeasDataSoporte: autorizacionRef,
          representanteLegalDocumento: representanteDocumento,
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
