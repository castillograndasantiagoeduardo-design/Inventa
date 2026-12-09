import type { ConfiguracionFiscalPublicaDto } from '@inventa/contracts';
import type {
  ClienteDto,
  CotizacionB2BDto,
  CrearClienteInput,
  CrearClienteResultadoDto,
  CrearCotizacionB2BInput,
  EmitirFacturaDianOpcionesInput,
  EvaluacionCreditoB2BDto,
  FacturaDto,
  FacturaElectronicaDianDto,
  FacturarCotizacionResultadoDto,
  MedioPago,
  ProductoCatalogoB2B,
  RegistrarEventoRadianInput,
  RegistrarEventoRadianResultadoDto,
  SimularCreditoB2BInput,
  ValidacionNitDto,
} from '../types';

export interface IVendedorB2bService {
  obtenerProductos(
    sucursalId: number,
    params?: { texto?: string; categoriaId?: number },
  ): Promise<ProductoCatalogoB2B[]>;
  obtenerCategorias(): Promise<Array<{ id: number; nombre: string }>>;
  buscarClientes(texto?: string): Promise<ClienteDto[]>;
  obtenerParametrosFiscales(): Promise<ConfiguracionFiscalPublicaDto>;
  validarNitColombia(nit: string): Promise<ValidacionNitDto>;
  crearCliente(cliente: CrearClienteInput): Promise<CrearClienteResultadoDto>;
  simularCreditoB2B(payload: SimularCreditoB2BInput): Promise<EvaluacionCreditoB2BDto>;
  crearCotizacionB2B(payload: CrearCotizacionB2BInput): Promise<CotizacionB2BDto>;
  listarCotizacionesB2B(): Promise<CotizacionB2BDto[]>;
  facturarCotizacionB2B(
    cotizacionId: string,
    payload?: { medioPago?: MedioPago; referenciaTransaccion?: string | null },
  ): Promise<FacturarCotizacionResultadoDto>;
  listarFacturasB2B(limite?: number): Promise<FacturaDto[]>;
  obtenerFacturaDian(facturaId: string): Promise<FacturaElectronicaDianDto>;
  emitirFacturaDian(
    facturaId: string,
    opciones?: EmitirFacturaDianOpcionesInput,
  ): Promise<FacturaElectronicaDianDto>;
  registrarEventoRadian(
    facturaId: string,
    payload: RegistrarEventoRadianInput,
  ): Promise<RegistrarEventoRadianResultadoDto>;
}
