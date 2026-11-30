import { DomainError, Result } from '@inventa/shared-kernel';
import { ResolverAlcanceSucursalUseCase } from '../../../autenticacion/application/use-cases/ResolverAlcanceSucursalUseCase.ts';
import {
  SucursalFueraDeAlcanceError,
  SucursalRequeridaError,
} from '../../../autenticacion/domain/errors/AlcanceErrors.ts';
import { RangoFechasInvalidoError } from '../../domain/errors/AdministracionErrors.ts';
import type {
  IMetricasAdminRepository,
  ItemRankingVendedor,
} from '../../domain/repositories/IMetricasAdminRepository.ts';

export interface ConsultarRankingVendedoresRequest {
  usuarioId: string;
  sucursalId?: number;
  desde?: Date;
  hasta?: Date;
  limite?: number;
}

export type ConsultarRankingVendedoresResponse = Result<ItemRankingVendedor[], DomainError>;

/**
 * Caso de uso para obtener el ranking de vendedores o cajeros según su volumen de ventas netas
 * y cantidad de facturas emitidas en una sucursal o a nivel global.
 * Respeta RNF-ADM-04: Super Admin puede consultar global o por sede; usuarios no globales solo su alcance.
 */
export class ConsultarRankingVendedoresUseCase {
  constructor(
    private readonly resolverAlcance: ResolverAlcanceSucursalUseCase,
    private readonly metricasRepository: IMetricasAdminRepository,
  ) {}

  public async execute(
    request: ConsultarRankingVendedoresRequest,
  ): Promise<ConsultarRankingVendedoresResponse> {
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

    if (!this.metricasRepository.obtenerRankingVendedores) {
      return Result.ok([]);
    }

    const vendedores = await this.metricasRepository.obtenerRankingVendedores({
      sucursalId,
      desde: request.desde,
      hasta: request.hasta,
      limite: request.limite ?? 10,
    });

    return Result.ok(vendedores);
  }
}
