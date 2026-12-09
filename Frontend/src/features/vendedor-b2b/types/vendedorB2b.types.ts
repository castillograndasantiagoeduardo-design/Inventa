/**
 * vendedorB2b.types.ts — Definiciones de tipos para el módulo de Vendedor B2B Colombia.
 *
 * Reexporta y extiende los contratos oficiales de @inventa/contracts (RUT, Underwriting,
 * DIAN/RADIAN, Cartera/Mora/Ley 2157 y Simulador Sandbox).
 */

import {
  calcularDesgloseTributarioColombia,
  EMISOR_FISCAL_DEFAULT,
  PARAMETROS_FISCALES_DEFAULT,
  type OpcionesMotorTributario,
} from '@inventa/contracts';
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

/**
 * Vista previa del desglose tributario (IVA 0/5/19% + ReteFuente + ReteIVA + ReteICA).
 *
 * Usa EXACTAMENTE la misma función pura que el backend (`calcularDesgloseTributarioColombia`
 * de @inventa/contracts) y la configuración fiscal del emisor que entrega
 * GET /ventas/parametros-fiscales. Así la pantalla nunca muestra algo distinto a lo que se factura.
 */
export function calcularDesgloseTributarioPreview(
  items: ReadonlyArray<Pick<ItemCotizacionB2B, 'subtotal' | 'tarifaIva'>>,
  cliente: ClienteDto | null,
  configuracion: OpcionesMotorTributario = {
    emisor: EMISOR_FISCAL_DEFAULT,
    parametros: PARAMETROS_FISCALES_DEFAULT,
  },
): DesgloseTributarioColombiaDto {
  const lineas = items.map((i) => ({ cantidad: 1, precioUnitario: i.subtotal, tarifaIva: i.tarifaIva }));
  const comprador = cliente
    ? {
        granContribuyente: Boolean(cliente.granContribuyente),
        responsableIva: cliente.responsableIva ?? true,
        autorretenedor: Boolean(cliente.autorretenedor),
        regimenTributario: cliente.regimenTributario ?? 'ordinario',
        agenteRetenedorIca: Boolean(cliente.agenteRetenedorIca),
        actividadCiiu: cliente.actividadCiiu ?? null,
      }
    : null;
  return calcularDesgloseTributarioColombia(lineas, comprador, configuracion);
}
