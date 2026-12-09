import { DomainError, Result } from '@inventa/shared-kernel';
import type { ResultadoUnderwritingB2BDto } from '@inventa/contracts';
import type { IClienteRepository } from '../../domain/repositories/IClienteRepository.ts';
import type { ISolicitudCreditoB2BRepository } from '../../domain/repositories/ISolicitudCreditoB2BRepository.ts';
import type { IPagareElectronicoGateway } from '../ports/IPagareElectronicoGateway.ts';
import {
  ClienteNoEncontradoError,
  DecisionCreditoInvalidaError,
  PagareElectronicoInvalidoError,
  SolicitudCreditoNoEncontradaError,
} from '../../domain/errors/FacturacionErrors.ts';
import type { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
  ACCIONES_AUDITORIA,
  type ActorAuditoria,
  ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

export interface FirmarPagareElectronicoRequest {
  solicitudId: string;
  firmanteNombre: string;
  firmanteDocumento: string;
  codigoOtpFirma: string;
  aceptaTerminosPagare: boolean;
  actor: ActorAuditoria;
}

export class FirmarPagareElectronicoUseCase {
  constructor(
    private readonly solicitudRepository: ISolicitudCreditoB2BRepository,
    private readonly clienteRepository: IClienteRepository,
    private readonly pagareGateway: IPagareElectronicoGateway,
    private readonly auditor: IAuditor,
  ) {}

  public async execute(
    request: FirmarPagareElectronicoRequest,
  ): Promise<Result<ResultadoUnderwritingB2BDto, DomainError>> {
    if (!request.aceptaTerminosPagare) {
      return Result.fail(
        new PagareElectronicoInvalidoError(
          'Debes aceptar expresamente los términos del pagaré electrónico y su carta de instrucciones.',
        ),
      );
    }

    const solicitud = await this.solicitudRepository.obtenerPorId(request.solicitudId);
    if (!solicitud) {
      return Result.fail(new SolicitudCreditoNoEncontradaError());
    }

    if (solicitud.pagare.estado === 'firmado') {
      return Result.fail(
        new PagareElectronicoInvalidoError('Este pagaré electrónico ya fue firmado y formalizado.'),
      );
    }

    if (solicitud.pagare.estado !== 'pendiente_firma' || !solicitud.pagare.numeroPagare) {
      return Result.fail(
        new PagareElectronicoInvalidoError(
          'La solicitud actual no tiene un pagaré electrónico pendiente de firma.',
        ),
      );
    }

    // El pagaré lo firma la PERSONA que representa legalmente a la empresa (cédula), no la empresa (NIT)
    // ni el vendedor. Debe ser el mismo representante que otorgó la autorización de Habeas Data.
    const documentoFirmante = request.firmanteDocumento.trim();
    if (!/^\d{5,12}$/.test(documentoFirmante)) {
      return Result.fail(
        new PagareElectronicoInvalidoError(
          'El firmante debe identificarse con la cédula del representante legal (solo dígitos). El NIT es de la empresa, no de la persona que firma.',
        ),
      );
    }
    if (solicitud.representanteLegal && solicitud.representanteLegal.documento !== documentoFirmante) {
      return Result.fail(
        new PagareElectronicoInvalidoError(
          `Solo puede firmar el representante legal registrado en la solicitud (C.C. ${solicitud.representanteLegal.documento}).`,
        ),
      );
    }

    const cliente = await this.clienteRepository.findById(solicitud.clienteId);
    if (!cliente) {
      return Result.fail(new ClienteNoEncontradoError());
    }

    const ahora = new Date();
    // IP del dispositivo donde el representante digitó el OTP (en firma asistida, el equipo del vendedor).
    const ipFirmante = request.actor.ip ?? 'no-disponible';

    const firma = await this.pagareGateway.firmarPagareConOtp({
      numeroPagare: solicitud.pagare.numeroPagare,
      clienteDocumento: cliente.numeroDocumento,
      cupoOtorgado: solicitud.cupoOtorgado,
      firmanteNombre: request.firmanteNombre,
      firmanteDocumento: request.firmanteDocumento,
      codigoOtp: request.codigoOtpFirma,
      ipFirmante,
      fechaFirma: ahora,
    });

    if (!firma.valido || !firma.hashSha256) {
      return Result.fail(
        new PagareElectronicoInvalidoError(
          firma.motivoError ?? 'No se pudo validar el código OTP de firma del pagaré.',
        ),
      );
    }

    const solicitudActualizada = await this.solicitudRepository.registrarFirmaPagare({
      solicitudId: solicitud.id,
      hashSha256: firma.hashSha256,
      firmadoPorNombre: request.firmanteNombre.trim(),
      firmadoPorDocumento: request.firmanteDocumento.trim(),
      firmadoEn: ahora,
      firmadoIp: ipFirmante,
    });

    let clienteActualizado = cliente;
    const activaCupoAutomaticamente =
      solicitud.decision === 'aprobado_automatico' ||
      solicitud.decision === 'aprobado_condicionado';

    if (activaCupoAutomaticamente) {
      if (!this.clienteRepository.decidirCredito) {
        return Result.fail(new DecisionCreditoInvalidaError());
      }
      clienteActualizado = await this.clienteRepository.decidirCredito(cliente.id, {
        creditoHabilitado: true,
        estadoCredito: 'aprobado',
        cupoCreditoAprobado: solicitud.cupoOtorgado,
        plazoCreditoDias: solicitud.plazoOtorgadoDias,
        creditoAprobadoPor: request.actor.usuarioId,
        creditoAprobadoEn: ahora,
        motivoDecisionCredito:
          `${solicitud.justificacionDecision} Formalizado con Pagaré ${solicitud.pagare.numeroPagare}.`.slice(
            0,
            255,
          ),
      });
    }

    await this.auditor.registrar({
      actor: request.actor,
      accion: ACCIONES_AUDITORIA.EDITAR,
      entidad: ENTIDADES_AUDITORIA.SOLICITUDES_CREDITO_B2B,
      entidadId: solicitud.id,
      detalles: {
        antes: { pagareEstado: solicitud.pagare.estado, creditoHabilitado: cliente.creditoHabilitado },
        despues: {
          pagareEstado: 'firmado',
          pagareNumero: solicitud.pagare.numeroPagare,
          pagareHashSha256: firma.hashSha256,
          creditoHabilitado: clienteActualizado.creditoHabilitado,
          cupoCreditoAprobado: clienteActualizado.cupoCreditoAprobado,
          plazoCreditoDias: clienteActualizado.plazoCreditoDias,
        },
      },
    });

    const jsonCliente = clienteActualizado.toJSON();
    return Result.ok({
      solicitud: solicitudActualizada,
      cliente: {
        ...jsonCliente,
        creditoAprobadoEn: jsonCliente.creditoAprobadoEn
          ? jsonCliente.creditoAprobadoEn.toISOString()
          : null,
      },
      creditoOperativoInmediato: clienteActualizado.creditoHabilitado,
    });
  }
}
