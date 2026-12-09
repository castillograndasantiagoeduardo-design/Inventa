import { DomainError, Result } from '@inventa/shared-kernel';
import { ResolverAlcanceSucursalUseCase } from '../../../autenticacion/application/use-cases/ResolverAlcanceSucursalUseCase.ts';
import {
  SucursalFueraDeAlcanceError,
  SucursalRequeridaError,
} from '../../../autenticacion/domain/errors/AlcanceErrors.ts';
import { RangoFechasInvalidoError } from '../../domain/errors/AdministracionErrors.ts';
import type {
  IMetricasAdminRepository,
  ResumenDevolucionesAnulaciones,
} from '../../domain/repositories/IMetricasAdminRepository.ts';

export interface ConsultarDevolucionesAnulacionesRequest {
  usuarioId: string;
  sucursalId?: number;
  desde?: Date;
  hasta?: Date;
  limite?: number;
}

export type ConsultarDevolucionesAnulacionesResponse = Result<
  ResumenDevolucionesAnulaciones,
  DomainError
>;

/**
 * Caso de uso para consultar el resumen y listado de devoluciones de venta y facturas anuladas
 * dentro de un rango de fechas, tanto globalmente como por sucursal.
 * Respeta RNF-ADM-04.
 */
export class ConsultarDevolucionesAnulacionesUseCase {
  constructor(
    private readonly resolverAlcance: ResolverAlcanceSucursalUseCase,
    private readonly metricasRepository: IMetricasAdminRepository,
  ) {}

  public async execute(
    request: ConsultarDevolucionesAnulacionesRequest,
  ): Promise<ConsultarDevolucionesAnulacionesResponse> {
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
        return Result.ok({
          totalDevoluciones: 0,
          montoTotalDevoluciones: 0,
          totalAnuladas: 0,
          montoTotalAnuladas: 0,
          devoluciones: [],
          anuladas: [],
        });
      }
      if (permitidas.length > 1) {
        return Result.fail(new SucursalRequeridaError());
      }
      sucursalId = permitidas[0];
    }

    if (!this.metricasRepository.obtenerDevolucionesAnulaciones) {
      return Result.ok({
        totalDevoluciones: 0,
        montoTotalDevoluciones: 0,
        totalAnuladas: 0,
        montoTotalAnuladas: 0,
        devoluciones: [],
        anuladas: [],
      });
    }

    const resumen = await this.metricasRepository.obtenerDevolucionesAnulaciones({
      sucursalId,
      desde: request.desde,
      hasta: request.hasta,
      limite: request.limite ?? 50,
    });

    return Result.ok(resumen);
  }
}
