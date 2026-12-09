import { DomainError, Result } from '@inventa/shared-kernel';
import type { CodigoEventoRadian, EventoRadianDto, FacturaElectronicaDianDto } from '@inventa/contracts';
import type { IFacturaRepository } from '../../domain/repositories/IFacturaRepository.ts';
import type { IFacturaElectronicaRepository } from '../../domain/repositories/IFacturaElectronicaRepository.ts';
import type { ICarteraRepository } from '../../domain/repositories/ICarteraRepository.ts';
import type { IFacturacionElectronicaGateway } from '../ports/IFacturacionElectronicaGateway.ts';
import {
  FacturaElectronicaNoEncontradaError,
  FacturaNoEncontradaError,
  TransicionRadianInvalidaError,
} from '../../domain/errors/FacturacionErrors.ts';
import { MaquinaEstadosRadian } from '../../domain/services/MaquinaEstadosRadian.ts';
import type { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
  ACCIONES_AUDITORIA,
  type ActorAuditoria,
  ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

export interface RegistrarEventoRadianRequest {
  facturaId: string;
  codigoEvento: CodigoEventoRadian;
  observacion?: string | null;
  actor: ActorAuditoria;
}

export interface RegistrarEventoRadianResultado {
  evento: EventoRadianDto;
  documentoDian: FacturaElectronicaDianDto;
}

export class RegistrarEventoRadianUseCase {
  constructor(
    private readonly facturaRepository: IFacturaRepository,
    private readonly facturaElectronicaRepository: IFacturaElectronicaRepository,
    private readonly dianGateway: IFacturacionElectronicaGateway,
    private readonly auditor: IAuditor,
    private readonly carteraRepository?: ICarteraRepository,
  ) {}

  public async execute(
    request: RegistrarEventoRadianRequest,
  ): Promise<Result<RegistrarEventoRadianResultado, DomainError>> {
    if (request.codigoEvento === '031' && (request.observacion?.trim().length ?? 0) < 10) {
      return Result.fail(
        new TransicionRadianInvalidaError(
          'El Reclamo (031) exige el motivo del comprador (mínimo 10 caracteres), p. ej. mercancía incompleta o precio distinto.',
        ),
      );
    }

    const factura = await this.facturaRepository.findById(request.facturaId);
    if (!factura) {
      return Result.fail(new FacturaNoEncontradaError());
    }

    // Si existe una obligación de crédito con desplazamiento de tiempo simulado, la usamos como fecha efectiva
    let fechaReferencia = new Date();
    let esVentaACredito = factura.pagos.some((p) => p.medioPago === 'credito_corporativo');

    if (this.carteraRepository) {
      const creditosCliente = await this.carteraRepository.listarCreditosPorCliente(factura.clienteId);
      const creditoFactura = creditosCliente.find((c) => c.facturaId === factura.id);
      if (creditoFactura) {
        esVentaACredito = true;
        fechaReferencia = creditoFactura.fechaReferenciaEfectiva(new Date());
      }
    }

    const docDian = await this.facturaElectronicaRepository.obtenerPorFacturaId(
      factura.id,
      fechaReferencia,
    );
    if (!docDian) {
      return Result.fail(new FacturaElectronicaNoEncontradaError());
    }

    const eventosPrevios = docDian.eventosRadian.map((ev) => ({
      codigoEvento: ev.codigoEvento,
      fechaEvento: new Date(ev.fechaEvento),
    }));

    const validacion = MaquinaEstadosRadian.validarTransicion({
      nuevoEvento: request.codigoEvento,
      estadoDian: docDian.estadoDian,
      esVentaACredito,
      eventosPrevios,
      fechaReferencia,
    });

    if (validacion.isFailure) {
      return Result.fail(validacion.error);
    }

    const transicion = validacion.value;
    // Fecha del evento = reloj efectivo de la obligación. En producción es la hora real; solo cuando el
    // simulador de demo está activo incluye los días simulados. Los eventos NUNCA se reescriben después.
    const fechaEvento = fechaReferencia;

    const cude = await this.dianGateway.generarCudeEventoRadian({
      numeroDocumentoDian: docDian.numeroDocumentoDian,
      fechaEvento,
      codigoEvento: transicion.codigoEvento,
      nitEmisor: docDian.nitEmisor,
      nitAdquirente: docDian.nitAdquirente,
      cufeFactura: docDian.cufe,
    });

    const guardado = await this.facturaElectronicaRepository.registrarEventoRadian({
      id: crypto.randomUUID(),
      facturaElectronicaId: docDian.id,
      facturaId: factura.id,
      codigoEvento: transicion.codigoEvento,
      descripcionEvento: transicion.descripcionEvento,
      cude,
      fechaEvento,
      esAutomaticoTacito: transicion.esAutomaticoTacito,
      registradoPor: request.actor.usuarioId,
      observacion: request.observacion?.trim() || null,
      convierteEnTituloValor: transicion.convierteEnTituloValor,
    });

    await this.auditor.registrar({
      actor: request.actor,
      accion: ACCIONES_AUDITORIA.CREAR,
      entidad: ENTIDADES_AUDITORIA.EVENTOS_RADIAN,
      entidadId: guardado.evento.id,
      detalles: {
        antes: {
          estadoRadianActual: docDian.estadoRadianActual,
          esTituloValor: docDian.esTituloValor,
        },
        despues: {
          facturaId: factura.id,
          codigoEvento: transicion.codigoEvento,
          cude,
          esTituloValor: guardado.documentoActualizado.esTituloValor,
        },
      },
    });

    return Result.ok({
      evento: guardado.evento,
      documentoDian: guardado.documentoActualizado,
    });
  }
}
