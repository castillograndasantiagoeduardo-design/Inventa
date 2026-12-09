import type {
  DesgloseTributarioColombiaDto,
  ParametrosFiscalesVigentesDto,
  PerfilFiscalClienteDto,
  PerfilFiscalEmisorDto,
  TarifaIvaColombia,
} from './tributario-colombia.schema.ts';

/**
 * Motor tributario B2B de Colombia — FUNCIÓN PURA COMPARTIDA.
 *
 * Vive en `@inventa/contracts` para que el backend (que es quien liquida de verdad) y la
 * vista previa del frontend usen exactamente la misma regla. Antes el frontend tenía su propia
 * copia y podía mostrar retenciones distintas a las que quedaban en la factura.
 *
 * Quién hace qué:
 * - IVA: lo cobra el EMISOR (vendedor) si es responsable de IVA; tarifa por producto (0/5/19).
 * - ReteFuente, ReteIVA, ReteICA: las PRACTICA EL COMPRADOR cuando es agente de retención.
 *   No reducen el total de la factura; reducen lo que el comprador gira ("neto a pagar").
 *   Por eso en la cotización son una ESTIMACIÓN: el valor real lo confirma el certificado de retención.
 */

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

export interface OpcionesMotorTributario {
  emisor: PerfilFiscalEmisorDto;
  parametros: ParametrosFiscalesVigentesDto;
}

/** Reglas fijas por norma (no cambian cada año). */
export const REGLAS_RETENCION_COLOMBIA = {
  /** Base mínima de ReteFuente/ReteIVA por compras: 27 UVT. */
  topeUvtCompras: 27,
  /** ReteFuente por compras generales a declarantes. */
  tarifaReteFuenteComprasPct: 2.5,
  /** ReteIVA: 15% del IVA facturado. */
  tarifaReteIvaPct: 15,
} as const;

/** Valores por defecto para desarrollo; en ejecución vienen de configuración (ver composition). */
export const PARAMETROS_FISCALES_DEFAULT: ParametrosFiscalesVigentesDto = {
  uvtCop: 52_374,
  uvtVigenciaAnio: 2026,
  ibcEaPct: 19,
  ibcVigencia: 'Referencia de desarrollo — configurar B2B_IBC_EA_PCT con la certificación vigente',
};

export const EMISOR_FISCAL_DEFAULT: PerfilFiscalEmisorDto = {
  nit: '900123456-8',
  razonSocial: 'Empresa Emisora Inventa S.A.S.',
  granContribuyente: false,
  responsableIva: true,
  autorretenedor: false,
  regimenTributario: 'ordinario',
  tarifaIcaPorMil: 9.66,
  municipioIca: 'Bogotá D.C.',
};

const round2 = (n: number): number => Math.round(n * 100) / 100;

function normalizarTarifaIva(tarifa?: number): TarifaIvaColombia {
  if (tarifa === 5) return 5;
  if (tarifa === 19) return 19;
  return 0;
}

export function liquidarLineasTributarias(
  items: ReadonlyArray<LineaCalculoTributario>,
  emisorResponsableIva = true,
): LineaLiquidadaTributaria[] {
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

export function calcularDesgloseTributarioColombia(
  items: ReadonlyArray<LineaCalculoTributario>,
  comprador: PerfilFiscalClienteDto | null,
  opciones: OpcionesMotorTributario,
): DesgloseTributarioColombiaDto {
  const { emisor, parametros } = opciones;
  const uvt = parametros.uvtCop;
  const topeUvt = REGLAS_RETENCION_COLOMBIA.topeUvtCompras;
  const baseMinimaCop = round2(uvt * topeUvt);
  const tarifaReteFuentePct = REGLAS_RETENCION_COLOMBIA.tarifaReteFuenteComprasPct;
  const tarifaReteIvaPct = REGLAS_RETENCION_COLOMBIA.tarifaReteIvaPct;

  const lineas = liquidarLineasTributarias(items, emisor.responsableIva);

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

  if (!emisor.responsableIva) {
    notasFiscales.push('El emisor no es responsable de IVA: la factura no discrimina IVA.');
  }

  const sinComprador = comprador === null;
  if (sinComprador) {
    notasFiscales.push('Selecciona un cliente corporativo para estimar las retenciones que practicará.');
  }

  const superaBaseMinima = subtotalBase >= baseMinimaCop;
  // Personas jurídicas del régimen ordinario y grandes contribuyentes son agentes de retención en renta.
  const compradorAgenteRetenedorRenta =
    !sinComprador && (comprador.granContribuyente || comprador.regimenTributario === 'ordinario');

  // 1. ReteFuente por compras (2,5% sobre la base antes de IVA)
  let aplicaReteFuente = false;
  let reteFuente = 0;
  if (!sinComprador) {
    if (emisor.autorretenedor) {
      notasFiscales.push('No aplica ReteFuente: el emisor es autorretenedor en renta.');
    } else if (emisor.regimenTributario === 'simple') {
      notasFiscales.push('No aplica ReteFuente: el emisor pertenece al Régimen Simple (Art. 911 E.T.).');
    } else if (comprador.regimenTributario === 'simple') {
      notasFiscales.push('No aplica ReteFuente: un comprador del Régimen Simple no es agente retenedor de renta.');
    } else if (!compradorAgenteRetenedorRenta) {
      notasFiscales.push('No aplica ReteFuente: el comprador no es agente de retención.');
    } else if (!superaBaseMinima) {
      notasFiscales.push(
        `No aplica ReteFuente: subtotal ($${subtotalBase.toLocaleString('es-CO')}) inferior a la base mínima de ${topeUvt} UVT ($${baseMinimaCop.toLocaleString('es-CO')}).`,
      );
    } else {
      aplicaReteFuente = true;
      reteFuente = round2(subtotalBase * (tarifaReteFuentePct / 100));
      notasFiscales.push(`ReteFuente estimada: ${tarifaReteFuentePct}% compras sobre la base antes de IVA.`);
    }
  }

  // 2. ReteIVA (15% del IVA)
  let aplicaReteIva = false;
  let reteIva = 0;
  if (!sinComprador) {
    if (totalIva <= 0) {
      notasFiscales.push('No aplica ReteIVA: la operación no genera IVA.');
    } else if (!superaBaseMinima) {
      notasFiscales.push('No aplica ReteIVA: base inferior a la cuantía mínima.');
    } else if (comprador.granContribuyente && emisor.responsableIva && !emisor.granContribuyente) {
      aplicaReteIva = true;
      reteIva = round2(totalIva * (tarifaReteIvaPct / 100));
      notasFiscales.push(`ReteIVA estimada: ${tarifaReteIvaPct}% del IVA (el comprador es Gran Contribuyente).`);
    } else if (comprador.responsableIva && emisor.regimenTributario === 'simple' && emisor.responsableIva) {
      aplicaReteIva = true;
      reteIva = round2(totalIva * (tarifaReteIvaPct / 100));
      notasFiscales.push(`ReteIVA estimada: ${tarifaReteIvaPct}% del IVA (compra a un emisor del Régimen Simple).`);
    } else {
      notasFiscales.push('No aplica ReteIVA según el cruce de responsabilidades (Art. 437-2 E.T.).');
    }
  }

  // 3. ReteICA: tarifa del EMISOR (actividad + municipio); la practica el comprador si es agente retenedor de ICA.
  let aplicaReteIca = false;
  let reteIca = 0;
  const tarifaIcaPorMil = Math.max(0, Number(emisor.tarifaIcaPorMil ?? 0));
  if (!sinComprador) {
    if (!comprador.agenteRetenedorIca) {
      notasFiscales.push('No aplica ReteICA: el comprador no es agente retenedor de ICA.');
    } else if (tarifaIcaPorMil <= 0) {
      notasFiscales.push('No aplica ReteICA: el emisor no tiene tarifa ICA configurada.');
    } else if (!superaBaseMinima) {
      notasFiscales.push('No aplica ReteICA: base inferior a la cuantía mínima.');
    } else {
      aplicaReteIca = true;
      reteIca = round2(subtotalBase * (tarifaIcaPorMil / 1000));
      notasFiscales.push(
        `ReteICA estimada: ${tarifaIcaPorMil}‰ (tarifa del emisor en ${emisor.municipioIca}) sobre la base antes de IVA.`,
      );
    }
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

/** Respuesta de GET /ventas/parametros-fiscales (lo que el frontend necesita para la vista previa). */
export interface ConfiguracionFiscalPublicaDto extends OpcionesMotorTributario {
  /** Si el simulador de paso del tiempo (solo demos) está encendido en el backend. */
  simuladorTiempoActivo: boolean;
}
