import type {
  DecisionUnderwritingB2B,
  MatrizScoringB2BDto,
  PlazoCreditoDias,
  ReporteCentralRiesgoDto,
} from '@inventa/contracts';
import { EvaluadorCreditoB2B } from './EvaluadorCreditoB2B.ts';

export interface ComportamientoInternoCliente {
  creditosPagadosCount: number;
  creditosEnMoraActivaCount: number;
  diasMoraHistoricaMaximaInterna: number;
}

export interface ParametrosUnderwritingB2B {
  reporteCentral: ReporteCentralRiesgoDto;
  gananciaNetaMensual: number;
  antiguedadEmpresaMeses: number;
  plazoSolicitadoDias: PlazoCreditoDias;
  cupoSolicitado?: number;
  comportamientoInterno: ComportamientoInternoCliente;
  topePoliticaMaximo?: number;
}

export interface ResultadoEvaluacionUnderwriting {
  cupoBaseCapacidad: number;
  scoring: MatrizScoringB2BDto;
  decision: DecisionUnderwritingB2B;
  porcentajeCupoAplicado: number;
  cupoOtorgado: number;
  plazoOtorgadoDias: number;
  requierePagareElectronico: boolean;
  justificacionDecision: string;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const clamp = (min: number, max: number, v: number): number => Math.min(max, Math.max(min, v));

/**
 * Motor puro de riesgo crediticio B2B (Underwriting Colombia).
 *
 * Matriz de Scoring Ponderado:
 * - 40% Historial Externo (Central de Riesgo: Datacrédito / TransUnion, escala 300..950)
 * - 25% Comportamiento Interno (pagos históricos y mora en Inventa)
 * - 25% Capacidad Financiera (ganancia neta mensual frente a cupo base)
 * - 10% Antigüedad Empresarial (meses de constitución en Cámara de Comercio)
 *
 * Incluye reglas Knock-out inmediatas por reporte negativo activo o mora > 60 días.
 */
export class MotorScoringUnderwritingB2B {
  public static evaluar(params: ParametrosUnderwritingB2B): ResultadoEvaluacionUnderwriting {
    const topePolitica = params.topePoliticaMaximo ?? EvaluadorCreditoB2B.TOPE_POLITICA_DEFAULT;
    const ganancia = Math.max(0, params.gananciaNetaMensual);
    const antiguedad = Math.max(0, Math.floor(params.antiguedadEmpresaMeses));

    // 1. Cálculo de capacidad financiera base
    const evalPreliminar = EvaluadorCreditoB2B.evaluar({
      gananciaNetaMensual: ganancia,
      antiguedadEmpresaMeses: antiguedad,
      plazoCreditoDias: 30,
      topePoliticaMaximo: topePolitica,
    });

    const basePreliminar =
      evalPreliminar.cupoSugerido > 0
        ? evalPreliminar.cupoSugerido
        : ganancia >= EvaluadorCreditoB2B.UMBRAL_MINIMO_GANANCIA_NETA
        ? Math.min(topePolitica, Math.floor((ganancia * 0.25) / 100_000) * 100_000)
        : 0;

    const cupoBaseCapacidad =
      params.cupoSolicitado && params.cupoSolicitado > 0
        ? Math.min(basePreliminar, Math.floor(params.cupoSolicitado / 100_000) * 100_000)
        : basePreliminar;

    // 2. Puntaje Historial Externo (0..100) -> Peso 40%
    const puntajeHistorialExterno100 = round2(
      clamp(0, 100, ((params.reporteCentral.score - 300) / 650) * 100),
    );
    const ponderadoExterno40 = round2(puntajeHistorialExterno100 * 0.4);

    // 3. Puntaje Comportamiento Interno (0..100) -> Peso 25%
    let puntajeInterno = 75; // Base prudencial para empresa nueva sin incidentes internos
    if (params.comportamientoInterno.creditosEnMoraActivaCount > 0) {
      puntajeInterno = 0;
    } else {
      puntajeInterno += Math.min(25, params.comportamientoInterno.creditosPagadosCount * 5);
      if (params.comportamientoInterno.diasMoraHistoricaMaximaInterna > 30) {
        puntajeInterno -= 35;
      } else if (params.comportamientoInterno.diasMoraHistoricaMaximaInterna > 0) {
        puntajeInterno -= 15;
      }
    }
    const puntajeComportamientoInterno100 = round2(clamp(0, 100, puntajeInterno));
    const ponderadoInterno25 = round2(puntajeComportamientoInterno100 * 0.25);

    // 4. Puntaje Capacidad Financiera (0..100) -> Peso 25%
    let puntajeCapacidad = 20;
    if (ganancia >= 30_000_000) puntajeCapacidad = 98;
    else if (ganancia >= 15_000_000) puntajeCapacidad = 88;
    else if (ganancia >= 8_000_000) puntajeCapacidad = 75;
    else if (ganancia >= 4_000_000) puntajeCapacidad = 62;
    else if (ganancia >= EvaluadorCreditoB2B.UMBRAL_MINIMO_GANANCIA_NETA) puntajeCapacidad = 50;

    const puntajeCapacidadFinanciera100 = round2(clamp(0, 100, puntajeCapacidad));
    const ponderadoCapacidad25 = round2(puntajeCapacidadFinanciera100 * 0.25);

    // 5. Puntaje Antigüedad Empresarial (0..100) -> Peso 10%
    let puntajeAntiguedad = 35;
    if (antiguedad >= 60) puntajeAntiguedad = 100;
    else if (antiguedad >= 36) puntajeAntiguedad = 90;
    else if (antiguedad >= 12) puntajeAntiguedad = 70;

    const puntajeAntiguedad100 = round2(puntajeAntiguedad);
    const ponderadoAntiguedad10 = round2(puntajeAntiguedad100 * 0.1);

    const scorePonderadoFinal = round2(
      ponderadoExterno40 + ponderadoInterno25 + ponderadoCapacidad25 + ponderadoAntiguedad10,
    );

    // 6. Evaluación de Knock-out Rules (Reglas de exclusión directa)
    let reglaKnockout: string | null = null;
    if (params.reporteCentral.diasMoraActiva > 60 || params.reporteCentral.reporteNegativoActivo) {
      reglaKnockout = `Knock-out por reporte negativo activo en Central de Riesgo (mora activa de ${params.reporteCentral.diasMoraActiva} días > 60 días permitidos).`;
    } else if (params.reporteCentral.score < 450) {
      reglaKnockout = `Knock-out por Score crítico en Central de Riesgo (${params.reporteCentral.score} < mínimo de política 450).`;
    } else if (params.comportamientoInterno.creditosEnMoraActivaCount > 0) {
      reglaKnockout = 'Knock-out por obligaciones vencidas en mora activa dentro de Inventa.';
    } else if (cupoBaseCapacidad < EvaluadorCreditoB2B.UMBRAL_MINIMO_CUPO) {
      reglaKnockout = `Capacidad financiera insuficiente para originar cupo rotativo mínimo ($${EvaluadorCreditoB2B.UMBRAL_MINIMO_CUPO.toLocaleString('es-CO')} COP).`;
    }

    const scoring: MatrizScoringB2BDto = {
      puntajeHistorialExterno100,
      ponderadoExterno40,
      puntajeComportamientoInterno100,
      ponderadoInterno25,
      puntajeCapacidadFinanciera100,
      ponderadoCapacidad25,
      puntajeAntiguedad100,
      ponderadoAntiguedad10,
      scorePonderadoFinal,
      knockoutDisparado: reglaKnockout !== null,
      reglaKnockout,
    };

    if (reglaKnockout !== null) {
      return {
        cupoBaseCapacidad,
        scoring,
        decision: 'rechazado_knockout',
        porcentajeCupoAplicado: 0,
        cupoOtorgado: 0,
        plazoOtorgadoDias: 0,
        requierePagareElectronico: false,
        justificacionDecision: `${reglaKnockout} Cliente restringido exclusivamente a ventas de contado o transferencia anticipada.`,
      };
    }

    // Escenario A: Perfil Triple A (Score >= 800, 0 mora activa, ponderado >= 75)
    if (
      params.reporteCentral.score >= 800 &&
      params.reporteCentral.diasMoraActiva === 0 &&
      scorePonderadoFinal >= 75
    ) {
      return {
        cupoBaseCapacidad,
        scoring,
        decision: 'aprobado_automatico',
        porcentajeCupoAplicado: 100,
        cupoOtorgado: cupoBaseCapacidad,
        plazoOtorgadoDias: 60,
        requierePagareElectronico: true,
        justificacionDecision: `Aprobación automática Triple A (Score externo ${params.reporteCentral.score}, ponderado ${scorePonderadoFinal}/100): se asigna el 100% del cupo ($${cupoBaseCapacidad.toLocaleString('es-CO')} COP) con plazo preferencial de 60 días.`,
      };
    }

    // Escenario B: Riesgo Medio (Score 550..799 o ponderado 50..74) -> 50% cupo, 30 días
    if (params.reporteCentral.score >= 550 && scorePonderadoFinal >= 50) {
      const cupoCondicionado = Math.max(
        EvaluadorCreditoB2B.UMBRAL_MINIMO_CUPO,
        Math.floor((cupoBaseCapacidad * 0.5) / 100_000) * 100_000,
      );
      return {
        cupoBaseCapacidad,
        scoring,
        decision: 'aprobado_condicionado',
        porcentajeCupoAplicado: 50,
        cupoOtorgado: cupoCondicionado,
        plazoOtorgadoDias: 30,
        requierePagareElectronico: true,
        justificacionDecision: `Aprobación condicionada por Riesgo Medio (Score externo ${params.reporteCentral.score}, mora histórica ${params.reporteCentral.moraHistoricaMaximaDias}d, ponderado ${scorePonderadoFinal}/100): se otorga el 50% del cupo base ($${cupoCondicionado.toLocaleString('es-CO')} COP) y plazo máximo de 30 días.`,
      };
    }

    // Escenario C: Zona gris -> Comité / Super Admin
    const cupoComite = Math.max(
      EvaluadorCreditoB2B.UMBRAL_MINIMO_CUPO,
      Math.floor((cupoBaseCapacidad * 0.35) / 100_000) * 100_000,
    );
    return {
      cupoBaseCapacidad,
      scoring,
      decision: 'pendiente_superadmin',
      porcentajeCupoAplicado: 35,
      cupoOtorgado: cupoComite,
      plazoOtorgadoDias: 15,
      requierePagareElectronico: true,
      justificacionDecision: `Puntaje ponderado en franja de revisión manual (${scorePonderadoFinal}/100). Requiere comité o autorización expresa del Super Admin.`,
    };
  }
}
