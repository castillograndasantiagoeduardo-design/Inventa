import type {
  DesgloseTributarioColombiaDto,
  PerfilFiscalClienteDto,
  TarifaIvaColombia,
} from '@inventa/contracts';

export interface LineaCalculoTributario {
  cantidad: number;
  precioUnitario: number;
  descuento?: number;
  tarifaIva?: number;
}

export interface LineaLiquidadaTributaria {
  cantidad: number;
  precioUnitario: number;
  descuento: number;
  subtotal: number;
  tarifaIva: TarifaIvaColombia;
  valorIva: number;
}

export interface PerfilFiscalEmisor {
  granContribuyente: boolean;
  responsableIva: boolean;
  autorretenedor: boolean;
  regimenTributario: 'ordinario' | 'simple' | 'no_responsable';
}

export interface ParametrosMotorTributario {
  uvtCop?: number;
  topeUvtCompras?: number;
  tarifaReteFuenteDeclarantePct?: number;
  tarifaReteIvaPct?: number;
  emisor?: PerfilFiscalEmisor;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function normalizarTarifaIva(tarifa?: number): TarifaIvaColombia {
  if (tarifa === 5) return 5;
  if (tarifa === 19) return 19;
  return 0;
}

/**
 * Motor puro de liquidación tributaria B2B para Colombia:
 * - IVA pluritarifa por ítem (0% excluido/exento, 5% diferencial, 19% tarifa general).
 * - Retención en la fuente a título de Renta por compras generales (2.5% sobre base >= 27 UVT).
 * - Retención en la fuente a título de IVA — ReteIVA (15% del IVA según calidad de Gran Contribuyente / RST).
 * - Retención de Industria y Comercio — ReteICA (tarifa municipal por mil ‰ sobre subtotal).
 */
export class MotorTributarioColombia {
  public static readonly UVT_REFERENCIA_DEFAULT = 52_374;
  public static readonly TOPE_UVT_RETEFUENTE_COMPRAS = 27;
  public static readonly TARIFA_RETEFUENTE_COMPRAS_PCT = 2.5;
  public static readonly TARIFA_RETEIVA_PCT = 15;

  public static readonly EMISOR_DEFAULT: PerfilFiscalEmisor = {
    granContribuyente: false,
    responsableIva: true,
    autorretenedor: false,
    regimenTributario: 'ordinario',
  };

  public static readonly COMPRADOR_B2B_DEFAULT: PerfilFiscalClienteDto = {
    granContribuyente: false,
    responsableIva: true,
    autorretenedor: false,
    regimenTributario: 'ordinario',
    tarifaIcaPorMil: 9.66,
    actividadCiiu: null,
  };

  public static liquidarLineas(
    items: ReadonlyArray<LineaCalculoTributario>,
    emisorResponsableIva = true,
  ): Array<{
    cantidad: number;
    precioUnitario: number;
    descuento: number;
    subtotal: number;
    tarifaIva: TarifaIvaColombia;
    valorIva: number;
  }> {
    return items.map((item) => {
      const descuento = item.descuento ?? 0;
      const subtotal = Math.max(0, round2(item.cantidad * item.precioUnitario - descuento));
      const tarifaIva = emisorResponsableIva ? normalizarTarifaIva(item.tarifaIva) : 0;
      const valorIva = round2(subtotal * (tarifaIva / 100));
      return {
        cantidad: item.cantidad,
        precioUnitario: item.precioUnitario,
        descuento,
        subtotal,
        tarifaIva,
        valorIva,
      };
    });
  }

  public static calcularDesglose(
    items: ReadonlyArray<LineaCalculoTributario>,
    compradorInput?: Partial<PerfilFiscalClienteDto> | null,
    params: ParametrosMotorTributario = {},
  ): DesgloseTributarioColombiaDto {
    const emisor = params.emisor ?? MotorTributarioColombia.EMISOR_DEFAULT;
    const comprador: PerfilFiscalClienteDto = {
      ...MotorTributarioColombia.COMPRADOR_B2B_DEFAULT,
      ...(compradorInput ?? {}),
    };

    const uvt = params.uvtCop ?? MotorTributarioColombia.UVT_REFERENCIA_DEFAULT;
    const topeUvt = params.topeUvtCompras ?? MotorTributarioColombia.TOPE_UVT_RETEFUENTE_COMPRAS;
    const baseMinimaCop = round2(uvt * topeUvt);
    const tarifaReteFuentePct =
      params.tarifaReteFuenteDeclarantePct ?? MotorTributarioColombia.TARIFA_RETEFUENTE_COMPRAS_PCT;
    const tarifaReteIvaPct = params.tarifaReteIvaPct ?? MotorTributarioColombia.TARIFA_RETEIVA_PCT;

    const lineas = MotorTributarioColombia.liquidarLineas(items, emisor.responsableIva);

    let subtotalBase = 0;
    let iva0Base = 0;
    let iva5Base = 0;
    let iva5Valor = 0;
    let iva19Base = 0;
    let iva19Valor = 0;

    for (const l of lineas) {
      subtotalBase = round2(subtotalBase + l.subtotal);
      if (l.tarifaIva === 5) {
        iva5Base = round2(iva5Base + l.subtotal);
        iva5Valor = round2(iva5Valor + l.valorIva);
      } else if (l.tarifaIva === 19) {
        iva19Base = round2(iva19Base + l.subtotal);
        iva19Valor = round2(iva19Valor + l.valorIva);
      } else {
        iva0Base = round2(iva0Base + l.subtotal);
      }
    }

    const totalIva = round2(iva5Valor + iva19Valor);
    const totalFacturaBruto = round2(subtotalBase + totalIva);
    const notasFiscales: string[] = [];

    const superaBaseMinima = subtotalBase >= baseMinimaCop;
    const compradorAgenteRetenedor =
      comprador.granContribuyente || comprador.regimenTributario === 'ordinario';

    // 1. ReteFuente por compras generales (2.5%)
    let aplicaReteFuente = false;
    let reteFuente = 0;

    if (emisor.autorretenedor) {
      notasFiscales.push('No aplica ReteFuente: el emisor es Autorretenedor en Renta.');
    } else if (emisor.regimenTributario === 'simple') {
      notasFiscales.push('No aplica ReteFuente: el vendedor pertenece al Régimen Simple (Art. 911 E.T.).');
    } else if (comprador.regimenTributario === 'simple') {
      notasFiscales.push('No aplica ReteFuente: adquirente en Régimen Simple no actúa como agente retenedor de renta.');
    } else if (!compradorAgenteRetenedor) {
      notasFiscales.push('No aplica ReteFuente: el adquirente no es agente de retención.');
    } else if (!superaBaseMinima) {
      notasFiscales.push(
        `No aplica ReteFuente: subtotal ($${subtotalBase.toLocaleString('es-CO')}) inferior a base mínima de ${topeUvt} UVT ($${baseMinimaCop.toLocaleString('es-CO')}).`,
      );
    } else {
      aplicaReteFuente = true;
      reteFuente = round2(subtotalBase * (tarifaReteFuentePct / 100));
      notasFiscales.push(`Aplica ReteFuente (${tarifaReteFuentePct}% compras generales sobre base gravable).`);
    }

    // 2. ReteIVA (15% sobre el impuesto IVA)
    let aplicaReteIva = false;
    let reteIva = 0;

    if (totalIva <= 0) {
      notasFiscales.push('No aplica ReteIVA: la operación no genera IVA mayor a $0.');
    } else if (!superaBaseMinima) {
      notasFiscales.push('No aplica ReteIVA: base gravable inferior a cuantía mínima legal.');
    } else if (
      comprador.granContribuyente &&
      emisor.responsableIva &&
      !emisor.granContribuyente &&
      !emisor.autorretenedor
    ) {
      aplicaReteIva = true;
      reteIva = round2(totalIva * (tarifaReteIvaPct / 100));
      notasFiscales.push(`Aplica ReteIVA (${tarifaReteIvaPct}% del IVA): el adquirente es Gran Contribuyente.`);
    } else if (
      (comprador.responsableIva || comprador.granContribuyente) &&
      emisor.regimenTributario === 'simple'
    ) {
      aplicaReteIva = true;
      reteIva = round2(totalIva * (tarifaReteIvaPct / 100));
      notasFiscales.push(`Aplica ReteIVA (${tarifaReteIvaPct}% del IVA): compra a responsable del Régimen Simple.`);
    } else {
      notasFiscales.push('No aplica ReteIVA según cruce de responsabilidades fiscales (Art. 437-2 E.T.).');
    }

    // 3. ReteICA (tarifa municipal por mil ‰)
    let aplicaReteIca = false;
    let reteIca = 0;
    const tarifaIcaPorMil = Math.max(0, Number(comprador.tarifaIcaPorMil ?? 0));

    if (emisor.autorretenedor) {
      notasFiscales.push('No aplica ReteICA: emisor autorretenedor.');
    } else if (
      superaBaseMinima &&
      tarifaIcaPorMil > 0 &&
      (comprador.granContribuyente ||
        (comprador.regimenTributario === 'ordinario' && comprador.responsableIva))
    ) {
      aplicaReteIca = true;
      reteIca = round2(subtotalBase * (tarifaIcaPorMil / 1000));
      notasFiscales.push(`Aplica ReteICA (${tarifaIcaPorMil}‰ sobre base antes de IVA).`);
    }

    const totalRetenciones = round2(reteFuente + reteIva + reteIca);
    const netoAPagar = Math.max(0, round2(totalFacturaBruto - totalRetenciones));

    return {
      subtotalBase,
      iva0Base,
      iva5Base,
      iva5Valor,
      iva19Base,
      iva19Valor,
      totalIva,
      totalFacturaBruto,
      aplicaReteFuente,
      tarifaReteFuentePct: aplicaReteFuente ? tarifaReteFuentePct : 0,
      reteFuente,
      aplicaReteIva,
      tarifaReteIvaPct: aplicaReteIva ? tarifaReteIvaPct : 0,
      reteIva,
      aplicaReteIca,
      tarifaReteIcaPorMil: aplicaReteIca ? tarifaIcaPorMil : 0,
      reteIca,
      totalRetenciones,
      netoAPagar,
      uvtReferencia: uvt,
      baseMinimaReteFuenteCop: baseMinimaCop,
      notasFiscales,
    };
  }
}
