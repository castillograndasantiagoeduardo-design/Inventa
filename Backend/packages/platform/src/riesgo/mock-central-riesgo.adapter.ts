import type { ReporteCentralRiesgoDto } from '@inventa/contracts';
import type {
  ConsultaCentralRiesgoParams,
  ICentralRiesgoGateway,
} from '@inventa/core';

/**
 * Adaptador Sandbox/Mock de Central de Riesgo Financiero (Datacrédito Experian / TransUnion).
 *
 * Incluye los 3 NITs semilla oficiales para demostración en vivo:
 * - 900111111-1: Triple A (Score 890, 0 mora) -> Aprobación automática cupo 100%, 60 días
 * - 900222222-2: Riesgo Medio (Score 640, mora histórica leve) -> Aprobación condicionada 50% cupo, 30 días
 * - 900333333-3: Reportado (Score 380, mora activa > 60 días) -> Knock-out automático, solo contado
 */
export class MockCentralRiesgoAdapter implements ICentralRiesgoGateway {
  public readonly nombreProveedor = 'Datacrédito Experian / TransUnion (Sandbox Mock)';

  public async consultarHistorialCrediticio(
    params: ConsultaCentralRiesgoParams,
  ): Promise<ReporteCentralRiesgoDto> {
    const limpio = params.nitCompleto.trim().replace(/[\s.]/g, '');
    const base = params.nitBase.trim().replace(/\D/g, '');
    const fechaConsulta = new Date().toISOString();

    // Semilla 1: Triple A (900111111-1)
    if (limpio === '900111111-1' || base === '900111111') {
      return Promise.resolve({
        nitConsultado: limpio || '900111111-1',
        nitBase: '900111111',
        central: this.nombreProveedor,
        score: 890,
        calificacion: 'AAA',
        diasMoraActiva: 0,
        moraHistoricaMaximaDias: 0,
        obligacionesVigentesExternas: 4,
        endeudamientoTotalCop: 18_500_000,
        reporteNegativoActivo: false,
        esNitSemillaDemo: true,
        resumenEjecutivo:
          'Perfil Triple A (Score 890/950): cero días de mora histórica y excelente hábito de pago en sector real y financiero. Elegible para aprobación automática y plazo de 60 días.',
        fechaConsulta,
      });
    }

    // Semilla 2: Riesgo Medio (900222222-2)
    if (limpio === '900222222-2' || base === '900222222') {
      return Promise.resolve({
        nitConsultado: limpio || '900222222-2',
        nitBase: '900222222',
        central: this.nombreProveedor,
        score: 640,
        calificacion: 'BBB',
        diasMoraActiva: 0,
        moraHistoricaMaximaDias: 24,
        obligacionesVigentesExternas: 3,
        endeudamientoTotalCop: 31_200_000,
        reporteNegativoActivo: false,
        esNitSemillaDemo: true,
        resumenEjecutivo:
          'Riesgo Medio (Score 640/950): obligaciones al día actualmente, pero presenta mora histórica leve (24 días en los últimos 12 meses). Se recomienda aprobación condicionada al 50% del cupo y plazo máximo de 30 días.',
        fechaConsulta,
      });
    }

    // Semilla 3: Reportado / Knock-out (900333333-3)
    if (limpio === '900333333-3' || base === '900333333') {
      return Promise.resolve({
        nitConsultado: limpio || '900333333-3',
        nitBase: '900333333',
        central: this.nombreProveedor,
        score: 380,
        calificacion: 'E',
        diasMoraActiva: 78,
        moraHistoricaMaximaDias: 95,
        obligacionesVigentesExternas: 5,
        endeudamientoTotalCop: 64_800_000,
        reporteNegativoActivo: true,
        esNitSemillaDemo: true,
        resumenEjecutivo:
          'ALERTA CRÍTICA — Reportado con mora activa de 78 días (> 60 días) y Score 380/950. Dispara regla Knock-out de rechazo automático; operar únicamente de contado.',
        fechaConsulta,
      });
    }

    // Otros NITs válidos: simulación determinista reproducible a partir de los dígitos del NIT
    let hash = 0;
    for (let i = 0; i < base.length; i++) {
      hash = (hash * 31 + base.charCodeAt(i)) % 1000;
    }
    const score = 660 + (hash % 210); // Entre 660 y 869
    const calificacion = score >= 800 ? 'AAA' : score >= 730 ? 'AA' : 'BBB';
    const moraHistorica = score >= 800 ? 0 : 12;

    return Promise.resolve({
      nitConsultado: limpio,
      nitBase: base,
      central: this.nombreProveedor,
      score,
      calificacion,
      diasMoraActiva: 0,
      moraHistoricaMaximaDias: moraHistorica,
      obligacionesVigentesExternas: 2 + (hash % 4),
      endeudamientoTotalCop: (10 + (hash % 25)) * 1_000_000,
      reporteNegativoActivo: false,
      esNitSemillaDemo: false,
      resumenEjecutivo: `Consulta simulada determinista en Sandbox para ${params.razonSocial} (Score ${score}/950, calificación ${calificacion}).`,
      fechaConsulta,
    });
  }
}
