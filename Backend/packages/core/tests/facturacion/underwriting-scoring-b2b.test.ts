import { assert, assertEquals } from 'jsr:@std/assert@^1';
import { MotorScoringUnderwritingB2B } from '../../src/modules/facturacion/domain/services/MotorScoringUnderwritingB2B.ts';

Deno.test('MotorScoringUnderwritingB2B: Escenario 1 (900111111-1 Score 890, 0 mora) aprueba 100% cupo y 60 días', () => {
  const res = MotorScoringUnderwritingB2B.evaluar({
    reporteCentral: {
      nitConsultado: '900111111-1',
      nitBase: '900111111',
      central: 'Datacrédito Sandbox',
      score: 890,
      calificacion: 'AAA',
      diasMoraActiva: 0,
      moraHistoricaMaximaDias: 0,
      obligacionesVigentesExternas: 2,
      endeudamientoTotalCop: 20_000_000,
      reporteNegativoActivo: false,
      esNitSemillaDemo: true,
      resumenEjecutivo: 'Triple A',
      fechaConsulta: new Date().toISOString(),
    },
    gananciaNetaMensual: 50_000_000,
    antiguedadEmpresaMeses: 48,
    plazoSolicitadoDias: 60,
    cupoSolicitado: 30_000_000,
    comportamientoInterno: {
      creditosPagadosCount: 3,
      creditosEnMoraActivaCount: 0,
      diasMoraHistoricaMaximaInterna: 0,
    },
  });

  assertEquals(res.decision, 'aprobado_automatico');
  assertEquals(res.porcentajeCupoAplicado, 100);
  assertEquals(res.plazoOtorgadoDias, 60);
  assertEquals(res.cupoOtorgado, res.cupoBaseCapacidad);
  assert(res.cupoOtorgado > 0);
  assert(res.scoring.scorePonderadoFinal >= 80);
});

Deno.test('MotorScoringUnderwritingB2B: Escenario 2 (900222222-2 Score 640, mora histórica leve) aprueba condicionado 50% y 30 días', () => {
  const res = MotorScoringUnderwritingB2B.evaluar({
    reporteCentral: {
      nitConsultado: '900222222-2',
      nitBase: '900222222',
      central: 'TransUnion Sandbox',
      score: 640,
      calificacion: 'BBB',
      diasMoraActiva: 0,
      moraHistoricaMaximaDias: 22,
      obligacionesVigentesExternas: 3,
      endeudamientoTotalCop: 35_000_000,
      reporteNegativoActivo: false,
      esNitSemillaDemo: true,
      resumenEjecutivo: 'Riesgo medio',
      fechaConsulta: new Date().toISOString(),
    },
    gananciaNetaMensual: 40_000_000,
    antiguedadEmpresaMeses: 24,
    plazoSolicitadoDias: 60,
    cupoSolicitado: 20_000_000,
    comportamientoInterno: {
      creditosPagadosCount: 0,
      creditosEnMoraActivaCount: 0,
      diasMoraHistoricaMaximaInterna: 0,
    },
  });

  assertEquals(res.decision, 'aprobado_condicionado');
  assertEquals(res.porcentajeCupoAplicado, 50);
  assertEquals(res.plazoOtorgadoDias, 30);
  assertEquals(res.cupoOtorgado, Math.floor((res.cupoBaseCapacidad * 0.5) / 100_000) * 100_000);
  assert(res.cupoOtorgado > 0);
});

Deno.test('MotorScoringUnderwritingB2B: Escenario 3 (900333333-3 Score 380, mora activa > 60d) dispara Knock-out automático', () => {
  const res = MotorScoringUnderwritingB2B.evaluar({
    reporteCentral: {
      nitConsultado: '900333333-3',
      nitBase: '900333333',
      central: 'Datacrédito Sandbox',
      score: 380,
      calificacion: 'E',
      diasMoraActiva: 75,
      moraHistoricaMaximaDias: 95,
      obligacionesVigentesExternas: 5,
      endeudamientoTotalCop: 90_000_000,
      reporteNegativoActivo: true,
      esNitSemillaDemo: true,
      resumenEjecutivo: 'Reportado mora > 60d',
      fechaConsulta: new Date().toISOString(),
    },
    gananciaNetaMensual: 60_000_000,
    antiguedadEmpresaMeses: 60,
    plazoSolicitadoDias: 30,
    cupoSolicitado: 25_000_000,
    comportamientoInterno: {
      creditosPagadosCount: 1,
      creditosEnMoraActivaCount: 0,
      diasMoraHistoricaMaximaInterna: 0,
    },
  });

  assertEquals(res.decision, 'rechazado_knockout');
  assertEquals(res.scoring.knockoutDisparado, true);
  assertEquals(res.cupoOtorgado, 0);
  assertEquals(res.plazoOtorgadoDias, 0);
});
