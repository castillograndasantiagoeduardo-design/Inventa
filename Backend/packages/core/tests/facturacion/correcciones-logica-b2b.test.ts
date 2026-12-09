/**
 * Pruebas de las correcciones de lógica de negocio del módulo B2B:
 * calendario hábil colombiano, hora de Bogotá, evento RADIAN 031, aprobación de crédito
 * por el Super Admin solo sobre un estudio válido y simulador de tiempo apagado por defecto.
 */
import { assertEquals } from 'jsr:@std/assert@^1';
import type { SolicitudCreditoUnderwritingDto } from '@inventa/contracts';
import { CalendarioHabilColombia } from '../../src/modules/facturacion/domain/services/CalendarioHabilColombia.ts';
import { MaquinaEstadosRadian } from '../../src/modules/facturacion/domain/services/MaquinaEstadosRadian.ts';
import { Cliente } from '../../src/modules/facturacion/domain/entities/Cliente.ts';
import { DecidirCreditoClienteB2BUseCase } from '../../src/modules/facturacion/application/use-cases/DecidirCreditoClienteB2BUseCase.ts';
import { SimularPasoTiempoCreditoUseCase } from '../../src/modules/facturacion/application/use-cases/SimularPasoTiempoCreditoUseCase.ts';
import type { IClienteRepository } from '../../src/modules/facturacion/domain/repositories/IClienteRepository.ts';
import type { ISolicitudCreditoB2BRepository } from '../../src/modules/facturacion/domain/repositories/ISolicitudCreditoB2BRepository.ts';
import type { ICarteraRepository } from '../../src/modules/facturacion/domain/repositories/ICarteraRepository.ts';
import type { EventoAuditoria, IAuditor } from '../../src/modules/auditoria/domain/repositories/IAuditoriaRepository.ts';

class FakeAuditor implements IAuditor {
  public eventos: EventoAuditoria[] = [];
  registrar(e: EventoAuditoria): Promise<void> {
    this.eventos.push(e);
    return Promise.resolve();
  }
}

// ─── Calendario hábil y hora de Bogotá ────────────────────────────────────
Deno.test('CalendarioHabilColombia: incluye festivos trasladables (Ley Emiliani) y de Semana Santa de 2026', () => {
  const f = CalendarioHabilColombia.festivosDelAnio(2026);
  // Pascua 2026: 5 de abril
  for (const d of ['2026-04-02', '2026-04-03', '2026-05-18', '2026-06-08', '2026-06-15']) {
    assertEquals(f.has(d), true, `debería ser festivo: ${d}`);
  }
  // Emiliani: 6 ene (mar) → 12 ene; 15 ago (sáb) → 17 ago; 1 nov (dom) → 2 nov
  for (const d of ['2026-01-12', '2026-03-23', '2026-08-17', '2026-11-02', '2026-11-16']) {
    assertEquals(f.has(d), true, `debería ser festivo: ${d}`);
  }
  assertEquals(f.has('2026-01-06'), false);
});

Deno.test('MaquinaEstadosRadian: cuenta días hábiles con la hora de Bogotá (no UTC)', () => {
  // 032 el miércoles 9 dic 2026 a las 11:30 p. m. hora Bogotá (= jueves 10 dic 04:30 UTC)
  const recibo032 = new Date('2026-12-10T04:30:00.000Z');
  // lunes 14 dic 10:00 a. m. Bogotá → hábiles: jue 10, vie 11, lun 14 = 3
  const referencia = new Date('2026-12-14T15:00:00.000Z');
  assertEquals(MaquinaEstadosRadian.contarDiasHabilesTranscurridos(recibo032, referencia), 3);
});

Deno.test('MaquinaEstadosRadian: el festivo del 8 de diciembre no cuenta como día hábil para el 034', () => {
  const eventos = [
    { codigoEvento: '030' as const, fechaEvento: new Date('2026-12-07T14:00:00.000Z') },
    { codigoEvento: '032' as const, fechaEvento: new Date('2026-12-07T15:00:00.000Z') }, // lunes 7 dic
  ];
  // jueves 10 dic: hábiles = mié 9, jue 10 (el 8 es festivo) = 2 → aún no procede 034
  const res = MaquinaEstadosRadian.validarTransicion({
    nuevoEvento: '034',
    estadoDian: 'validada',
    esVentaACredito: true,
    eventosPrevios: eventos,
    fechaReferencia: new Date('2026-12-10T20:00:00.000Z'),
  });
  assertEquals(res.isFailure, true);
});

Deno.test('MaquinaEstadosRadian: un Reclamo (031) impide que la factura llegue a Título Valor', () => {
  const base = [
    { codigoEvento: '030' as const, fechaEvento: new Date('2026-12-14T14:00:00.000Z') },
    { codigoEvento: '032' as const, fechaEvento: new Date('2026-12-14T15:00:00.000Z') },
  ];
  const reclamo = MaquinaEstadosRadian.validarTransicion({
    nuevoEvento: '031',
    estadoDian: 'validada',
    esVentaACredito: true,
    eventosPrevios: base,
    fechaReferencia: new Date('2026-12-15T15:00:00.000Z'),
  });
  assertEquals(reclamo.isSuccess, true);
  assertEquals(reclamo.value.convierteEnTituloValor, false);

  const tacitaTrasReclamo = MaquinaEstadosRadian.validarTransicion({
    nuevoEvento: '034',
    estadoDian: 'validada',
    esVentaACredito: true,
    eventosPrevios: [...base, { codigoEvento: '031', fechaEvento: new Date('2026-12-15T15:00:00.000Z') }],
    fechaReferencia: new Date('2026-12-28T15:00:00.000Z'),
  });
  assertEquals(tacitaTrasReclamo.isFailure, true);
});

Deno.test('MaquinaEstadosRadian: el reclamo (031) fuera de los 3 días hábiles se rechaza', () => {
  const res = MaquinaEstadosRadian.validarTransicion({
    nuevoEvento: '031',
    estadoDian: 'validada',
    esVentaACredito: true,
    eventosPrevios: [
      { codigoEvento: '030', fechaEvento: new Date('2026-12-14T14:00:00.000Z') },
      { codigoEvento: '032', fechaEvento: new Date('2026-12-14T15:00:00.000Z') },
    ],
    fechaReferencia: new Date('2026-12-21T15:00:00.000Z'),
  });
  assertEquals(res.isFailure, true);
});

// ─── Aprobación de crédito por el Super Admin ─────────────────────────────
function clienteB2B(): Cliente {
  return new Cliente('cli-1', 'NIT', '900222222-6', 'Comercializadora Andina', 'B2B', null, '6016124400', 'Cra 30 # 72-18', false);
}

function solicitud(parcial: Partial<SolicitudCreditoUnderwritingDto>): SolicitudCreditoUnderwritingDto {
  return {
    decision: 'pendiente_superadmin',
    cupoBaseCapacidad: 5_000_000,
    pagare: { numeroPagare: 'PAG-1', estado: 'firmado', hashSha256: 'x', firmadoPorNombre: 'Ana', firmadoPorDocumento: '52345678', firmadoEn: null, firmadoIp: null },
    ...parcial,
  } as SolicitudCreditoUnderwritingDto;
}

function armarDecidir(ultima: SolicitudCreditoUnderwritingDto | null) {
  let actual = clienteB2B();
  const clienteRepo = {
    findById: () => Promise.resolve(actual),
    decidirCredito: (_id: string, d: { creditoHabilitado: boolean; cupoCreditoAprobado: number }) => {
      actual = new Cliente(actual.id, 'NIT', actual.numeroDocumento, actual.nombreRazonSocial, 'B2B', null, actual.telefono, actual.direccion, d.creditoHabilitado, null, null, 30, 0, d.cupoCreditoAprobado, 0, null, d.creditoHabilitado ? 'aprobado' : 'rechazado');
      return Promise.resolve(actual);
    },
  } as unknown as IClienteRepository;
  const solicitudRepo = {
    listarPorCliente: () => Promise.resolve(ultima ? [ultima] : []),
  } as unknown as ISolicitudCreditoB2BRepository;
  return new DecidirCreditoClienteB2BUseCase(clienteRepo, new FakeAuditor(), solicitudRepo);
}

const aprobar = (uc: DecidirCreditoClienteB2BUseCase, cupo = 2_000_000) =>
  uc.execute({ clienteId: 'cli-1', decision: 'aprobar', cupoAprobado: cupo, actor: { usuarioId: 'sa', ip: '127.0.0.1' } });

Deno.test('DecidirCredito: el Super Admin no puede aprobar sin estudio de crédito', async () => {
  const res = await aprobar(armarDecidir(null));
  assertEquals(res.isFailure, true);
});

Deno.test('DecidirCredito: no se aprueba contra un knock-out ni con el pagaré sin firmar', async () => {
  assertEquals((await aprobar(armarDecidir(solicitud({ decision: 'rechazado_knockout' })))).isFailure, true);
  const sinFirma = solicitud({});
  sinFirma.pagare = { ...sinFirma.pagare, estado: 'pendiente_firma' };
  assertEquals((await aprobar(armarDecidir(sinFirma))).isFailure, true);
});

Deno.test('DecidirCredito: no se aprueba un cupo mayor a la capacidad calculada; sí uno dentro de ella', async () => {
  assertEquals((await aprobar(armarDecidir(solicitud({})), 9_000_000)).isFailure, true);
  const ok = await aprobar(armarDecidir(solicitud({})), 2_000_000);
  assertEquals(ok.isSuccess, true);
  assertEquals(ok.value.creditoHabilitado, true);
});

// ─── Simulador de tiempo ──────────────────────────────────────────────────
Deno.test('SimularPasoTiempo: está apagado por defecto (solo demos)', async () => {
  const uc = new SimularPasoTiempoCreditoUseCase(
    {} as ICarteraRepository,
    {} as IClienteRepository,
    new FakeAuditor(),
  );
  const res = await uc.execute({ creditoId: 'c-1', modo: 'avanzar_mora_35d', actor: { usuarioId: 'u', ip: null } });
  assertEquals(res.isFailure, true);
  assertEquals(res.error.code, 'SIMULACION_SANDBOX_NO_PERMITIDA');
});
