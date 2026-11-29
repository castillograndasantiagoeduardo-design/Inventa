import { DomainError, Result } from '@inventa/shared-kernel';
import type { AbonoCreditoDto, CreditoB2BDto } from '@inventa/contracts';
import type { ICarteraRepository } from '../../domain/repositories/ICarteraRepository.ts';
import {
  CreditoB2BNoEncontradoError,
  CreditoYaPagadoError,
  MontoSuperaSaldoError,
  PagoInvalidoError,
} from '../../domain/errors/FacturacionErrors.ts';
import type { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
  ACCIONES_AUDITORIA,
  type ActorAuditoria,
  ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

export interface RegistrarAbonoCreditoRequest {
  creditoId: string;
  monto: number;
  reteFuentePracticada?: number;
  reteIvaPracticada?: number;
  reteIcaPracticada?: number;
  certificadoRetencionRef?: string | null;
  pagarInteresesMora?: boolean;
  actor: ActorAuditoria;
}

export interface RegistrarAbonoCreditoResultado {
  abono: AbonoCreditoDto;
  credito: CreditoB2BDto;
}

/**
 * Caso de uso administrativo para registrar un abono directo sobre una obligación de cartera B2B.
 *
 * Reglas de negocio:
 * - Solo el Administrador de Sucursal o Super Admin ejecuta este caso de uso (permiso `facturacion:registrar-abono-credito`).
 * - Valida que el crédito exista, no esté pagado y que `0 < monto <= saldo`.
 * - Aplica el abono atómicamente vía Unit of Work: inserta en `abonos_credito_b2b`, descuenta
 *   el saldo en `creditos_b2b` (marcando `pagado` si llega a 0) y libera `cupo_credito_utilizado` del cliente.
 * - Registra auditoría `{ antes, despues }` en `abonos_credito_b2b`.
 */
export class RegistrarAbonoCreditoUseCase {
  constructor(
    private readonly carteraRepository: ICarteraRepository,
    private readonly auditor: IAuditor,
  ) {}

  public async execute(
    request: RegistrarAbonoCreditoRequest,
  ): Promise<Result<RegistrarAbonoCreditoResultado, DomainError>> {
    const credito = await this.carteraRepository.obtenerCreditoPorId(request.creditoId);
    if (!credito) {
      return Result.fail(new CreditoB2BNoEncontradoError());
    }

    if (credito.estaPagado) {
      return Result.fail(new CreditoYaPagadoError());
    }

    const montoEfectivo = Math.round(Number(request.monto ?? 0) * 100) / 100;
    const reteFuente = Math.max(0, Math.round(Number(request.reteFuentePracticada ?? 0) * 100) / 100);
    const reteIva = Math.max(0, Math.round(Number(request.reteIvaPracticada ?? 0) * 100) / 100);
    const reteIca = Math.max(0, Math.round(Number(request.reteIcaPracticada ?? 0) * 100) / 100);
    const totalRetenciones = Math.round((reteFuente + reteIva + reteIca) * 100) / 100;
    const totalCruce = Math.round((montoEfectivo + totalRetenciones) * 100) / 100;

    if (!Number.isFinite(montoEfectivo) || montoEfectivo < 0 || totalCruce <= 0) {
      return Result.fail(
        new PagoInvalidoError('El cruce de pago (efectivo + retenciones practicadas) debe ser mayor a $0.'),
      );
    }

    const liqMora = credito.liquidarMora();
    const interesMoraExigible =
      request.pagarInteresesMora !== false ? liqMora.interesesMoraCausados : 0;

    // Imputación legal (Art. 1653 C.C.): el pago en efectivo cubre primero intereses de mora causados sobre capital
    const interesMoraCobrado = Math.min(montoEfectivo, interesMoraExigible);
    const efectivoAPrincipal = Math.round((montoEfectivo - interesMoraCobrado) * 100) / 100;
    const abonoAlSaldo = Math.round((efectivoAPrincipal + totalRetenciones) * 100) / 100;

    const maximoPermitido = Math.round((credito.saldo + interesMoraExigible) * 100) / 100;
    if (totalCruce > maximoPermitido + 0.01) {
      return Result.fail(new MontoSuperaSaldoError(maximoPermitido, totalCruce));
    }

    if (abonoAlSaldo <= 0 && interesMoraCobrado <= 0) {
      return Result.fail(new PagoInvalidoError('El monto aplicado debe ser mayor a $0.'));
    }

    // Si solo cubrió intereses y 0 principal, evitamos violar chk_abonos_credito_monto (> 0) exigiendo mínimo $1 a principal o registrando el monto total
    const montoAplicado = Math.min(credito.saldo, Math.max(0.01, abonoAlSaldo));
    const proporcionCapital =
      credito.saldo > 0 ? Math.min(1, credito.saldoCapital / credito.saldo) : 1;
    const capitalAmortizado = Math.min(
      credito.saldoCapital,
      Math.round(montoAplicado * proporcionCapital * 100) / 100,
    );

    const resultado = await this.carteraRepository.registrarAbonoAtomico({
      creditoId: credito.id,
      clienteId: credito.clienteId,
      monto: montoAplicado,
      registradoPor: request.actor.usuarioId,
      avisoId: null,
      montoEfectivo,
      reteFuentePracticada: reteFuente,
      reteIvaPracticada: reteIva,
      reteIcaPracticada: reteIca,
      certificadoRetencionRef: request.certificadoRetencionRef?.trim() || null,
      interesMoraCobrado,
      capitalAmortizado,
    });

    await this.auditor.registrar({
      actor: request.actor,
      accion: ACCIONES_AUDITORIA.CREAR,
      entidad: ENTIDADES_AUDITORIA.ABONOS_CREDITO_B2B,
      entidadId: resultado.abono.id,
      detalles: {
        antes: {
          saldoCredito: credito.saldo,
          estadoCredito: credito.estadoPersistido,
          cupoUtilizadoCliente: resultado.cupoUtilizadoAntes,
        },
        despues: {
          creditoId: credito.id,
          clienteId: credito.clienteId,
          montoAbono: montoAplicado,
          saldoCredito: resultado.creditoActualizado.saldo,
          estadoCredito: resultado.creditoActualizado.estadoPersistido,
          cupoUtilizadoCliente: resultado.cupoUtilizadoDespues,
        },
      },
    });

    return Result.ok({
      abono: resultado.abono,
      credito: resultado.creditoActualizado.toDTO(),
    });
  }
}
