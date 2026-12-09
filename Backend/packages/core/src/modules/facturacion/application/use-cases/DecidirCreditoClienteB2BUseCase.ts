import { DomainError, Result } from '@inventa/shared-kernel';
import type { PlazoCreditoDias } from '@inventa/contracts';
import { Cliente } from '../../domain/entities/Cliente.ts';
import { IClienteRepository } from '../../domain/repositories/IClienteRepository.ts';
import type { ISolicitudCreditoB2BRepository } from '../../domain/repositories/ISolicitudCreditoB2BRepository.ts';
import {
  ClienteNoEncontradoError,
  DecisionCreditoInvalidaError,
} from '../../domain/errors/FacturacionErrors.ts';
import { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
  ACCIONES_AUDITORIA,
  ActorAuditoria,
  ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

export interface DecidirCreditoClienteB2BRequest {
  clienteId: string;
  decision: 'aprobar' | 'rechazar';
  cupoAprobado?: number;
  plazoCreditoDias?: PlazoCreditoDias;
  motivo?: string;
  actor: ActorAuditoria;
}

export type DecidirCreditoClienteB2BResponse = Result<Cliente, DomainError>;

/**
 * Caso de uso exclusivo del Super Admin para autorizar (y liberar) o rechazar
 * el cupo de crédito corporativo de un cliente B2B.
 */
export class DecidirCreditoClienteB2BUseCase {
  constructor(
    private readonly clienteRepository: IClienteRepository,
    private readonly auditor: IAuditor,
    private readonly solicitudRepository?: ISolicitudCreditoB2BRepository,
  ) {}

  public async execute(
    request: DecidirCreditoClienteB2BRequest,
  ): Promise<DecidirCreditoClienteB2BResponse> {
    const cliente = await this.clienteRepository.findById(request.clienteId);
    if (!cliente) {
      return Result.fail(new ClienteNoEncontradoError());
    }
    if (!cliente.esB2B) {
      return Result.fail(
        new DecisionCreditoInvalidaError('Solo los clientes corporativos (B2B) pueden tener cupo de crédito.'),
      );
    }

    const aprobar = request.decision === 'aprobar';
    const cupoSolicitado = aprobar
      ? (request.cupoAprobado ?? cliente.cupoCreditoSugerido)
      : 0;

    if (aprobar && (!cupoSolicitado || cupoSolicitado <= 0)) {
      return Result.fail(
        new DecisionCreditoInvalidaError('Para aprobar el crédito debes definir un cupo mayor a 0.'),
      );
    }

    if (request.decision === 'rechazar' && (!request.motivo || request.motivo.trim().length < 5)) {
      return Result.fail(
        new DecisionCreditoInvalidaError('Para rechazar el crédito debes indicar un motivo (mínimo 5 caracteres).'),
      );
    }

    // Regla: el Super Admin decide SOLO sobre un estudio de crédito (Underwriting) existente.
    // No puede otorgar cupo sin Habeas Data + Central de Riesgo + pagaré firmado, ni contra un knock-out.
    if (aprobar && this.solicitudRepository) {
      const [ultima] = await this.solicitudRepository.listarPorCliente(cliente.id, 1);
      if (!ultima) {
        return Result.fail(
          new DecisionCreditoInvalidaError(
            'No hay estudio de crédito (Underwriting) para esta empresa. Primero debe hacerse la solicitud con Habeas Data y consulta a centrales.',
          ),
        );
      }
      if (ultima.decision === 'rechazado_knockout') {
        return Result.fail(
          new DecisionCreditoInvalidaError(
            'El último estudio de crédito disparó una regla knock-out (reporte negativo o score crítico): no se puede aprobar cupo.',
          ),
        );
      }
      if (ultima.pagare.estado !== 'firmado') {
        return Result.fail(
          new DecisionCreditoInvalidaError(
            'El pagaré electrónico aún no está firmado por el representante legal: no se puede liberar el cupo.',
          ),
        );
      }
      if (cupoSolicitado > ultima.cupoBaseCapacidad) {
        return Result.fail(
          new DecisionCreditoInvalidaError(
            `El cupo ($${cupoSolicitado.toLocaleString('es-CO')}) supera la capacidad de pago calculada en el estudio ($${ultima.cupoBaseCapacidad.toLocaleString('es-CO')}).`,
          ),
        );
      }
    }

    if (!this.clienteRepository.decidirCredito) {
      return Result.fail(
        new DecisionCreditoInvalidaError('El repositorio actual no soporta gestión de cupos de crédito.'),
      );
    }

    const ahora = new Date();
    const cupoFinal = aprobar ? Math.round(cupoSolicitado * 100) / 100 : 0;

    const actualizado = await this.clienteRepository.decidirCredito(cliente.id, {
      creditoHabilitado: aprobar,
      estadoCredito: aprobar ? 'aprobado' : 'rechazado',
      cupoCreditoAprobado: cupoFinal,
      plazoCreditoDias: request.plazoCreditoDias ?? cliente.plazoCreditoDias ?? 30,
      creditoAprobadoPor: request.actor.usuarioId,
      creditoAprobadoEn: ahora,
      motivoDecisionCredito: request.motivo?.trim() || null,
    });

    await this.auditor.registrar({
      actor: request.actor,
      accion: ACCIONES_AUDITORIA.EDITAR,
      entidad: ENTIDADES_AUDITORIA.CLIENTES,
      entidadId: actualizado.id,
      detalles: {
        antes: {
          creditoHabilitado: cliente.creditoHabilitado,
          estadoCredito: cliente.estadoCredito,
          cupoCreditoAprobado: cliente.cupoCreditoAprobado,
        },
        despues: {
          creditoHabilitado: actualizado.creditoHabilitado,
          estadoCredito: actualizado.estadoCredito,
          cupoCreditoAprobado: actualizado.cupoCreditoAprobado,
          plazoCreditoDias: actualizado.plazoCreditoDias,
          motivoDecisionCredito: actualizado.motivoDecisionCredito,
        },
      },
    });

    return Result.ok(actualizado);
  }
}
