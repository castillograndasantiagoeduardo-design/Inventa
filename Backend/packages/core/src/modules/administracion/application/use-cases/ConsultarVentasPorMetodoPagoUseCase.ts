import { DomainError, Result } from '@inventa/shared-kernel';
import { ResolverAlcanceSucursalUseCase } from '../../../autenticacion/application/use-cases/ResolverAlcanceSucursalUseCase.ts';
import {
  SucursalFueraDeAlcanceError,
  SucursalRequeridaError,
} from '../../../autenticacion/domain/errors/AlcanceErrors.ts';
import { RangoFechasInvalidoError } from '../../domain/errors/AdministracionErrors.ts';
import type {
  IMetricasAdminRepository,
  ItemVentaMetodoPago,
} from '../../domain/repositories/IMetricasAdminRepository.ts';

export interface ConsultarVentasPorMetodoPagoRequest {
  usuarioId: string;
  sucursalId?: number;
  desde?: Date;
  hasta?: Date;
}

export type ConsultarVentasPorMetodoPagoResponse = Result<ItemVentaMetodoPago[], DomainError>;

/**
 * Caso de uso para obtener el desglose de ventas netas agrupadas por método de pago
 * (efectivo, tarjeta, transferencia, crédito corporativo), global o por sucursal.
 * Respeta RNF-ADM-04.
 */
export class ConsultarVentasPorMetodoPagoUseCase {
  constructor(
    private readonly resolverAlcance: ResolverAlcanceSucursalUseCase,
    private readonly metricasRepository: IMetricasAdminRepository,
  ) {}

  public async execute(
    request: ConsultarVentasPorMetodoPagoRequest,
  ): Promise<ConsultarVentasPorMetodoPagoResponse> {
    if (request.desde && request.hasta && request.desde > request.hasta) {
      return Result.fail(new RangoFechasInvalidoError());
    }

    const alcance = await this.resolverAlcance.execute({ usuarioId: request.usuarioId });
    if (alcance.isFailure) return Result.fail(alcance.error);

    let sucursalId = request.sucursalId;

    if (sucursalId !== undefined) {
      if (!alcance.value.permite(sucursalId)) {
        return Result.fail(new SucursalFueraDeAlcanceError());
      }
    } else if (!alcance.value.esGlobal) {
      const permitidas = alcance.value.sucursalesPermitidas();
      if (!permitidas || permitidas.length === 0) {
        return Result.ok([]);
      }
      if (permitidas.length > 1) {
        return Result.fail(new SucursalRequeridaError());
      }
      sucursalId = permitidas[0];
    }

    if (!this.metricasRepository.obtenerVentasPorMetodoPago) {
      return Result.ok([]);
    }

    const desglose = await this.metricasRepository.obtenerVentasPorMetodoPago({
      sucursalId,
      desde: request.desde,
      hasta: request.hasta,
    });

    return Result.ok(desglose);
  }
}
