import { DomainError, Result } from '@inventa/shared-kernel';
import type { FacturaElectronicaDianDto } from '@inventa/contracts';
import type { IFacturaRepository } from '../../domain/repositories/IFacturaRepository.ts';
import type { IClienteRepository } from '../../domain/repositories/IClienteRepository.ts';
import type { IFacturaElectronicaRepository } from '../../domain/repositories/IFacturaElectronicaRepository.ts';
import type { IFacturacionElectronicaGateway } from '../ports/IFacturacionElectronicaGateway.ts';
import {
  ClienteNoEncontradoError,
  FacturaElectronicaRechazadaDianError,
  FacturaNoEncontradaError,
} from '../../domain/errors/FacturacionErrors.ts';
import type { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
  ACCIONES_AUDITORIA,
  type ActorAuditoria,
  ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

export interface EmitirFacturaElectronicaDianRequest {
  facturaId: string;
  forzarSimulacionErrorCuadre?: boolean;
  actor: ActorAuditoria;
}

export class EmitirFacturaElectronicaDianUseCase {
  constructor(
    private readonly facturaRepository: IFacturaRepository,
    private readonly clienteRepository: IClienteRepository,
    private readonly facturaElectronicaRepository: IFacturaElectronicaRepository,
    private readonly dianGateway: IFacturacionElectronicaGateway,
    private readonly auditor: IAuditor,
  ) {}

  public async execute(
    request: EmitirFacturaElectronicaDianRequest,
  ): Promise<Result<FacturaElectronicaDianDto, DomainError>> {
    const existente = await this.facturaElectronicaRepository.obtenerPorFacturaId(request.facturaId);
    if (existente && existente.estadoDian === 'validada' && !request.forzarSimulacionErrorCuadre) {
      return Result.ok(existente);
    }

    const factura = await this.facturaRepository.findById(request.facturaId);
    if (!factura) {
      return Result.fail(new FacturaNoEncontradaError());
    }

    const cliente = await this.clienteRepository.findById(factura.clienteId);
    if (!cliente) {
      return Result.fail(new ClienteNoEncontradoError());
    }

    const esCredito = factura.pagos.some((p) => p.medioPago === 'credito_corporativo');

    const respuestaDian = await this.dianGateway.emitirYValidarFactura({
      facturaId: factura.id,
      consecutivoInterno: factura.consecutivo,
      sucursalId: factura.sucursalId,
      fechaEmision: factura.fecha,
      adquirente: {
        tipoDocumento: cliente.tipoDocumento,
        numeroDocumento: cliente.numeroDocumento,
        razonSocial: cliente.nombreRazonSocial,
        direccion: cliente.direccion,
        telefono: cliente.telefono,
        email: cliente.email,
        perfilFiscal: cliente.perfilFiscal,
      },
      lineas: factura.items.map((item) => ({
        descripcion: item.productoNombre ?? `Producto ${item.productoId.slice(0, 8)}`,
        cantidad: item.cantidad,
        precioUnitario: item.precioUnitario,
        descuento: item.descuento,
        subtotal: item.subtotal,
        tarifaIva: item.tarifaIva ?? 0,
        valorIva: item.valorIva ?? 0,
      })),
      subtotal: factura.subtotal,
      iva: factura.iva,
      total: factura.total,
      reteFuente: factura.reteFuente ?? 0,
      reteIva: factura.reteIva ?? 0,
      reteIca: factura.reteIca ?? 0,
      netoAPagar: factura.netoAPagar ?? factura.total,
      esCredito,
      plazoDias: cliente.plazoCreditoDias ?? 30,
      forzarSimulacionErrorCuadre: request.forzarSimulacionErrorCuadre,
    });

    // Si es una simulación intencional de error sobre una factura que ya estaba validada, no pisamos el registro válido
    if (!respuestaDian.aceptada && existente?.estadoDian === 'validada') {
      return Result.fail(
        new FacturaElectronicaRechazadaDianError(
          respuestaDian.codigoRespuestaDian,
          respuestaDian.mensajeRespuestaDian,
        ),
      );
    }

    const guardada = await this.facturaElectronicaRepository.guardarEmision({
      id: existente?.id ?? crypto.randomUUID(),
      facturaId: factura.id,
      prefijo: respuestaDian.prefijo,
      numeroDocumentoDian: respuestaDian.numeroDocumentoDian,
      resolucionDian: respuestaDian.resolucionDian,
      nitEmisor: respuestaDian.nitEmisor,
      razonSocialEmisor: respuestaDian.razonSocialEmisor,
      nitAdquirente: cliente.numeroDocumento,
      razonSocialAdquirente: cliente.nombreRazonSocial,
      ambiente: respuestaDian.ambiente,
      cufe: respuestaDian.cufe,
      cadenaConcatenadaCufe: respuestaDian.cadenaConcatenadaCufe,
      qrContenido: respuestaDian.qrContenido,
      xmlResumen: respuestaDian.xmlResumen,
      codigoRespuestaDian: respuestaDian.codigoRespuestaDian,
      mensajeRespuestaDian: respuestaDian.mensajeRespuestaDian,
      estadoDian: respuestaDian.estadoDian,
      fechaValidacion: respuestaDian.fechaValidacion,
    });

    await this.auditor.registrar({
      actor: request.actor,
      accion: ACCIONES_AUDITORIA.CREAR,
      entidad: ENTIDADES_AUDITORIA.FACTURAS_ELECTRONICAS_DIAN,
      entidadId: guardada.id,
      detalles: {
        despues: {
          facturaId: factura.id,
          numeroDocumentoDian: guardada.numeroDocumentoDian,
          estadoDian: guardada.estadoDian,
          codigoRespuestaDian: guardada.codigoRespuestaDian,
          cufe: guardada.cufe,
        },
      },
    });

    if (!respuestaDian.aceptada) {
      return Result.fail(
        new FacturaElectronicaRechazadaDianError(
          respuestaDian.codigoRespuestaDian,
          respuestaDian.mensajeRespuestaDian,
        ),
      );
    }

    return Result.ok(guardada);
  }
}
