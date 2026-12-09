import { DomainError, Result } from '@inventa/shared-kernel';
import type {
  ComparacionSucursalesDto,
  MetricasComparacionSucursalDto,
} from '@inventa/contracts';
import { ResolverAlcanceSucursalUseCase } from '../../../autenticacion/application/use-cases/ResolverAlcanceSucursalUseCase.ts';
import { SucursalFueraDeAlcanceError } from '../../../autenticacion/domain/errors/AlcanceErrors.ts';
import {
  RangoFechasInvalidoError,
  SucursalesComparacionIgualesError,
} from '../../domain/errors/AdministracionErrors.ts';
import { ConsultarRendimientoSucursalesUseCase } from './ConsultarRendimientoSucursalesUseCase.ts';
import { ListarEmpleadosUseCase } from './ListarEmpleadosUseCase.ts';
import { ConsultarAlertasStockUseCase } from './ConsultarAlertasStockUseCase.ts';

export interface CompararSucursalesRequest {
  usuarioId: string;
  sucursalAId: number;
  sucursalBId: number;
  sucursalANombre?: string;
  sucursalBNombre?: string;
  desde?: Date;
  hasta?: Date;
}

export type CompararSucursalesResponse = Result<ComparacionSucursalesDto, DomainError>;

/**
 * Caso de uso compositor para comparar lado a lado dos sucursales (E8):
 * - Ventas, facturas, ticket promedio y ganancia neta: compone `ConsultarRendimientoSucursalesUseCase`
 * - Personal activo e inactivo: compone `ListarEmpleadosUseCase`
 * - Alertas de stock bajo y productos agotados: compone `ConsultarAlertasStockUseCase`
 *
 * No duplica ninguna consulta SQL y valida el alcance de ambas sucursales con `ResolverAlcanceSucursalUseCase`.
 */
export class CompararSucursalesUseCase {
  constructor(
    private readonly resolverAlcance: ResolverAlcanceSucursalUseCase,
    private readonly consultarRendimiento: ConsultarRendimientoSucursalesUseCase,
    private readonly listarEmpleados: ListarEmpleadosUseCase,
    private readonly consultarAlertasStock: ConsultarAlertasStockUseCase,
  ) {}

  public async execute(request: CompararSucursalesRequest): Promise<CompararSucursalesResponse> {
    if (request.sucursalAId === request.sucursalBId) {
      return Result.fail(new SucursalesComparacionIgualesError());
    }

    if (request.desde && request.hasta && request.desde > request.hasta) {
      return Result.fail(new RangoFechasInvalidoError());
    }

    const alcance = await this.resolverAlcance.execute({ usuarioId: request.usuarioId });
    if (alcance.isFailure) return Result.fail(alcance.error);

    if (
      !alcance.value.permite(request.sucursalAId) ||
      !alcance.value.permite(request.sucursalBId)
    ) {
      return Result.fail(new SucursalFueraDeAlcanceError());
    }

    // 1. Rendimiento comercial de ambas sedes en 1 llamada compuesta
    const rendimientoRes = await this.consultarRendimiento.execute({
      usuarioId: request.usuarioId,
      sucursalIds: [request.sucursalAId, request.sucursalBId],
      desde: request.desde,
      hasta: request.hasta,
    });

    if (rendimientoRes.isFailure) {
      return Result.fail(rendimientoRes.error);
    }

    const rendA = rendimientoRes.value.find((r) => r.sucursalId === request.sucursalAId);
    const rendB = rendimientoRes.value.find((r) => r.sucursalId === request.sucursalBId);

    // 2. Personal de ambas sedes componiendo ListarEmpleadosUseCase
    const [empARes, empBRes] = await Promise.all([
      this.listarEmpleados.execute({ usuarioId: request.usuarioId, sucursalId: request.sucursalAId }),
      this.listarEmpleados.execute({ usuarioId: request.usuarioId, sucursalId: request.sucursalBId }),
    ]);

    if (empARes.isFailure) return Result.fail(empARes.error);
    if (empBRes.isFailure) return Result.fail(empBRes.error);

    const listaEmpA = empARes.value;
    const listaEmpB = empBRes.value;

    // 3. Alertas de stock bajo y agotados componiendo ConsultarAlertasStockUseCase
    const [alertasARes, alertasBRes] = await Promise.all([
      this.consultarAlertasStock.execute({
        usuarioId: request.usuarioId,
        sucursalId: request.sucursalAId,
        page: 1,
        limit: 500,
      }),
      this.consultarAlertasStock.execute({
        usuarioId: request.usuarioId,
        sucursalId: request.sucursalBId,
        page: 1,
        limit: 500,
      }),
    ]);

    if (alertasARes.isFailure) return Result.fail(alertasARes.error);
    if (alertasBRes.isFailure) return Result.fail(alertasBRes.error);

    const construirMetricasSede = (
      id: number,
      nombreFallback: string | undefined,
      rend: typeof rendA,
      empleados: typeof listaEmpA,
      alertas: typeof alertasARes.value,
    ): MetricasComparacionSucursalDto => {
      const personalActivo = empleados.filter((e) => e.isActive).length;
      const personalInactivo = empleados.length - personalActivo;
      const productosAgotados = alertas.items.filter((a) => a.stockActual <= 0).length;

      return {
        sucursalId: id,
        nombreSucursal: rend?.nombreSucursal ?? nombreFallback ?? `Sucursal #${id}`,
        totalVentas: rend?.totalVentas ?? 0,
        totalFacturas: rend?.totalFacturas ?? 0,
        ticketPromedio: rend?.ticketPromedio ?? 0,
        gananciaNeta: rend?.gananciaNeta ?? 0,
        personalTotal: empleados.length,
        personalActivo,
        personalInactivo,
        alertasStockBajo: alertas.total,
        productosAgotados,
      };
    };

    const sucursalA = construirMetricasSede(
      request.sucursalAId,
      request.sucursalANombre,
      rendA,
      listaEmpA,
      alertasARes.value,
    );
    const sucursalB = construirMetricasSede(
      request.sucursalBId,
      request.sucursalBNombre,
      rendB,
      listaEmpB,
      alertasBRes.value,
    );

    return Result.ok({
      sucursalA,
      sucursalB,
      diferencias: {
        diferenciaVentas: Number((sucursalA.totalVentas - sucursalB.totalVentas).toFixed(2)),
        diferenciaFacturas: sucursalA.totalFacturas - sucursalB.totalFacturas,
        diferenciaTicketPromedio: Number(
          (sucursalA.ticketPromedio - sucursalB.ticketPromedio).toFixed(2),
        ),
        diferenciaPersonalActivo: sucursalA.personalActivo - sucursalB.personalActivo,
        diferenciaAlertasStock: sucursalA.alertasStockBajo - sucursalB.alertasStockBajo,
      },
    });
  }
}
