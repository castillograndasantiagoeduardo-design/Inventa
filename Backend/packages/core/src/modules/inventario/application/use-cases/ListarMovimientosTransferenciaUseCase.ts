import { DomainError, Result } from '@inventa/shared-kernel';
import type {
  DireccionTransferencia,
  ItemMovimientoTransferenciaDTO,
  MovimientosTransferenciaPaginadosResponse,
} from '@inventa/contracts';
import type { IMovimientoInventarioRepository } from '../../domain/repositories/IMovimientoInventarioRepository.ts';
import type { ISucursalRepository } from '../../../administracion/domain/repositories/ISucursalRepository.ts';
import type { ResolverAlcanceSucursalUseCase } from '../../../autenticacion/application/use-cases/ResolverAlcanceSucursalUseCase.ts';
import { SucursalFueraDeAlcanceError } from '../../../autenticacion/domain/errors/AlcanceErrors.ts';
import { ReferenciaInvalidaError } from '../../domain/errors/InventarioErrors.ts';
import type { ActorAuditoria } from '../../../auditoria/domain/entities/LogAuditoria.ts';

export interface ListarMovimientosTransferenciaRequest {
  sucursalId: number;
  direccion?: DireccionTransferencia;
  texto?: string;
  productoId?: string;
  desde?: Date;
  hasta?: Date;
  limit: number;
  offset: number;
  actor: ActorAuditoria;
}

export type ListarMovimientosTransferenciaResult = Result<
  MovimientosTransferenciaPaginadosResponse,
  DomainError
>;

const REGEX_MOTIVO_TRANSFERENCIA = /^Transferencia (a|desde) sucursal (\d+)(?::\s*(.*))?$/i;

export function parsearMotivoTransferencia(motivo?: string | null): {
  contraparteSucursalId: number | null;
  observacion: string | null;
} {
  if (!motivo) {
    return { contraparteSucursalId: null, observacion: null };
  }

  const coincidencia = REGEX_MOTIVO_TRANSFERENCIA.exec(motivo.trim());
  if (!coincidencia) {
    return { contraparteSucursalId: null, observacion: motivo.trim() || null };
  }

  const idParseado = Number(coincidencia[2]);
  const contraparteSucursalId =
    Number.isInteger(idParseado) && idParseado > 0 ? idParseado : null;
  const observacionLimpia = coincidencia[3]?.trim() || null;

  return {
    contraparteSucursalId,
    observacion: observacionLimpia,
  };
}

/**
 * Caso de uso: ListarMovimientosTransferenciaUseCase (RF-ADM-B18)
 *
 * Consulta el historial paginado de movimientos de transferencia (enviadas y recibidas)
 * de una sucursal autorizada, resolviendo los nombres legibles de las sedes de origen
 * y destino sin requerir tablas adicionales en base de datos.
 * Es de solo lectura y respeta el aislamiento de sede (RNF-ADM-04).
 */
export class ListarMovimientosTransferenciaUseCase {
  constructor(
    private readonly movimientoRepository: IMovimientoInventarioRepository,
    private readonly sucursalRepository: ISucursalRepository,
    private readonly resolverAlcance?: ResolverAlcanceSucursalUseCase,
  ) {}

  public async execute(
    request: ListarMovimientosTransferenciaRequest,
  ): Promise<ListarMovimientosTransferenciaResult> {
    if (
      typeof request.sucursalId !== 'number' ||
      !Number.isInteger(request.sucursalId) ||
      request.sucursalId <= 0
    ) {
      return Result.fail(
        new ReferenciaInvalidaError('El id de sucursal debe ser un entero positivo.'),
      );
    }

    if (this.resolverAlcance) {
      const alcanceResult = await this.resolverAlcance.execute({
        usuarioId: request.actor.usuarioId,
      });
      if (alcanceResult.isFailure) {
        return Result.fail(alcanceResult.error);
      }
      if (!alcanceResult.value.permite(request.sucursalId)) {
        return Result.fail(new SucursalFueraDeAlcanceError());
      }
    }

    const direccion = request.direccion ?? 'todas';
    const tipoFiltro =
      direccion === 'enviadas'
        ? 'transferencia_salida'
        : direccion === 'recibidas'
          ? 'transferencia_entrada'
          : 'transferencia';

    const [kardexRes, sucursales] = await Promise.all([
      this.movimientoRepository.consultarKardex({
        sucursalId: request.sucursalId,
        productoId: request.productoId,
        texto: request.texto,
        tipo: tipoFiltro,
        desde: request.desde,
        hasta: request.hasta,
        limit: request.limit,
        offset: request.offset,
      }),
      this.sucursalRepository.listar(),
    ]);

    const mapaSucursales = new Map<number, string>(
      sucursales.map((s) => [s.id, s.nombre]),
    );

    const items: ItemMovimientoTransferenciaDTO[] = kardexRes.items.map((mov) => {
      const esEnviada = mov.tipo === 'salida';
      const { contraparteSucursalId, observacion } = parsearMotivoTransferencia(mov.motivo);
      const nombreSedeActual =
        mov.sucursalNombre ||
        mapaSucursales.get(mov.sucursalId) ||
        `Sucursal #${mov.sucursalId}`;
      const nombreContraparte = contraparteSucursalId
        ? mapaSucursales.get(contraparteSucursalId) || `Sucursal #${contraparteSucursalId}`
        : 'Otra sucursal';

      return {
        id: mov.id,
        productoId: mov.productoId,
        productoNombre: mov.productoNombre || 'Producto',
        productoSku: mov.productoSku || '',
        direccion: esEnviada ? 'enviada' : 'recibida',
        sucursalOrigenId: esEnviada ? mov.sucursalId : contraparteSucursalId,
        sucursalOrigenNombre: esEnviada ? nombreSedeActual : nombreContraparte,
        sucursalDestinoId: esEnviada ? contraparteSucursalId : mov.sucursalId,
        sucursalDestinoNombre: esEnviada ? nombreContraparte : nombreSedeActual,
        cantidad: mov.cantidad,
        observacion,
        usuarioId: mov.usuarioId,
        usuarioNombre: mov.usuarioNombre ?? null,
        fecha: mov.fecha,
      };
    });

    return Result.ok({
      items,
      total: kardexRes.total,
      limit: request.limit,
      offset: request.offset,
    });
  }
}
