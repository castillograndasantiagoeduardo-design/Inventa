import type {
  EdadCarteraB2B,
  EdadesCarteraResumenDto,
  EstadoAvisoLey2157,
} from '@inventa/contracts';

const MS_POR_DIA = 24 * 60 * 60 * 1000;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const round6 = (n: number): number => Math.round(n * 1_000_000) / 1_000_000;

export interface LiquidacionMoraResultado {
  diasMora: number;
  saldoCapitalBase: number;
  tasaIbcEaPct: number;
  tasaUsuraMaximaEaPct: number;
  tasaAplicadaEaPct: number;
  tasaEfectivaDiaria: number;
  tasaEfectivaDiariaPct: number;
  interesesMoraCausados: number;
  edadCartera: EdadCarteraB2B;
}

export interface EvaluacionLey2157Resultado {
  estado: EstadoAvisoLey2157;
  diasCalendarioTranscurridos: number | null;
  diasCalendarioRestantes: number | null;
  fechaHabilitacionReporte: Date | null;
  puedeReportarEnCentrales: boolean;
}

/**
 * Servicio puro de dominio para liquidación legal de cartera morosa en Colombia:
 *
 * 1. Prohibición estricta de anatocismo (Art. 886 C.Co. / Art. 2235 C.C.) y prohibición
 *    de cobrar intereses sobre impuestos (IVA): la base de mora es EXCLUSIVAMENTE `saldoCapital`.
 * 2. Límite máximo de Usura certificado por la Superintendencia Financiera de Colombia:
 *    `Tasa Usura E.A. = 1.5 × IBC E.A.`
 * 3. Conversión exponencial exacta Efectiva Anual -> Efectiva Diaria:
 *    `i_diaria = (1 + i_EA)^(1/365) - 1`.
 * 4. Bloqueo automático de cupo a $0 desde el día +1 de mora.
 * 5. Preaviso obligatorio de 20 días calendario antes de reporte negativo (Ley 2157 de 2021).
 */
export class LiquidadorMoraYUsuraColombia {
  /** Interés Bancario Corriente (IBC) Efectivo Anual de referencia (parametrizable). */
  public static readonly IBC_EA_DEFAULT_PCT = 19.0;
  public static readonly MULTIPLICADOR_USURA_LEGAL = 1.5;
  public static readonly DIAS_PREAVISO_LEY_2157 = 20;

  public static calcularTasaUsuraEa(ibcEaPct: number = LiquidadorMoraYUsuraColombia.IBC_EA_DEFAULT_PCT): number {
    return round2(Math.max(0, ibcEaPct) * LiquidadorMoraYUsuraColombia.MULTIPLICADOR_USURA_LEGAL);
  }

  public static convertirEaATasaDiaria(tasaEaPct: number): number {
    if (tasaEaPct <= 0) return 0;
    return Math.pow(1 + tasaEaPct / 100, 1 / 365) - 1;
  }

  public static clasificarEdadCartera(diasMora: number, estaPagado: boolean): EdadCarteraB2B {
    if (estaPagado || diasMora <= 0) return 'al_dia';
    if (diasMora <= 30) return '0_30';
    if (diasMora <= 60) return '31_60';
    if (diasMora <= 90) return '61_90';
    return 'mas_90';
  }

  public static liquidarObligacion(params: {
    saldoTotalPendiente: number;
    saldoCapitalPendiente: number;
    diasMora: number;
    tasaIbcEaPct?: number;
    tasaPactadaEaPct?: number;
  }): LiquidacionMoraResultado {
    const estaPagado = params.saldoTotalPendiente <= 0.001;
    const diasMora = estaPagado ? 0 : Math.max(0, Math.floor(params.diasMora));
    const saldoCapitalBase = estaPagado
      ? 0
      : round2(Math.max(0, Math.min(params.saldoCapitalPendiente, params.saldoTotalPendiente)));

    const tasaIbcEaPct = params.tasaIbcEaPct ?? LiquidadorMoraYUsuraColombia.IBC_EA_DEFAULT_PCT;
    const tasaUsuraMaximaEaPct = LiquidadorMoraYUsuraColombia.calcularTasaUsuraEa(tasaIbcEaPct);
    const tasaAplicadaEaPct = Math.min(
      params.tasaPactadaEaPct ?? tasaUsuraMaximaEaPct,
      tasaUsuraMaximaEaPct,
    );

    const tasaEfectivaDiaria = LiquidadorMoraYUsuraColombia.convertirEaATasaDiaria(tasaAplicadaEaPct);
    const interesesMoraCausados =
      diasMora > 0 && saldoCapitalBase > 0
        ? round2(saldoCapitalBase * tasaEfectivaDiaria * diasMora)
        : 0;

    return {
      diasMora,
      saldoCapitalBase,
      tasaIbcEaPct,
      tasaUsuraMaximaEaPct,
      tasaAplicadaEaPct,
      tasaEfectivaDiaria,
      tasaEfectivaDiariaPct: round6(tasaEfectivaDiaria * 100),
      interesesMoraCausados,
      edadCartera: LiquidadorMoraYUsuraColombia.clasificarEdadCartera(diasMora, estaPagado),
    };
  }

  /**
   * Regla estricta de protección de cartera: desde el día +1 de mora en cualquier factura,
   * el cupo disponible efectivo del cliente cae inmediatamente a $0 COP.
   */
  public static calcularCupoDisponibleConBloqueoMora(params: {
    creditoHabilitado: boolean;
    cupoAprobado: number;
    cupoUtilizado: number;
    diasMoraMaximaActiva: number;
  }): { bloqueadoPorMora: boolean; cupoDisponibleEfectivo: number } {
    if (!params.creditoHabilitado) {
      return { bloqueadoPorMora: false, cupoDisponibleEfectivo: 0 };
    }
    if (params.diasMoraMaximaActiva >= 1) {
      return { bloqueadoPorMora: true, cupoDisponibleEfectivo: 0 };
    }
    const disponible = Math.max(0, round2(params.cupoAprobado - params.cupoUtilizado));
    return { bloqueadoPorMora: false, cupoDisponibleEfectivo: disponible };
  }

  public static evaluarLey2157(params: {
    estaPagado: boolean;
    diasMora: number;
    avisoEnviadoEn: Date | null;
    fechaReferencia?: Date;
  }): EvaluacionLey2157Resultado {
    const referencia = params.fechaReferencia ?? new Date();

    if (params.estaPagado) {
      return {
        estado: params.avisoEnviadoEn ? 'subsanado' : 'sin_aviso',
        diasCalendarioTranscurridos: null,
        diasCalendarioRestantes: null,
        fechaHabilitacionReporte: null,
        puedeReportarEnCentrales: false,
      };
    }

    if (params.diasMora <= 0 || !params.avisoEnviadoEn) {
      return {
        estado: 'sin_aviso',
        diasCalendarioTranscurridos: null,
        diasCalendarioRestantes: params.diasMora > 0 ? LiquidadorMoraYUsuraColombia.DIAS_PREAVISO_LEY_2157 : null,
        fechaHabilitacionReporte: null,
        puedeReportarEnCentrales: false,
      };
    }

    const fechaHabilitacion = new Date(
      params.avisoEnviadoEn.getTime() + LiquidadorMoraYUsuraColombia.DIAS_PREAVISO_LEY_2157 * MS_POR_DIA,
    );
    const transcurridos = Math.max(
      0,
      Math.floor((referencia.getTime() - params.avisoEnviadoEn.getTime()) / MS_POR_DIA),
    );
    const restantes = Math.max(0, LiquidadorMoraYUsuraColombia.DIAS_PREAVISO_LEY_2157 - transcurridos);
    const habilitado = transcurridos >= LiquidadorMoraYUsuraColombia.DIAS_PREAVISO_LEY_2157;

    return {
      estado: habilitado ? 'habilitado_reporte' : 'aviso_enviado',
      diasCalendarioTranscurridos: transcurridos,
      diasCalendarioRestantes: restantes,
      fechaHabilitacionReporte: fechaHabilitacion,
      puedeReportarEnCentrales: habilitado,
    };
  }

  public static agregarEdadesCartera(
    obligaciones: ReadonlyArray<{ saldo: number; diasMora: number; estaPagado: boolean }>,
  ): EdadesCarteraResumenDto {
    const resumen: EdadesCarteraResumenDto = {
      alDia: 0,
      de0a30: 0,
      de31a60: 0,
      de61a90: 0,
      mas90: 0,
    };

    for (const ob of obligaciones) {
      if (ob.estaPagado || ob.saldo <= 0.001) continue;
      const bucket = LiquidadorMoraYUsuraColombia.clasificarEdadCartera(ob.diasMora, false);
      if (bucket === 'al_dia') resumen.alDia = round2(resumen.alDia + ob.saldo);
      else if (bucket === '0_30') resumen.de0a30 = round2(resumen.de0a30 + ob.saldo);
      else if (bucket === '31_60') resumen.de31a60 = round2(resumen.de31a60 + ob.saldo);
      else if (bucket === '61_90') resumen.de61a90 = round2(resumen.de61a90 + ob.saldo);
      else resumen.mas90 = round2(resumen.mas90 + ob.saldo);
    }

    return resumen;
  }
}
