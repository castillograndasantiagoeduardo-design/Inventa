import type {
  CreditoB2BDto,
  EstadoAvisoLey2157,
  EstadoCarteraB2B,
  EstadoCreditoPersistido,
} from '@inventa/contracts';
import { LiquidadorMoraYUsuraColombia } from '../services/LiquidadorMoraYUsuraColombia.ts';

const MS_POR_DIA = 1000 * 60 * 60 * 24;

/**
 * Entidad de dominio que representa una obligación de crédito corporativo B2B
 * originada por una factura emitida con medio de pago `credito_corporativo`.
 *
 * El estado `en_mora` no se persiste: se deriva dinámicamente comparando el
 * saldo pendiente y la fecha de vencimiento contra la fecha de referencia.
 * Los intereses de mora se liquidan EXCLUSIVAMENTE sobre `saldoCapital` (sin IVA y sin anatocismo).
 */
export class CreditoB2B {
  constructor(
    public readonly id: string,
    public readonly facturaId: string,
    public readonly facturaConsecutivo: number,
    public readonly clienteId: string,
    public readonly clienteNombre: string,
    public readonly sucursalId: number,
    public readonly monto: number,
    public readonly saldo: number,
    public readonly fechaEmision: Date,
    public readonly fechaVencimiento: Date,
    public readonly estadoPersistido: EstadoCreditoPersistido = 'vigente',
    public readonly createdAt: Date = new Date(),
    public readonly capitalInicial: number = monto,
    public readonly impuestosFactura: number = 0,
    public readonly saldoCapital: number = Math.min(saldo, capitalInicial),
    public readonly retencionesAplicadas: number = 0,
    public readonly interesesMoraPagados: number = 0,
    public readonly tasaIbcEaReferencia: number = LiquidadorMoraYUsuraColombia.IBC_EA_DEFAULT_PCT,
    public readonly avisoLey2157Fecha: Date | null = null,
    public readonly avisoLey2157EstadoPersistido: EstadoAvisoLey2157 = 'sin_aviso',
    public readonly diasSimuladosOffset: number = 0,
  ) {}

  /** Fecha efectiva de referencia contemplando el desplazamiento del simulador Sandbox (+días). */
  public fechaReferenciaEfectiva(referencia: Date = new Date()): Date {
    if (this.diasSimuladosOffset === 0) return referencia;
    return new Date(referencia.getTime() + this.diasSimuladosOffset * MS_POR_DIA);
  }

  /** Indica si la obligación ya fue saldada en su totalidad. */
  public get estaPagado(): boolean {
    return this.saldo <= 0.001 || this.estadoPersistido === 'pagado';
  }

  /** Monto acumulado abonado hasta el momento (efectivo + retenciones certificadas). */
  public get totalAbonado(): number {
    return Math.max(0, Math.round((this.monto - this.saldo) * 100) / 100);
  }

  /** Indica si el crédito tiene saldo pendiente y su fecha de vencimiento ya pasó. */
  public estaEnMora(referencia: Date = new Date()): boolean {
    if (this.estaPagado) return false;
    const refEfectiva = this.fechaReferenciaEfectiva(referencia);
    return this.fechaVencimiento.getTime() < refEfectiva.getTime();
  }

  /** Estado operativo derivado: `pagado`, `en_mora` o `vigente`. */
  public estadoDerivado(referencia: Date = new Date()): EstadoCarteraB2B {
    if (this.estaPagado) return 'pagado';
    if (this.estaEnMora(referencia)) return 'en_mora';
    return 'vigente';
  }

  /** Días de mora transcurridos desde el vencimiento (0 si no está vencido o está pagado). */
  public diasMora(referencia: Date = new Date()): number {
    if (!this.estaEnMora(referencia)) return 0;
    const refEfectiva = this.fechaReferenciaEfectiva(referencia);
    const diffMs = refEfectiva.getTime() - this.fechaVencimiento.getTime();
    return Math.max(1, Math.floor(diffMs / MS_POR_DIA));
  }

  /** Antigüedad de la obligación en días desde la fecha de emisión. */
  public diasTranscurridos(referencia: Date = new Date()): number {
    const refEfectiva = this.fechaReferenciaEfectiva(referencia);
    const diffMs = refEfectiva.getTime() - this.fechaEmision.getTime();
    return Math.max(0, Math.floor(diffMs / MS_POR_DIA));
  }

  /** Liquidación legal de mora sobre saldo de capital puro respetando límite de usura (1.5 x IBC). */
  public liquidarMora(referencia: Date = new Date()) {
    return LiquidadorMoraYUsuraColombia.liquidarObligacion({
      saldoTotalPendiente: this.saldo,
      saldoCapitalPendiente: this.saldoCapital,
      diasMora: this.diasMora(referencia),
      tasaIbcEaPct: this.tasaIbcEaReferencia,
    });
  }

  /** Evaluación del preaviso de 20 días calendario según Ley 2157 de 2021. */
  public evaluarLey2157(referencia: Date = new Date()) {
    const refEfectiva = this.fechaReferenciaEfectiva(referencia);
    return LiquidadorMoraYUsuraColombia.evaluarLey2157({
      estaPagado: this.estaPagado,
      diasMora: this.diasMora(referencia),
      avisoEnviadoEn: this.avisoLey2157Fecha,
      fechaReferencia: refEfectiva,
    });
  }

  public toDTO(referencia: Date = new Date()): CreditoB2BDto {
    const liq = this.liquidarMora(referencia);
    const ley2157 = this.evaluarLey2157(referencia);
    const totalExigibleConMora = Math.round((this.saldo + liq.interesesMoraCausados) * 100) / 100;

    return {
      id: this.id,
      facturaId: this.facturaId,
      facturaConsecutivo: this.facturaConsecutivo,
      clienteId: this.clienteId,
      clienteNombre: this.clienteNombre,
      sucursalId: this.sucursalId,
      monto: this.monto,
      saldo: this.saldo,
      totalAbonado: this.totalAbonado,
      fechaEmision: this.fechaEmision.toISOString(),
      fechaVencimiento: this.fechaVencimiento.toISOString(),
      estado: this.estadoDerivado(referencia),
      diasMora: liq.diasMora,
      diasTranscurridos: this.diasTranscurridos(referencia),
      createdAt: this.createdAt.toISOString(),
      capitalInicial: this.capitalInicial,
      impuestosFactura: this.impuestosFactura,
      saldoCapital: liq.saldoCapitalBase,
      retencionesAplicadas: this.retencionesAplicadas,
      interesesMoraCausados: liq.interesesMoraCausados,
      interesesMoraPagados: this.interesesMoraPagados,
      tasaIbcEa: liq.tasaIbcEaPct,
      tasaUsuraEa: liq.tasaUsuraMaximaEaPct,
      tasaMoraDiariaPct: liq.tasaEfectivaDiariaPct,
      totalExigibleConMora,
      edadCartera: liq.edadCartera,
      avisoLey2157Estado: ley2157.estado,
      avisoLey2157Fecha: this.avisoLey2157Fecha ? this.avisoLey2157Fecha.toISOString() : null,
      diasCalendarioDesdeAvisoLey2157: ley2157.diasCalendarioTranscurridos,
      diasRestantesParaReporteLey2157: ley2157.diasCalendarioRestantes,
      diasSimuladosOffset: this.diasSimuladosOffset,
    };
  }
}
