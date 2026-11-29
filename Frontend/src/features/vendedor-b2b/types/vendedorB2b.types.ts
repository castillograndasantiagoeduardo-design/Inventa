/**
 * vendedorB2b.types.ts — Definiciones de tipos para el módulo de Vendedor B2B Colombia.
 *
 * Reexporta y extiende los contratos oficiales de @inventa/contracts (RUT, Underwriting,
 * DIAN/RADIAN, Cartera/Mora/Ley 2157 y Simulador Sandbox).
 */

import type {
  AbonoCreditoDto,
  AvisoPagoCreditoDto,
  AvisarPagoInput,
  AvisoPrevioLey2157Dto,
  ClienteDto,
  CodigoEventoRadian,
  CotizacionB2BDto,
  CrearClienteInput,
  CrearCotizacionB2BInput,
  CreditoB2BDto,
  DesgloseTributarioColombiaDto,
  EdadesCarteraResumenDto,
  EmitirFacturaDianOpcionesInput,
  EmpresaB2BDetalleDto,
  EmpresaB2BResumenDto,
  EmpresaEnMoraDto,
  EstadoAvisoPago,
  EstadoCarteraB2B,
  EvaluacionCreditoB2BDto,
  EvaluarUnderwritingCreditoInput,
  EventoRadianDto,
  FacturaDto,
  FacturaElectronicaDianDto,
  FiltrosAvisosPago,
  FiltrosCarteraB2B,
  FiltrosEmpresasB2B,
  FirmarPagareElectronicoInput,
  MedioPago,
  PerfilFiscalClienteDto,
  PlazoCreditoDias,
  ProductoResponse,
  RegimenTributarioRut,
  RegistrarAbonoCreditoInput,
  RegistrarEventoRadianInput,
  ResolverAvisoInput,
  ResultadoSimulacionTiempoB2BDto,
  ResultadoUnderwritingB2BDto,
  ResumenCarteraDto,
  SimularCreditoB2BInput,
  SimularTiempoCreditoInput,
  SolicitarCreditoB2BInput,
  SolicitudCreditoUnderwritingDto,
  ValidacionNitDto,
} from '@inventa/contracts';

export type {
  AbonoCreditoDto,
  AvisoPagoCreditoDto,
  AvisarPagoInput,
  AvisoPrevioLey2157Dto,
  ClienteDto,
  CodigoEventoRadian,
  CotizacionB2BDto,
  CrearClienteInput,
  CrearCotizacionB2BInput,
  CreditoB2BDto,
  DesgloseTributarioColombiaDto,
  EdadesCarteraResumenDto,
  EmitirFacturaDianOpcionesInput,
  EmpresaB2BDetalleDto,
  EmpresaB2BResumenDto,
  EmpresaEnMoraDto,
  EstadoAvisoPago,
  EstadoCarteraB2B,
  EvaluacionCreditoB2BDto,
  EvaluarUnderwritingCreditoInput,
  EventoRadianDto,
  FacturaDto,
  FacturaElectronicaDianDto,
  FiltrosAvisosPago,
  FiltrosCarteraB2B,
  FiltrosEmpresasB2B,
  FirmarPagareElectronicoInput,
  MedioPago,
  PerfilFiscalClienteDto,
  PlazoCreditoDias,
  ProductoResponse,
  RegimenTributarioRut,
  RegistrarAbonoCreditoInput,
  RegistrarEventoRadianInput,
  ResolverAvisoInput,
  ResultadoSimulacionTiempoB2BDto,
  ResultadoUnderwritingB2BDto,
  ResumenCarteraDto,
  SimularCreditoB2BInput,
  SimularTiempoCreditoInput,
  SolicitarCreditoB2BInput,
  SolicitudCreditoUnderwritingDto,
  ValidacionNitDto,
};

export interface ListarEmpresasB2BResponseDto {
  empresas: EmpresaB2BResumenDto[];
  resumen: ResumenCarteraDto;
}

export interface ListarCarteraResponseDto {
  items: CreditoB2BDto[];
  total: number;
  pagina: number;
  limite: number;
  resumen: {
    vigentes: number;
    pagados: number;
    enMora: number;
    saldoTotal: number;
  };
}

export interface ListarAvisosPagoResponseDto {
  items: AvisoPagoCreditoDto[];
  total: number;
  pagina: number;
  limite: number;
}

export interface SolicitarCreditoB2BResponseDto {
  cliente: ClienteDto;
  evaluacionCredito: EvaluacionCreditoB2BDto;
  alertaSuperAdminEnviada: boolean;
}

export interface RegistrarAbonoCreditoResponseDto {
  abono: AbonoCreditoDto;
  credito: CreditoB2BDto;
}

export interface ResolverAvisoPagoResponseDto {
  decision: 'confirmar' | 'rechazar';
  aviso: AvisoPagoCreditoDto;
  abono?: AbonoCreditoDto;
  credito?: CreditoB2BDto;
}

export interface CrearClienteResultadoDto {
  cliente: ClienteDto;
  yaExistia: boolean;
  evaluacionCredito?: EvaluacionCreditoB2BDto | null;
  alertaSuperAdminEnviada?: boolean;
}

export interface FacturarCotizacionResultadoDto {
  cotizacion: CotizacionB2BDto;
  factura: FacturaDto;
  dian?: FacturaElectronicaDianDto | null;
}

export interface RegistrarEventoRadianResultadoDto {
  evento: EventoRadianDto;
  documentoDian: FacturaElectronicaDianDto;
}

export interface ItemCotizacionB2B {
  productoId: string;
  sku: string;
  nombre: string;
  precioUnitario: number;
  precioVentaOriginal: number;
  esPrecioCorporativo: boolean;
  cantidad: number;
  descuento: number;
  subtotal: number;
  tarifaIva: number;
  valorIva: number;
  stockDisponible?: number;
}

export interface FiltrosCatalogoB2B {
  texto: string;
  categoriaId: number | null;
  disponibilidad: 'todos' | 'con_stock' | 'stock_bajo';
}

export interface CrearOrdenB2BPayload {
  clienteId: string;
  items: Array<{
    productoId: string;
    cantidad: number;
    precioUnitario: number;
    descuento: number;
    tarifaIva?: number;
  }>;
  pagos: Array<{
    medioPago: MedioPago;
    monto: number;
    referenciaTransaccion?: string | null;
  }>;
  esB2B: boolean;
}

/** Producto del catálogo con las existencias reales de la sede del vendedor (GET /inventario/stock). */
export type ProductoCatalogoB2B = ProductoResponse & { stockSede: number };

const UVT_REFERENCIA = 49_799;
const TOPE_UVT_COMPRAS = 27;

/**
 * Calcula en tiempo real el desglose tributario colombiano (IVA 0/5/19% + ReteFuente + ReteIVA + ReteICA)
 * con las mismas reglas exactas del `MotorTributarioColombia` en Backend.
 */
export function calcularDesgloseTributarioPreview(
  items: ReadonlyArray<Pick<ItemCotizacionB2B, 'subtotal' | 'tarifaIva'>>,
  cliente: ClienteDto | null,
): DesgloseTributarioColombiaDto {
  const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  let iva0Base = 0;
  let iva5Base = 0;
  let iva5Valor = 0;
  let iva19Base = 0;
  let iva19Valor = 0;

  for (const item of items) {
    const base = Math.max(0, r2(item.subtotal));
    const tarifa = item.tarifaIva === 5 || item.tarifaIva === 19 ? item.tarifaIva : 0;
    const ivaLinea = r2(base * (tarifa / 100));
    if (tarifa === 19) {
      iva19Base += base;
      iva19Valor += ivaLinea;
    } else if (tarifa === 5) {
      iva5Base += base;
      iva5Valor += ivaLinea;
    } else {
      iva0Base += base;
    }
  }

  iva0Base = r2(iva0Base);
  iva5Base = r2(iva5Base);
  iva5Valor = r2(iva5Valor);
  iva19Base = r2(iva19Base);
  iva19Valor = r2(iva19Valor);

  const subtotalBase = r2(iva0Base + iva5Base + iva19Base);
  const totalIva = r2(iva5Valor + iva19Valor);
  const totalFacturaBruto = r2(subtotalBase + totalIva);
  const baseMinimaReteFuenteCop = r2(UVT_REFERENCIA * TOPE_UVT_COMPRAS);

  const notasFiscales: string[] = [];
  const granContribuyente = Boolean(cliente?.granContribuyente);
  const responsableIva = cliente ? (cliente.responsableIva ?? true) : false;
  const autorretenedor = Boolean(cliente?.autorretenedor);
  const regimen = cliente?.regimenTributario ?? 'ordinario';
  const tarifaIcaPorMil = cliente?.tarifaIcaPorMil ?? 9.66;

  const esAgenteRetenedorRenta =
    Boolean(cliente) && regimen === 'ordinario' && (responsableIva || granContribuyente);
  const superaBaseReteFuente = subtotalBase >= baseMinimaReteFuenteCop;
  const aplicaReteFuente = esAgenteRetenedorRenta && superaBaseReteFuente;
  const tarifaReteFuentePct = aplicaReteFuente ? 2.5 : 0;
  const reteFuente = aplicaReteFuente ? r2(subtotalBase * 0.025) : 0;

  if (!cliente) {
    notasFiscales.push('Selecciona un cliente corporativo para simular sus retenciones fiscales (RUT).');
  } else if (regimen === 'simple') {
    notasFiscales.push('Régimen Simple (RST): el cliente no practica ReteFuente a título de renta.');
  } else if (aplicaReteFuente) {
    notasFiscales.push('ReteFuente compras 2.5% aplicada (base >= 27 UVT).');
  } else if (subtotalBase > 0 && esAgenteRetenedorRenta) {
    notasFiscales.push(
      `Sin ReteFuente: subtotal menor a la base mínima de 27 UVT ($${baseMinimaReteFuenteCop.toLocaleString('es-CO')} COP).`,
    );
  }

  const aplicaReteIva = granContribuyente && totalIva > 0 && superaBaseReteFuente;
  const tarifaReteIvaPct = aplicaReteIva ? 15 : 0;
  const reteIva = aplicaReteIva ? r2(totalIva * 0.15) : 0;
  if (aplicaReteIva) {
    notasFiscales.push('ReteIVA 15% sobre IVA generado (cliente Gran Contribuyente).');
  }

  const aplicaReteIca =
    (granContribuyente || (regimen === 'ordinario' && responsableIva)) &&
    tarifaIcaPorMil > 0 &&
    superaBaseReteFuente;
  const tarifaReteIcaAplicada = aplicaReteIca ? tarifaIcaPorMil : 0;
  const reteIca = aplicaReteIca ? r2(subtotalBase * (tarifaReteIcaAplicada / 1000)) : 0;
  if (aplicaReteIca) {
    notasFiscales.push(`ReteICA territorial (${tarifaReteIcaAplicada}‰) aplicada.`);
  }
  if (autorretenedor) {
    notasFiscales.push('Cliente Autorretenedor registrado en RUT.');
  }

  const totalRetenciones = r2(reteFuente + reteIva + reteIca);
  const netoAPagar = Math.max(0, r2(totalFacturaBruto - totalRetenciones));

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
    tarifaReteFuentePct,
    reteFuente,
    aplicaReteIva,
    tarifaReteIvaPct,
    reteIva,
    aplicaReteIca,
    tarifaReteIcaPorMil: tarifaReteIcaAplicada,
    reteIca,
    totalRetenciones,
    netoAPagar,
    uvtReferencia: UVT_REFERENCIA,
    baseMinimaReteFuenteCop,
    notasFiscales,
  };
}
