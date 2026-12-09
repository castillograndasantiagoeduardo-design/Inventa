import { DomainError, Result } from '@inventa/shared-kernel';
import type { Cliente } from '../../domain/entities/Cliente.ts';
import type { ICarteraRepository } from '../../domain/repositories/ICarteraRepository.ts';
import {
  ClienteBloqueadoPorMoraError,
  CreditoNoHabilitadoError,
  CupoCreditoInsuficienteError,
} from '../../domain/errors/FacturacionErrors.ts';

/**
 * Regla única de habilitación de una venta a crédito corporativo B2B.
 *
 * Se ejecuta en LOS TRES momentos del flujo (cotizar, avalar y facturar) porque entre un paso
 * y otro el cliente puede caer en mora o consumir su cupo con otra factura:
 * 1. Bloqueo automático desde el día +1 de mora en cualquier obligación (cupo efectivo = $0).
 * 2. Crédito aprobado y habilitado (solo se logra con Underwriting + pagaré firmado).
 * 3. Cupo disponible suficiente para el total con IVA.
 */
export async function verificarCreditoDisponibleB2B(
  cliente: Cliente,
  totalOperacion: number,
  carteraRepository?: ICarteraRepository,
): Promise<Result<void, DomainError>> {
  let moraMax = cliente.diasMoraActivaMax;
  if (typeof carteraRepository?.obtenerDiasMoraMaximaActivaCliente === 'function') {
    moraMax = Math.max(moraMax, await carteraRepository.obtenerDiasMoraMaximaActivaCliente(cliente.id));
  } else if (typeof carteraRepository?.listarCreditosPorCliente === 'function') {
    const creditos = await carteraRepository.listarCreditosPorCliente(cliente.id);
    moraMax = creditos.reduce((max, c) => Math.max(max, c.diasMora()), moraMax);
  }

  if (moraMax >= 1 || cliente.bloqueadoPorMora) {
    return Result.fail(new ClienteBloqueadoPorMoraError(Math.max(1, moraMax)));
  }
  if (!cliente.puedePagarConCredito) {
    return Result.fail(new CreditoNoHabilitadoError());
  }
  if (!cliente.tieneCupoDisponible(totalOperacion)) {
    return Result.fail(new CupoCreditoInsuficienteError(cliente.cupoCreditoDisponible, totalOperacion));
  }
  return Result.ok(undefined);
}
