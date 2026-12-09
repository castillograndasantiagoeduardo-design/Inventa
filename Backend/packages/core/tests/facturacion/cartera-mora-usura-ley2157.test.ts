import { assert, assertEquals } from 'jsr:@std/assert@^1';
import { LiquidadorMoraYUsuraColombia } from '../../src/modules/facturacion/domain/services/LiquidadorMoraYUsuraColombia.ts';
import { CreditoB2B } from '../../src/modules/facturacion/domain/entities/CreditoB2B.ts';

Deno.test('LiquidadorMoraYUsuraColombia: calcula interés diario exclusivamente sobre capital (prohibido cobrar sobre IVA / anatocismo)', () => {
  const soloCapital = LiquidadorMoraYUsuraColombia.liquidarObligacion({
    saldoCapitalPendiente: 10_000_000,
    saldoTotalPendiente: 11_900_000,
    diasMora: 35,
    tasaIbcEaPct: 19.5, // Usura = 29.25% E.A.
  });

  const sinIva = LiquidadorMoraYUsuraColombia.liquidarObligacion({
    saldoCapitalPendiente: 10_000_000,
    saldoTotalPendiente: 10_000_000,
    diasMora: 35,
    tasaIbcEaPct: 19.5,
  });

  assertEquals(soloCapital.tasaUsuraMaximaEaPct, 29.25);
  assertEquals(soloCapital.interesesMoraCausados, sinIva.interesesMoraCausados);
  assert(soloCapital.interesesMoraCausados > 240_000 && soloCapital.interesesMoraCausados < 260_000);
  assertEquals(soloCapital.edadCartera, '31_60');
});

Deno.test('LiquidadorMoraYUsuraColombia: bloquea el cupo disponible a $0 desde el Día +1 de mora activa', () => {
  const alDia = LiquidadorMoraYUsuraColombia.calcularCupoDisponibleConBloqueoMora({
    creditoHabilitado: true,
    cupoAprobado: 30_000_000,
    cupoUtilizado: 5_000_000,
    diasMoraMaximaActiva: 0,
  });
  assertEquals(alDia.bloqueadoPorMora, false);
  assertEquals(alDia.cupoDisponibleEfectivo, 25_000_000);

  const diaUnoMora = LiquidadorMoraYUsuraColombia.calcularCupoDisponibleConBloqueoMora({
    creditoHabilitado: true,
    cupoAprobado: 30_000_000,
    cupoUtilizado: 5_000_000,
    diasMoraMaximaActiva: 1,
  });
  assertEquals(diaUnoMora.bloqueadoPorMora, true);
  assertEquals(diaUnoMora.cupoDisponibleEfectivo, 0);
});

Deno.test('LiquidadorMoraYUsuraColombia & CreditoB2B: simulador +35d desplaza mora y Ley 2157 exige 20 días calendario', () => {
  const emision = new Date('2026-10-01T12:00:00.000Z');
  const vencimiento = new Date('2026-10-31T12:00:00.000Z');
  const hoy = new Date('2026-10-10T12:00:00.000Z');

  const credSimulado = new CreditoB2B(
    'cred-demo-1',
    'fac-demo-1',
    105,
    'cli-aaa',
    'Grupo Industrial Triple A',
    1,
    11_900_000,
    11_900_000,
    emision,
    vencimiento,
    'vigente',
    emision,
    10_000_000,
    1_900_000,
    10_000_000,
    0,
    0,
    19.5,
    hoy,
    'aviso_enviado',
    56,
  );

  assertEquals(credSimulado.estaEnMora(hoy), true);
  assertEquals(credSimulado.diasMora(hoy), 35);

  const dto = credSimulado.toDTO(hoy);
  assertEquals(dto.edadCartera, '31_60');
  assert(dto.interesesMoraCausados! > 0);
  assertEquals(dto.avisoLey2157Estado, 'habilitado_reporte');
});
