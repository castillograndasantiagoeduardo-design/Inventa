import { DomainError } from '@inventa/shared-kernel';

export class DatosClienteB2BIncompletosError extends DomainError {
  public readonly code = 'CLIENTE_B2B_DATOS_INCOMPLETOS';
  constructor() {
    super('Un cliente B2B requiere dirección y teléfono.');
  }
}

export class RolNoAutorizadoCrearClienteB2BError extends DomainError {
  public readonly code = 'ROL_NO_AUTORIZADO_CREAR_CLIENTE_B2B';
  constructor(
    mensaje = 'El rol de cajero de mostrador solo está autorizado para registrar clientes de contado (B2C). La vinculación de empresas corporativas (B2B) corresponde al canal B2B o a Administración.',
  ) {
    super(mensaje);
  }
}

export class ClienteNoEncontradoError extends DomainError {
  public readonly code = 'CLIENTE_NO_ENCONTRADO';
  constructor() {
    super('El cliente no existe.');
  }
}

export class DocumentoClienteYaRegistradoError extends DomainError {
  public readonly code = 'DOCUMENTO_CLIENTE_YA_REGISTRADO';
  constructor() {
    super('Ya existe un cliente con ese tipo y número de documento.');
  }
}

export class CreditoNoHabilitadoError extends DomainError {
  public readonly code = 'CREDITO_NO_HABILITADO';
  constructor() {
    super('Este cliente no tiene crédito corporativo habilitado.');
  }
}

export class FacturacionSinTurnoAbiertoError extends DomainError {
  public readonly code = 'FACTURACION_SIN_TURNO_ABIERTO';
  constructor(mensaje: string = 'El cajero debe tener un turno de caja abierto para facturar en mostrador.') {
    super(mensaje);
  }
}

export class PagoInvalidoError extends DomainError {
  public readonly code = 'PAGO_INVALIDO';
  constructor(mensaje: string = 'La suma de los pagos no coincide con el total de la factura.') {
    super(mensaje);
  }
}

export class ClienteRequeridoParaVentaB2BError extends DomainError {
  public readonly code = 'CLIENTE_REQUERIDO_B2B';
  constructor(mensaje: string = 'La venta B2B requiere un cliente corporativo (B2B).') {
    super(mensaje);
  }
}

export class FacturaNoEncontradaError extends DomainError {
  public readonly code = 'FACTURA_NO_ENCONTRADA';
  constructor() {
    super('La factura no existe.');
  }
}

export class MotivoAnulacionFacturaRequeridoError extends DomainError {
  public readonly code = 'MOTIVO_ANULACION_FACTURA_REQUERIDO';
  constructor() {
    super('El motivo de anulación de la factura es obligatorio (mínimo 5 caracteres).');
  }
}

export class FacturaYaAnuladaError extends DomainError {
  public readonly code = 'FACTURA_YA_ANULADA';
  constructor() {
    super('La factura ya fue anulada.');
  }
}

export class FacturaAnuladaError extends DomainError {
  public readonly code = 'FACTURA_ANULADA';
  constructor() { super('No se puede registrar una devolución sobre una factura anulada.'); }
}
export class ItemFacturaNoEncontradoError extends DomainError {
  public readonly code = 'ITEM_FACTURA_NO_ENCONTRADO';
  constructor() { super('La línea indicada no pertenece a la factura.'); }
}
export class CantidadDevolucionExcedidaError extends DomainError {
  public readonly code = 'CANTIDAD_DEVOLUCION_EXCEDIDA';
  constructor(mensaje = 'La cantidad devuelta supera la cantidad vendida en esa línea.') { super(mensaje); }
}
export class DevolucionInvalidaError extends DomainError {
  public readonly code = 'DEVOLUCION_INVALIDA';
  constructor(mensaje = 'La devolución no es válida.') { super(mensaje); }
}

export class CupoCreditoInsuficienteError extends DomainError {
  public readonly code = 'CUPO_CREDITO_INSUFICIENTE';
  constructor(disponible: number, solicitado: number) {
    super(
      `Cupo de crédito corporativo insuficiente. Disponible: $${disponible.toLocaleString('es-CO')}, solicitado: $${solicitado.toLocaleString('es-CO')}.`,
    );
  }
}

export class DecisionCreditoInvalidaError extends DomainError {
  public readonly code = 'DECISION_CREDITO_INVALIDA';
  constructor(mensaje = 'La decisión sobre el crédito corporativo no es válida para este cliente.') {
    super(mensaje);
  }
}

export class CotizacionNoEncontradaError extends DomainError {
  public readonly code = 'COTIZACION_NO_ENCONTRADA';
  constructor() {
    super('La cotización B2B no existe.');
  }
}

export class CotizacionSinAvalError extends DomainError {
  public readonly code = 'COTIZACION_SIN_AVAL';
  constructor(mensaje = 'La cotización B2B requiere aval del Administrador de Sucursal antes de facturar.') {
    super(mensaje);
  }
}

export class CotizacionEstadoInvalidoError extends DomainError {
  public readonly code = 'COTIZACION_ESTADO_INVALIDO';
  constructor(mensaje = 'El estado actual de la cotización B2B no permite ejecutar esta acción.') {
    super(mensaje);
  }
}

export class CotizacionVencidaError extends DomainError {
  public readonly code = 'COTIZACION_VENCIDA';
  constructor() {
    super('La cotización B2B ha superado su fecha de vigencia y no puede procesarse.');
  }
}

export class CotizacionStockInsuficienteParaAvalError extends DomainError {
  public readonly code = 'COTIZACION_STOCK_INSUFICIENTE';
  constructor(detalles?: string) {
    super(
      detalles
        ? `No se puede otorgar el aval comercial: stock insuficiente en bodega (${detalles}). Debes rechazar la cotización o reabastecer inventario.`
        : 'No se puede otorgar el aval comercial: uno o más productos no cuentan con stock suficiente en la bodega de la sucursal.',
    );
  }
}

export class EstadoPedidoInvalidoError extends DomainError {
  public readonly code = 'ESTADO_PEDIDO_INVALIDO';
  constructor(mensaje = 'La transición del estado del pedido B2B no es válida.') {
    super(mensaje);
  }
}

export class CreditoB2BNoEncontradoError extends DomainError {
  public readonly code = 'CREDITO_NO_ENCONTRADO';
  constructor() {
    super('La obligación de crédito B2B no existe.');
  }
}

export class CreditoYaPagadoError extends DomainError {
  public readonly code = 'CREDITO_YA_PAGADO';
  constructor() {
    super('Esta obligación de crédito ya se encuentra pagada en su totalidad.');
  }
}

export class MontoSuperaSaldoError extends DomainError {
  public readonly code = 'MONTO_SUPERA_SALDO';
  constructor(saldoDisponible: number, montoSolicitado: number) {
    super(
      `El monto ($${montoSolicitado.toLocaleString('es-CO')}) supera el saldo pendiente del crédito ($${saldoDisponible.toLocaleString('es-CO')}).`,
    );
  }
}

export class AvisoDuplicadoPendienteError extends DomainError {
  public readonly code = 'AVISO_DUPLICADO_PENDIENTE';
  constructor(referencia: string) {
    super(`Ya existe un aviso de pago pendiente con la referencia "${referencia}" para este crédito.`);
  }
}

export class AvisoNoEncontradoError extends DomainError {
  public readonly code = 'AVISO_NO_ENCONTRADO';
  constructor() {
    super('El aviso de pago no existe.');
  }
}

export class AvisoYaResueltoError extends DomainError {
  public readonly code = 'AVISO_YA_RESUELTO';
  constructor() {
    super('Este aviso de pago ya fue revisado y resuelto previamente.');
  }
}

export class MotivoRechazoRequeridoError extends DomainError {
  public readonly code = 'MOTIVO_RECHAZO_REQUERIDO';
  constructor() {
    super('Para rechazar un aviso de pago debes indicar un motivo (mínimo 5 caracteres).');
  }
}

export class NitDigitoVerificacionInvalidoError extends DomainError {
  public readonly code = 'NIT_DV_INVALIDO';
  constructor(mensaje: string) {
    super(mensaje);
  }
}

export class ClienteBloqueadoPorMoraError extends DomainError {
  public readonly code = 'CLIENTE_BLOQUEADO_POR_MORA';
  constructor(diasMora: number) {
    super(
      `El cupo de crédito del cliente se encuentra bloqueado automáticamente ($0 disponibles) por presentar ${diasMora} día(s) de mora activa. Solo se permiten compras de contado o transferencia hasta normalizar la cartera.`,
    );
  }
}

export class HabeasDataRequeridoError extends DomainError {
  public readonly code = 'HABEAS_DATA_REQUERIDO';
  constructor(mensaje?: string) {
    super(mensaje ??
      'Es obligatoria la autorización expresa de Habeas Data (Ley 1266 / Ley 1581) para consultar centrales de riesgo.',
    );
  }
}

export class SoportesCreditoIncompletosError extends DomainError {
  public readonly code = 'SOPORTES_CREDITO_INCOMPLETOS';
  constructor(mensaje = 'Debes adjuntar o referenciar tanto el RUT actualizado como el certificado de Cámara de Comercio.') {
    super(mensaje);
  }
}

export class SolicitudCreditoNoEncontradaError extends DomainError {
  public readonly code = 'SOLICITUD_CREDITO_NO_ENCONTRADA';
  constructor() {
    super('La solicitud de estudio de crédito (underwriting) no existe.');
  }
}

export class PagareElectronicoInvalidoError extends DomainError {
  public readonly code = 'PAGARE_ELECTRONICO_INVALIDO';
  constructor(mensaje: string) {
    super(mensaje);
  }
}

export class FacturaElectronicaRechazadaDianError extends DomainError {
  public readonly code = 'FACTURA_RECHAZADA_DIAN';
  public readonly codigoDian: string;
  constructor(codigoDian: string, mensajeDian: string) {
    super(`[DIAN ${codigoDian}] ${mensajeDian}`);
    this.codigoDian = codigoDian;
  }
}

export class FacturaElectronicaNoEncontradaError extends DomainError {
  public readonly code = 'FACTURA_ELECTRONICA_NO_ENCONTRADA';
  constructor() {
    super('Esta factura aún no cuenta con documento electrónico validado ante la DIAN.');
  }
}

export class TransicionRadianInvalidaError extends DomainError {
  public readonly code = 'RADIAN_TRANSICION_INVALIDA';
  constructor(mensaje: string) {
    super(mensaje);
  }
}

export class AvisoLey2157NoProcedeError extends DomainError {
  public readonly code = 'AVISO_LEY2157_NO_PROCEDE';
  constructor(mensaje: string) {
    super(mensaje);
  }
}

export class SimulacionSandboxNoPermitidaError extends DomainError {
  public readonly code = 'SIMULACION_SANDBOX_NO_PERMITIDA';
  constructor(mensaje = 'El simulador de paso del tiempo está apagado. Es solo para demostraciones: actívalo con B2B_SANDBOX_SIMULADOR_ACTIVO=true en el .env del backend.') {
    super(mensaje);
  }
}
