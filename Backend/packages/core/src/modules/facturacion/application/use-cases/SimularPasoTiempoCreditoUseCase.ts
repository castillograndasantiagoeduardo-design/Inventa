import { DomainError, Result } from '@inventa/shared-kernel';
import type { ResultadoSimulacionTiempoB2BDto, SimularTiempoCreditoInput } from '@inventa/contracts';
import type { ICarteraRepository } from '../../domain/repositories/ICarteraRepository.ts';
import type { IClienteRepository } from '../../domain/repositories/IClienteRepository.ts';
import type { IFacturaElectronicaRepository } from '../../domain/repositories/IFacturaElectronicaRepository.ts';
import type { RegistrarEventoRadianUseCase } from './RegistrarEventoRadianUseCase.ts';
import {
  ClienteNoEncontradoError,
  CreditoB2BNoEncontradoError,
  CreditoYaPagadoError,
  SimulacionSandboxNoPermitidaError,
} from '../../domain/errors/FacturacionErrors.ts';
import { LiquidadorMoraYUsuraColombia } from '../../domain/services/LiquidadorMoraYUsuraColombia.ts';
import type { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
  ACCIONES_AUDITORIA,
  type ActorAuditoria,
  ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

const MS_POR_DIA = 24 * 60 * 60 * 1000;

export interface SimularPasoTiempoCreditoRequest {
  creditoId: string;
  modo: SimularTiempoCreditoInput['modo'];
  dias?: number;
  actor: ActorAuditoria;
}

export class SimularPasoTiempoCreditoUseCase {
  constructor(
    private readonly carteraRepository: ICarteraRepository,
    private readonly clienteRepository: IClienteRepository,
    private readonly auditor: IAuditor,
    private readonly facturaElectronicaRepository?: IFacturaElectronicaRepository,
    private readonly registrarEventoRadianUseCase?: RegistrarEventoRadianUseCase,
    private readonly sandboxHabilitado: boolean = true,
  ) {}

  public async execute(
    request: SimularPasoTiempoCreditoRequest,
  ): Promise<Result<ResultadoSimulacionTiempoB2BDto, DomainError>> {
    if (!this.sandboxHabilitado) {
      return Result.fail(new SimulacionSandboxNoPermitidaError());
    }

    const credito = await this.carteraRepository.obtenerCreditoPorId(request.creditoId);
    if (!credito) {
      return Result.fail(new CreditoB2BNoEncontradoError());
    }
    if (credito.estaPagado && request.modo !== 'restaurar') {
      return Result.fail(new CreditoYaPagadoError());
    }
    if (!this.carteraRepository.actualizarOffsetSimulacionTiempo) {
      return Result.fail(
        new SimulacionSandboxNoPermitidaError('El repositorio actual no soporta simulación de tiempo.'),
      );
    }

    const cliente = await this.clienteRepository.findById(credito.clienteId);
    if (!cliente) {
      return Result.fail(new ClienteNoEncontradoError());
    }

    const ahoraReal = new Date();
    let nuevoOffset = credito.diasSimuladosOffset;
    let radianAceptacionTacitaGenerada = false;

    if (request.modo === 'restaurar') {
      nuevoOffset = 0;
    } else if (request.modo === 'avanzar_radian_5d') {
      nuevoOffset = credito.diasSimuladosOffset + 5;
      if (this.facturaElectronicaRepository?.desplazarFechaRecibo032Simulacion) {
        await this.facturaElectronicaRepository.desplazarFechaRecibo032Simulacion(credito.facturaId, 5);
      }
    } else if (request.modo === 'avanzar_dias') {
      nuevoOffset = credito.diasSimuladosOffset + Math.max(1, request.dias ?? 35);
    } else {
      // modo === 'avanzar_mora_35d':
      // Si la factura aún no estaba vencida (p. ej. emitida hoy a 30 o 60 días), avanza hasta 35 días DESPUÉS del vencimiento
      // para demostrar de inmediato en vivo la caída en mora (bucket 31-60 días), intereses sobre capital, bloqueo de cupo a $0 y Ley 2157.
      // Si ya estaba en mora, suma +35 días adicionales (útil para cruzar también los 20 días calendario de la Ley 2157).
      const diasHastaVencimiento = Math.ceil(
        (credito.fechaVencimiento.getTime() - ahoraReal.getTime()) / MS_POR_DIA,
      );
      if (credito.diasMora(ahoraReal) === 0) {
        nuevoOffset = Math.max(35, diasHastaVencimiento + 35);
      } else {
        nuevoOffset = credito.diasSimuladosOffset + 35;
      }
    }

    const creditoActualizado = await this.carteraRepository.actualizarOffsetSimulacionTiempo(
      credito.id,
      nuevoOffset,
    );

    // Si existe recibo 032 y aún no es título valor, evaluar aceptación tácita 034 tras el paso del tiempo
    if (
      request.modo !== 'restaurar' &&
      this.facturaElectronicaRepository &&
      this.registrarEventoRadianUseCase
    ) {
      const docDian = await this.facturaElectronicaRepository.obtenerPorFacturaId(
        credito.facturaId,
        creditoActualizado.fechaReferenciaEfectiva(ahoraReal),
      );
      if (docDian && docDian.elegibleAceptacionTacita034 && !docDian.esTituloValor) {
        const resTacita = await this.registrarEventoRadianUseCase.execute({
          facturaId: credito.facturaId,
          codigoEvento: '034',
          observacion: 'Aceptación tácita automática por transcurso de >= 3 días hábiles desde recibo 032.',
          actor: request.actor,
        });
        radianAceptacionTacitaGenerada = resTacita.isSuccess;
      }
    }

    const creditosCliente = await this.carteraRepository.listarCreditosPorCliente(cliente.id);
    const moraMaxCliente = creditosCliente.reduce((max, c) => Math.max(max, c.diasMora(ahoraReal)), 0);
    const estadoCupo = LiquidadorMoraYUsuraColombia.calcularCupoDisponibleConBloqueoMora({
      creditoHabilitado: cliente.creditoHabilitado,
      cupoAprobado: cliente.cupoCreditoAprobado,
      cupoUtilizado: cliente.cupoCreditoUtilizado,
      diasMoraMaximaActiva: moraMaxCliente,
    });

    const dto = creditoActualizado.toDTO(ahoraReal);

    await this.auditor.registrar({
      actor: request.actor,
      accion: ACCIONES_AUDITORIA.EDITAR,
      entidad: ENTIDADES_AUDITORIA.CREDITOS_B2B,
      entidadId: credito.id,
      detalles: {
        antes: { diasSimuladosOffset: credito.diasSimuladosOffset },
        despues: {
          modoSimulacion: request.modo,
          diasSimuladosOffset: nuevoOffset,
          diasMoraResultantes: dto.diasMora,
          interesesMoraCausados: dto.interesesMoraCausados,
          bloqueadoPorMora: estadoCupo.bloqueadoPorMora,
        },
      },
    });

    const resumenDemo =
      request.modo === 'restaurar'
        ? 'Reloj de la obligación restaurado a tiempo real (0 días simulados).'
        : `Reloj adelantado (+${nuevoOffset} días): la factura #${dto.facturaConsecutivo} registra ${dto.diasMora} día(s) de mora, intereses causados sobre capital de $${(dto.interesesMoraCausados ?? 0).toLocaleString('es-CO')} COP y cupo disponible bloqueado en $${estadoCupo.cupoDisponibleEfectivo.toLocaleString('es-CO')} COP.`;

    return Result.ok({
      credito: dto,
      diasDesplazados: nuevoOffset,
      bloqueadoPorMora: estadoCupo.bloqueadoPorMora,
      cupoDisponibleEfectivo: estadoCupo.cupoDisponibleEfectivo,
      radianAceptacionTacitaGenerada,
      avisoLey2157Sugerido: dto.diasMora >= 1 && dto.avisoLey2157Estado === 'sin_aviso',
      resumenDemo,
    });
  }
}
