import { DomainError, Result } from '@inventa/shared-kernel';
import { CotizacionB2B, CotizacionB2BItem } from '../../domain/entities/CotizacionB2B.ts';
import type { MedioPago } from '../../domain/entities/FacturaPago.ts';
import {
  ClienteNoEncontradoError,
  ClienteRequeridoParaVentaB2BError,
  PagoInvalidoError,
} from '../../domain/errors/FacturacionErrors.ts';
import { OperadorSinSucursalError } from '../../domain/errors/TurnoCajaErrors.ts';
import { IClienteRepository } from '../../domain/repositories/IClienteRepository.ts';
import { ICotizacionB2BRepository } from '../../domain/repositories/ICotizacionB2BRepository.ts';
import { ICarteraRepository } from '../../domain/repositories/ICarteraRepository.ts';
import { ISucursalOperadorRepository } from '../../domain/repositories/ISucursalOperadorRepository.ts';
import type { IProductoRepository } from '../../../inventario/domain/repositories/IProductoRepository.ts';
import {
  CONFIGURACION_FISCAL_DEFAULT,
  type ConfiguracionFiscalB2B,
  MotorTributarioColombia,
} from '../../domain/services/MotorTributarioColombia.ts';
import { verificarCreditoDisponibleB2B } from '../services/VerificadorCreditoB2B.ts';
import { ProductoNoEncontradoError } from '../../../inventario/domain/errors/InventarioErrors.ts';
import { IAlertaAdminRepository } from '../../../administracion/domain/repositories/IAlertaAdminRepository.ts';
import { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
  ACCIONES_AUDITORIA,
  ActorAuditoria,
  ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

export interface ItemCotizacionRequest {
  productoId: string;
  cantidad: number;
  precioUnitario: number;
  descuento?: number;
}

export interface CrearCotizacionB2BRequest {
  clienteId: string;
  items: ItemCotizacionRequest[];
  medioPagoSugerido?: MedioPago;
  referenciaPago?: string | null;
  diasVigencia?: number;
  observaciones?: string | null;
  actor: ActorAuditoria;
}

export type CrearCotizacionB2BResponse = Result<CotizacionB2B, DomainError>;

/**
 * Crea una cotización comercial B2B en estado `pendiente_aval`.
 *
 * REGLAS DE NEGOCIO:
 * - El Vendedor B2B cotiza sin descontar inventario (no mueve Kardex).
 * - La cotización queda pendiente de aval por el Administrador de Sucursal.
 * - Se notifica al Administrador de Sucursal mediante `alertas_admin`.
 */
export class CrearCotizacionB2BUseCase {
  constructor(
    private readonly cotizacionRepository: ICotizacionB2BRepository,
    private readonly clienteRepository: IClienteRepository,
    private readonly sucursalOperadorRepository: ISucursalOperadorRepository,
    private readonly auditor: IAuditor,
    private readonly alertaAdminRepository?: IAlertaAdminRepository,
    private readonly carteraRepository?: ICarteraRepository,
    private readonly productoRepository?: IProductoRepository,
    private readonly configuracionFiscal: ConfiguracionFiscalB2B = CONFIGURACION_FISCAL_DEFAULT,
  ) {}

  public async execute(request: CrearCotizacionB2BRequest): Promise<CrearCotizacionB2BResponse> {
    if (!request.items || request.items.length === 0) {
      return Result.fail(
        new PagoInvalidoError('La cotización B2B debe incluir al menos un producto.'),
      );
    }

    const sucursalId = await this.sucursalOperadorRepository.obtenerSucursalId(
      request.actor.usuarioId,
    );
    if (sucursalId === null) {
      return Result.fail(new OperadorSinSucursalError());
    }

    const cliente = await this.clienteRepository.findById(request.clienteId);
    if (!cliente) {
      return Result.fail(new ClienteNoEncontradoError());
    }
    if (!cliente.esB2B) {
      return Result.fail(new ClienteRequeridoParaVentaB2BError());
    }

    // La tarifa de IVA SIEMPRE sale del catálogo de productos (nunca del request),
    // para que nadie pueda facturar al 0% un producto gravado al 19%.
    const tarifasCatalogo = new Map<string, number>();
    if (this.productoRepository) {
      const idsUnicos = Array.from(new Set(request.items.map((i) => i.productoId)));
      for (const pid of idsUnicos) {
        const prod = await this.productoRepository.findById(pid);
        if (!prod) {
          return Result.fail(new ProductoNoEncontradoError());
        }
        tarifasCatalogo.set(pid, prod.tarifaIva);
      }
    }

    const itemsConTarifa = request.items.map((i) => ({
      ...i,
      tarifaIva: tarifasCatalogo.get(i.productoId) ?? 0,
    }));

    const desglose = MotorTributarioColombia.calcularDesglose(
      itemsConTarifa,
      cliente.perfilFiscal,
      this.configuracionFiscal,
    );
    const subtotal = desglose.subtotalBase;
    const iva = desglose.totalIva;
    const total = desglose.totalFacturaBruto;
    const medioPagoSugerido = request.medioPagoSugerido ?? 'transferencia';

    // Si el vendedor cotiza a crédito corporativo: bloqueo por mora (día +1), crédito aprobado y cupo.
    if (medioPagoSugerido === 'credito_corporativo') {
      const verificacion = await verificarCreditoDisponibleB2B(cliente, total, this.carteraRepository);
      if (verificacion.isFailure) {
        return Result.fail(verificacion.error);
      }
    }

    const cotizacionId = crypto.randomUUID();
    const ahora = new Date();
    const diasVigencia = Math.min(30, Math.max(1, request.diasVigencia ?? 7));
    const validaHasta = new Date(ahora.getTime() + diasVigencia * 24 * 60 * 60 * 1000);

    const itemsEntidades = itemsConTarifa.map((item) =>
      CotizacionB2BItem.crear(
        crypto.randomUUID(),
        cotizacionId,
        item.productoId,
        item.cantidad,
        item.precioUnitario,
        item.descuento ?? 0,
        null,
        null,
        null,
        item.tarifaIva ?? 0,
      ),
    );

    const cotizacionEntidad = new CotizacionB2B(
      cotizacionId,
      0,
      cliente.id,
      request.actor.usuarioId,
      sucursalId,
      subtotal,
      iva,
      total,
      request.medioPagoSugerido ?? 'transferencia',
      request.referenciaPago?.trim() || null,
      'pendiente_aval',
      null,
      validaHasta,
      request.observaciones?.trim() || null,
      null,
      null,
      null,
      null,
      ahora,
      ahora,
      itemsEntidades,
      null,
      null,
      null,
      null,
      null,
      desglose.reteFuente,
      desglose.reteIva,
      desglose.reteIca,
      desglose.totalRetenciones,
      desglose.netoAPagar,
      desglose,
    );

    const guardada = await this.cotizacionRepository.crear({
      cotizacion: cotizacionEntidad,
      items: itemsEntidades,
    });

    if (this.alertaAdminRepository) {
      const descripcion = [
        `Cotización B2B #${guardada.consecutivo} pendiente de aval.`,
        `Cliente: ${cliente.nombreRazonSocial}.`,
        `Total: $${guardada.total.toLocaleString('es-CO')} COP (${guardada.items.length} ítems).`,
        `Medio sugerido: ${guardada.medioPagoSugerido}. [cotizacionId:${guardada.id}]`,
      ].join(' ');

      await this.alertaAdminRepository.crear({
        usuarioId: request.actor.usuarioId,
        sucursalId,
        motivo: 'AVAL_COTIZACION_B2B',
        prioridad: 'normal',
        descripcion: descripcion.slice(0, 500),
        destinatarioRol: 'admin-sucursal',
      });
    }

    await this.auditor.registrar({
      actor: request.actor,
      accion: ACCIONES_AUDITORIA.CREAR,
      entidad: ENTIDADES_AUDITORIA.COTIZACIONES_B2B,
      entidadId: guardada.id,
      detalles: {
        despues: {
          consecutivo: guardada.consecutivo,
          clienteId: guardada.clienteId,
          sucursalId: guardada.sucursalId,
          total: guardada.total,
          estado: guardada.estado,
          medioPagoSugerido: guardada.medioPagoSugerido,
          itemsCount: guardada.items.length,
        },
      },
    });

    return Result.ok(guardada);
  }
}
