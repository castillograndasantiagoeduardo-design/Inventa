import { DomainError, Result } from '@inventa/shared-kernel';
import type { AvisoPrevioLey2157Dto } from '@inventa/contracts';
import type { ICarteraRepository } from '../../domain/repositories/ICarteraRepository.ts';
import type { IClienteRepository } from '../../domain/repositories/IClienteRepository.ts';
import {
  AvisoLey2157NoProcedeError,
  ClienteNoEncontradoError,
  CreditoB2BNoEncontradoError,
} from '../../domain/errors/FacturacionErrors.ts';
import type { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
  ACCIONES_AUDITORIA,
  type ActorAuditoria,
  ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

export interface EnviarAvisoPrevioLey2157Request {
  creditoId: string;
  actor: ActorAuditoria;
}

export class EnviarAvisoPrevioLey2157UseCase {
  constructor(
    private readonly carteraRepository: ICarteraRepository,
    private readonly clienteRepository: IClienteRepository,
    private readonly auditor: IAuditor,
  ) {}

  public async execute(
    request: EnviarAvisoPrevioLey2157Request,
  ): Promise<Result<AvisoPrevioLey2157Dto, DomainError>> {
    const credito = await this.carteraRepository.obtenerCreditoPorId(request.creditoId);
    if (!credito) {
      return Result.fail(new CreditoB2BNoEncontradoError());
    }

    if (credito.estaPagado) {
      return Result.fail(
        new AvisoLey2157NoProcedeError('La obligación ya fue pagada; no procede aviso previo de reporte.'),
      );
    }

    const diasMora = credito.diasMora();
    if (diasMora <= 0) {
      return Result.fail(
        new AvisoLey2157NoProcedeError(
          'La obligación se encuentra vigente al día; la comunicación previa Ley 2157 solo procede sobre obligaciones en mora.',
        ),
      );
    }

    if (!this.carteraRepository.registrarAvisoLey2157) {
      return Result.fail(
        new AvisoLey2157NoProcedeError('Repositorio de cartera sin soporte para registro de Ley 2157.'),
      );
    }

    const cliente = await this.clienteRepository.findById(credito.clienteId);
    if (!cliente) {
      return Result.fail(new ClienteNoEncontradoError());
    }

    // Si aún no tenía fecha de aviso, se registra en la fecha de referencia efectiva del crédito
    const fechaAviso = credito.avisoLey2157Fecha ?? credito.fechaReferenciaEfectiva(new Date());
    const actualizado = credito.avisoLey2157Fecha
      ? credito
      : await this.carteraRepository.registrarAvisoLey2157(credito.id, fechaAviso);

    const dto = actualizado.toDTO();
    const evalLey = actualizado.evaluarLey2157();

    const textoLegalNotificacion = [
      `COMUNICACIÓN PREVIA AL REPORTE EN CENTRALES DE RIESGO (ART. 12 LEY 1266 DE 2008 — MODIFICADO POR LEY 2157 DE 2021)`,
      `Señores: ${cliente.nombreRazonSocial} (${cliente.tipoDocumento} ${cliente.numeroDocumento}).`,
      `Les informamos que la obligación asociada a la Factura #${actualizado.facturaConsecutivo} presenta ${dto.diasMora} día(s) de mora con un saldo pendiente de $${dto.saldo.toLocaleString('es-CO')} COP (Capital base: $${(dto.saldoCapital ?? dto.saldo).toLocaleString('es-CO')} COP; Intereses moratorios causados sobre capital sin superar usura: $${(dto.interesesMoraCausados ?? 0).toLocaleString('es-CO')} COP).`,
      `A partir de la presente notificación cuentan con un término legal de VEINTE (20) DÍAS CALENDARIO para efectuar el pago o controvertir la obligación antes de proceder con el reporte ante Datacrédito Experian y TransUnion.`,
    ].join(' ');

    if (!credito.avisoLey2157Fecha) {
      await this.auditor.registrar({
        actor: request.actor,
        accion: ACCIONES_AUDITORIA.EDITAR,
        entidad: ENTIDADES_AUDITORIA.CREDITOS_B2B,
        entidadId: actualizado.id,
        detalles: {
          antes: { avisoLey2157Estado: 'sin_aviso', avisoLey2157Fecha: null },
          despues: {
            avisoLey2157Estado: evalLey.estado,
            avisoLey2157Fecha: fechaAviso.toISOString(),
            diasMora: dto.diasMora,
          },
        },
      });
    }

    return Result.ok({
      creditoId: actualizado.id,
      clienteId: cliente.id,
      clienteNombre: cliente.nombreRazonSocial,
      clienteDocumento: cliente.numeroDocumento,
      facturaConsecutivo: actualizado.facturaConsecutivo,
      saldoPendiente: dto.saldo,
      saldoCapital: dto.saldoCapital ?? dto.saldo,
      interesesMoraCausados: dto.interesesMoraCausados ?? 0,
      diasMora: dto.diasMora,
      fechaEnvioAviso: fechaAviso.toISOString(),
      fechaHabilitacionReporteCentrales: (
        evalLey.fechaHabilitacionReporte ?? new Date(fechaAviso.getTime() + 20 * 86_400_000)
      ).toISOString(),
      diasCalendarioTranscurridos: evalLey.diasCalendarioTranscurridos ?? 0,
      diasCalendarioRestantes: evalLey.diasCalendarioRestantes ?? 20,
      estado: evalLey.estado,
      textoLegalNotificacion,
    });
  }
}
