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
import { CalendarioHabilColombia } from '../../domain/services/CalendarioHabilColombia.ts';
import type { IAuditor } from '../../../auditoria/domain/repositories/IAuditoriaRepository.ts';
import {
  ACCIONES_AUDITORIA,
  type ActorAuditoria,
  ENTIDADES_AUDITORIA,
} from '../../../auditoria/domain/entities/LogAuditoria.ts';

const MS_POR_DIA = 24 * 60 * 60 * 1000;
const DIAS_HABILES_DEMO_RADIAN = 5;

export interface SimularPasoTiempoCreditoRequest {
  creditoId: string;
  modo: SimularTiempoCreditoInput['modo'];
  dias?: number;
  actor: ActorAuditoria;
}

/**
 * SOLO PARA DEMOS (apagado por defecto; se activa con B2B_SANDBOX_SIMULADOR_ACTIVO=true).
 *
 * Adelanta un "reloj simulado" para TODAS las obligaciones del cliente a la vez, de modo que
 * mora, bloqueo de cupo, Ley 2157 y plazos RADIAN se evalúan sobre el mismo "hoy".
 *
 * Lo que NO hace: no modifica fechas de facturas, abonos ni eventos RADIAN ya registrados
 * (son inmutables). Por eso "Restaurar" vuelve el reloj a la hora real, pero un 034 que se
 * haya registrado durante la simulación se conserva: así funciona también en la vida real.
 */
export class SimularPasoTiempoCreditoUseCase {
  constructor(
    private readonly carteraRepository: ICarteraRepository,
    private readonly clienteRepository: IClienteRepository,
    private readonly auditor: IAuditor,
    private readonly facturaElectronicaRepository?: IFacturaElectronicaRepository,
    private readonly registrarEventoRadianUseCase?: RegistrarEventoRadianUseCase,
    private readonly sandboxHabilitado: boolean = false,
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
    const offsetActual = credito.diasSimuladosOffset;
    const hoySimulado = credito.fechaReferenciaEfectiva(ahoraReal);
    let nuevoOffset = offsetActual;

    if (request.modo === 'restaurar') {
      nuevoOffset = 0;
    } else if (request.modo === 'avanzar_radian_5d') {
      // +5 días HÁBILES reales (saltando fines de semana y festivos colombianos)
      nuevoOffset =
        offsetActual + CalendarioHabilColombia.diasCalendarioParaHabiles(hoySimulado, DIAS_HABILES_DEMO_RADIAN);
    } else if (request.modo === 'avanzar_dias') {
      nuevoOffset = offsetActual + Math.max(1, request.dias ?? 35);
    } else {
      // 'avanzar_mora_35d': deja la obligación 35 días DESPUÉS de su vencimiento (rango 31-60 días de mora).
      // Si ya estaba en mora, suma 35 días más (útil para cruzar los 20 días de la Ley 2157).
      if (credito.diasMora(ahoraReal) === 0) {
        const diasRealesHastaVencimiento = Math.ceil(
          (credito.fechaVencimiento.getTime() - ahoraReal.getTime()) / MS_POR_DIA,
        );
        nuevoOffset = Math.max(35, diasRealesHastaVencimiento + 35);
      } else {
        nuevoOffset = offsetActual + 35;
      }
    }

    // Un solo reloj por cliente: todas sus obligaciones comparten el mismo "hoy".
    const creditosCliente = await this.carteraRepository.listarCreditosPorCliente(cliente.id);
    for (const c of creditosCliente) {
      if (c.id !== credito.id && c.diasSimuladosOffset !== nuevoOffset) {
        await this.carteraRepository.actualizarOffsetSimulacionTiempo(c.id, nuevoOffset);
      }
    }
    const creditoActualizado = await this.carteraRepository.actualizarOffsetSimulacionTiempo(
      credito.id,
      nuevoOffset,
    );

    // Si hay recibo 032 sin reclamo y ya pasaron 3 días hábiles, el VENDEDOR registra la aceptación tácita 034.
    let radianAceptacionTacitaGenerada = false;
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
          observacion: 'Aceptación tácita: 3 días hábiles sin reclamo desde el recibo 032 (registrada por el vendedor).',
          actor: request.actor,
        });
        radianAceptacionTacitaGenerada = resTacita.isSuccess;
      }
    }

    const creditosDespues = await this.carteraRepository.listarCreditosPorCliente(cliente.id);
    const moraMaxCliente = creditosDespues.reduce((max, c) => Math.max(max, c.diasMora(ahoraReal)), 0);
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
        antes: { diasSimuladosOffset: offsetActual },
        despues: {
          modoSimulacion: request.modo,
          diasSimuladosOffset: nuevoOffset,
          creditosDelClienteAfectados: creditosCliente.length,
          diasMoraResultantes: dto.diasMora,
          interesesMoraCausados: dto.interesesMoraCausados,
          bloqueadoPorMora: estadoCupo.bloqueadoPorMora,
        },
      },
    });

    const resumenDemo =
      request.modo === 'restaurar'
        ? 'Reloj del cliente restaurado a la hora real (0 días simulados). Los eventos RADIAN ya registrados se conservan porque son inmutables.'
        : `Reloj del cliente adelantado a +${nuevoOffset} días: la factura #${dto.facturaConsecutivo} registra ${dto.diasMora} día(s) de mora, intereses causados sobre capital de $${(dto.interesesMoraCausados ?? 0).toLocaleString('es-CO')} COP y cupo disponible efectivo de $${estadoCupo.cupoDisponibleEfectivo.toLocaleString('es-CO')} COP.`;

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
