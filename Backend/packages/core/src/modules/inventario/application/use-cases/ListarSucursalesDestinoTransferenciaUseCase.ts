import { DomainError, Result } from '@inventa/shared-kernel';
import type { SucursalDestinoTransferenciaDTO } from '@inventa/contracts';
import type { ISucursalRepository } from '../../../administracion/domain/repositories/ISucursalRepository.ts';
import { ReferenciaInvalidaError } from '../../domain/errors/InventarioErrors.ts';

export interface ListarSucursalesDestinoTransferenciaRequest {
  sucursalOrigenId: number;
}

export type ListarSucursalesDestinoTransferenciaResult = Result<
  SucursalDestinoTransferenciaDTO[],
  DomainError
>;

/**
 * Caso de uso: ListarSucursalesDestinoTransferenciaUseCase (RF-ADM-B18)
 *
 * Devuelve el catálogo liviano de sucursales ACTIVAS elegibles como destino
 * para una transferencia de mercancía, excluyendo la sucursal de origen.
 *
 * Permite al Administrador de Sucursal (que posee `inventario:registrar-movimiento`
 * pero no `administracion:gestionar-sucursales`) elegir la sede destino sin
 * exponer datos administrativos sensibles. Es de solo lectura y no requiere auditoría.
 */
export class ListarSucursalesDestinoTransferenciaUseCase {
  constructor(private readonly sucursalRepository: ISucursalRepository) {}

  public async execute(
    request: ListarSucursalesDestinoTransferenciaRequest,
  ): Promise<ListarSucursalesDestinoTransferenciaResult> {
    if (
      typeof request.sucursalOrigenId !== 'number' ||
      !Number.isInteger(request.sucursalOrigenId) ||
      request.sucursalOrigenId <= 0
    ) {
      return Result.fail(
        new ReferenciaInvalidaError(
          'El id de sucursal origen debe ser un entero positivo.',
        ),
      );
    }

    const sucursales = await this.sucursalRepository.listar();

    const destinos: SucursalDestinoTransferenciaDTO[] = sucursales
      .filter((s) => s.isActive && s.id !== request.sucursalOrigenId)
      .map((s) => ({
        id: s.id,
        nombre: s.nombre,
      }));

    return Result.ok(destinos);
  }
}
