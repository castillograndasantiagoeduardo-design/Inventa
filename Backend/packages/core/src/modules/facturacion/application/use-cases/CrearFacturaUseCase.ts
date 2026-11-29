import { DomainError, Result } from '@inventa/shared-kernel';
import { Factura } from '../../domain/entities/Factura.ts';
import { FacturaItem } from '../../domain/entities/FacturaItem.ts';
import { FacturaPago, MedioPago } from '../../domain/entities/FacturaPago.ts';
import {
    ClienteBloqueadoPorMoraError,
    ClienteNoEncontradoError,
    ClienteRequeridoParaVentaB2BError,
    CreditoNoHabilitadoError,
    CupoCreditoInsuficienteError,
    FacturacionSinTurnoAbiertoError,
    PagoInvalidoError,
} from '../../domain/errors/FacturacionErrors.ts';
import { MotorTributarioColombia } from '../../domain/services/MotorTributarioColombia.ts';
import {
    ProductoInactivoError,
    ProductoNoEncontradoError,
    StockInsuficienteError,
} from '../../../inventario/domain/errors/InventarioErrors.ts';
import { IProductoRepository } from '../../../inventario/domain/repositories/IProductoRepository.ts';
import { OperadorSinSucursalError } from '../../domain/errors/TurnoCajaErrors.ts';
import { IFacturaRepository } from '../../domain/repositories/IFacturaRepository.ts';
import { ITurnoCajaRepository } from '../../domain/repositories/ITurnoCajaRepository.ts';
import { IClienteRepository } from '../../domain/repositories/IClienteRepository.ts';
import { ICarteraRepository } from '../../domain/repositories/ICarteraRepository.ts';
import { ISucursalOperadorRepository } from '../../domain/repositories/ISucursalOperadorRepository.ts';
import { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
    ACCIONES_AUDITORIA,
    ActorAuditoria,
    ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

export interface ItemVentaRequest {
    productoId: string;
    cantidad: number;
    precioUnitario: number;
    descuento?: number;
    tarifaIva?: number;
}

export interface PagoVentaRequest {
    medioPago: MedioPago;
    monto: number;
    referenciaTransaccion?: string | null;
}

export interface CrearFacturaRequest {
    clienteId: string;
    items: ItemVentaRequest[];
    pagos: PagoVentaRequest[];
    esB2B?: boolean;
    actor: ActorAuditoria;
}

export type CrearFacturaResponse = Result<Factura, DomainError>;

export class CrearFacturaUseCase {
    constructor(
        private readonly facturaRepository: IFacturaRepository,
        private readonly turnoRepository: ITurnoCajaRepository,
        private readonly clienteRepository: IClienteRepository,
        private readonly sucursalOperadorRepository: ISucursalOperadorRepository,
        private readonly auditor: IAuditor,
        private readonly carteraRepository?: ICarteraRepository,
        private readonly productoRepository?: IProductoRepository,
    ) { }

    public async execute(request: CrearFacturaRequest): Promise<CrearFacturaResponse> {
        if (!request.items || request.items.length === 0) {
            return Result.fail(new PagoInvalidoError('La factura debe incluir al menos un producto.'));
        }
        if (!request.pagos || request.pagos.length === 0) {
            return Result.fail(new PagoInvalidoError('Debe incluir al menos un medio de pago.'));
        }

        // 1. Determinar sede de la venta
        const sucursalId = await this.sucursalOperadorRepository.obtenerSucursalId(request.actor.usuarioId);
        if (sucursalId === null) {
            return Result.fail(new OperadorSinSucursalError());
        }

        // 2. Control de turno de caja:
        // En mostrador (no B2B), quien tiene facturacion:abrir-turno (cajero / admin en mostrador) EXIGE turno abierto.
        // En venta B2B (esB2B === true), NO se exige turno de caja a ningún rol.
        const exigeTurno = !request.esB2B && (request.actor.permisos?.includes('facturacion:abrir-turno') ?? false);
        let turnoCajaId: string | null = null;
        const turnoAbierto = await this.turnoRepository.buscarAbiertoDeUsuario(request.actor.usuarioId);

        if (exigeTurno && !turnoAbierto) {
            return Result.fail(new FacturacionSinTurnoAbiertoError());
        }
        if (turnoAbierto) {
            turnoCajaId = turnoAbierto.id;
        }

        // 3. Validación de cliente y reglas B2B / Crédito corporativo
        const cliente = await this.clienteRepository.findById(request.clienteId);
        if (!cliente) {
            return Result.fail(new ClienteNoEncontradoError());
        }

        if (request.esB2B && !cliente.esB2B) {
            return Result.fail(new ClienteRequeridoParaVentaB2BError());
        }

        const montoCredito = Math.round(
            request.pagos
                .filter((p) => p.medioPago === 'credito_corporativo')
                .reduce((acc, p) => acc + p.monto, 0) * 100,
        ) / 100;
        const tienePagoCredito = montoCredito > 0;
        if (tienePagoCredito) {
            let moraMax = cliente.diasMoraActivaMax;
            if (typeof this.carteraRepository?.obtenerDiasMoraMaximaActivaCliente === 'function') {
                moraMax = Math.max(
                    moraMax,
                    await this.carteraRepository.obtenerDiasMoraMaximaActivaCliente(cliente.id),
                );
            } else if (typeof this.carteraRepository?.listarCreditosPorCliente === 'function') {
                const creditos = await this.carteraRepository.listarCreditosPorCliente(cliente.id);
                moraMax = creditos.reduce((max, c) => Math.max(max, c.diasMora()), moraMax);
            }
            if (moraMax >= 1 || cliente.bloqueadoPorMora) {
                return Result.fail(new ClienteBloqueadoPorMoraError(Math.max(1, moraMax)));
            }
        }
        if (tienePagoCredito && !cliente.puedePagarConCredito) {
            return Result.fail(new CreditoNoHabilitadoError());
        }
        if (tienePagoCredito && !cliente.tieneCupoDisponible(montoCredito)) {
            return Result.fail(
                new CupoCreditoInsuficienteError(cliente.cupoCreditoDisponible, montoCredito),
            );
        }

        // 3.b Validar que todos los productos de la venta existan y estén activos en el catálogo maestro
        const tarifasCatalogo = new Map<string, number>();
        if (this.productoRepository) {
            const idsUnicos = Array.from(new Set(request.items.map((i) => i.productoId)));
            for (const productoId of idsUnicos) {
                const producto = await this.productoRepository.findById(productoId);
                if (!producto) {
                    return Result.fail(new ProductoNoEncontradoError());
                }
                if (!producto.isActive) {
                    return Result.fail(
                        new ProductoInactivoError(
                            `El producto "${producto.nombre}" se encuentra inactivo en el catálogo y no puede ser vendido.`,
                        ),
                    );
                }
                tarifasCatalogo.set(productoId, producto.tarifaIva);
            }
        }

        const itemsNormalizados = request.items.map((i) => ({
            ...i,
            tarifaIva:
                i.tarifaIva !== undefined
                    ? i.tarifaIva
                    : request.esB2B
                    ? (tarifasCatalogo.get(i.productoId) ?? 0)
                    : 0,
        }));

        // 4. Totales e impuestos calculados en el dominio
        const desgloseB2B = request.esB2B
            ? MotorTributarioColombia.calcularDesglose(itemsNormalizados, cliente.perfilFiscal)
            : null;
        const { subtotal, iva, total } = desgloseB2B
            ? {
                  subtotal: desgloseB2B.subtotalBase,
                  iva: desgloseB2B.totalIva,
                  total: desgloseB2B.totalFacturaBruto,
              }
            : Factura.calcularTotales(itemsNormalizados);
        const sumaPagos = Math.round(request.pagos.reduce((acc, p) => acc + p.monto, 0) * 100) / 100;

        if (Math.abs(sumaPagos - total) > 0.01) {
            return Result.fail(
                new PagoInvalidoError(`La suma de los pagos ($${sumaPagos}) no coincide con el total de la factura ($${total}).`),
            );
        }

        // 5. Construcción de entidades para inserción atómica
        const facturaId = crypto.randomUUID();

        const itemsEntidades = itemsNormalizados.map((i) =>
            FacturaItem.crear(
                crypto.randomUUID(),
                facturaId,
                i.productoId,
                i.cantidad,
                i.precioUnitario,
                i.descuento ?? 0,
                null,
                i.tarifaIva ?? 0,
            ),
        );

        const pagosEntidades = request.pagos.map(
            (p) =>
                new FacturaPago(
                    crypto.randomUUID(),
                    facturaId,
                    p.medioPago,
                    p.monto,
                    p.referenciaTransaccion ?? null,
                    new Date(),
                ),
        );

        const facturaEntidad = new Factura(
            facturaId,
            0, // El repositorio calcula y asigna el consecutivo atómicamente
            cliente.id,
            request.actor.usuarioId,
            sucursalId,
            turnoCajaId,
            subtotal,
            iva,
            total,
            'emitida',
            null,
            new Date(),
            itemsEntidades,
            pagosEntidades,
            cliente.nombreRazonSocial,
            cliente.numeroDocumento,
            null,
            request.esB2B ? 'B2B' : 'POS',
            undefined,
            desgloseB2B?.reteFuente ?? 0,
            desgloseB2B?.reteIva ?? 0,
            desgloseB2B?.reteIca ?? 0,
            desgloseB2B?.totalRetenciones ?? 0,
            desgloseB2B?.netoAPagar ?? total,
        );

        // 6. Transacción atómica en repositorio (los triggers validan stock y descuentan kardex)
        let facturaGuardada: Factura;
        try {
            facturaGuardada = await this.facturaRepository.crear({
                factura: facturaEntidad,
                items: itemsEntidades,
                pagos: pagosEntidades,
            });
        } catch (error) {
            if (
                error instanceof StockInsuficienteError ||
                error instanceof ProductoInactivoError ||
                error instanceof ProductoNoEncontradoError ||
                error instanceof CreditoNoHabilitadoError ||
                error instanceof PagoInvalidoError ||
                error instanceof FacturacionSinTurnoAbiertoError
            ) {
                return Result.fail(error);
            }
            throw error;
        }

        // 6.b Registrar consumo del cupo de crédito corporativo aprobado si aplica
        if (tienePagoCredito && this.clienteRepository.registrarConsumoCredito) {
            await this.clienteRepository.registrarConsumoCredito(cliente.id, montoCredito);
        }

        // 6.c Registrar obligación de cartera B2B cuando la factura tiene pago a crédito corporativo
        if (tienePagoCredito && this.carteraRepository) {
            const proporcionCredito = total > 0 ? Math.min(1, montoCredito / total) : 1;
            const capitalInicial = Math.round(subtotal * proporcionCredito * 100) / 100;
            const impuestosFactura = Math.round(iva * proporcionCredito * 100) / 100;
            await this.carteraRepository.registrarCreditoFactura({
                facturaId: facturaGuardada.id,
                clienteId: cliente.id,
                sucursalId,
                monto: montoCredito,
                capitalInicial,
                impuestosFactura,
                fechaEmision: facturaGuardada.fecha,
                plazoDias: cliente.plazoCreditoDias ?? 30,
            });
        }

        // 7. Registro de auditoría
        await this.auditor.registrar({
            actor: request.actor,
            accion: ACCIONES_AUDITORIA.CREAR,
            entidad: ENTIDADES_AUDITORIA.FACTURAS,
            entidadId: facturaGuardada.id,
            detalles: {
                despues: {
                    consecutivo: facturaGuardada.consecutivo,
                    total: facturaGuardada.total,
                    subtotal: facturaGuardada.subtotal,
                    sucursalId: facturaGuardada.sucursalId,
                    clienteId: facturaGuardada.clienteId,
                    turnoCajaId: facturaGuardada.turnoCajaId,
                    itemsCount: facturaGuardada.items.length,
                },
            },
        });

        return Result.ok(facturaGuardada);
    }
}
