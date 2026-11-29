import { DomainError, Result } from '@inventa/shared-kernel';
import type { FacturaElectronicaDianDto } from '@inventa/contracts';
import type { IFacturaElectronicaRepository } from '../../domain/repositories/IFacturaElectronicaRepository.ts';
import type { ICarteraRepository } from '../../domain/repositories/ICarteraRepository.ts';
import type { IFacturaRepository } from '../../domain/repositories/IFacturaRepository.ts';
import {
  FacturaElectronicaNoEncontradaError,
  FacturaNoEncontradaError,
} from '../../domain/errors/FacturacionErrors.ts';

export class ObtenerFacturaElectronicaDianUseCase {
  constructor(
    private readonly facturaRepository: IFacturaRepository,
    private readonly facturaElectronicaRepository: IFacturaElectronicaRepository,
    private readonly carteraRepository?: ICarteraRepository,
  ) {}

  public async execute(facturaId: string): Promise<Result<FacturaElectronicaDianDto, DomainError>> {
    const factura = await this.facturaRepository.findById(facturaId);
    if (!factura) {
      return Result.fail(new FacturaNoEncontradaError());
    }

    let fechaRef = new Date();
    if (this.carteraRepository) {
      const creditos = await this.carteraRepository.listarCreditosPorCliente(factura.clienteId);
      const cred = creditos.find((c) => c.facturaId === factura.id);
      if (cred) {
        fechaRef = cred.fechaReferenciaEfectiva(new Date());
      }
    }

    const doc = await this.facturaElectronicaRepository.obtenerPorFacturaId(factura.id, fechaRef);
    if (!doc) {
      return Result.fail(new FacturaElectronicaNoEncontradaError());
    }
    return Result.ok(doc);
  }
}
