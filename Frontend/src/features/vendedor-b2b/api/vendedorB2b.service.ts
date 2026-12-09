/**
 * vendedorB2b.service.ts — Implementación del servicio de comunicación HTTP para Vendedor B2B.
 */

import { IHttpClient, apiClient } from '@/lib/api';
import type { IVendedorB2bService } from './vendedorB2b.service.interface';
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
  ProductoResponse,
  ProductoCatalogoB2B,
  RegistrarEventoRadianInput,
  RegistrarEventoRadianResultadoDto,
  SimularCreditoB2BInput,
  ValidacionNitDto,
} from '../types';
import type { ConfiguracionFiscalPublicaDto, StockSucursalResponseDTO } from '@inventa/contracts';

export class VendedorB2bService implements IVendedorB2bService {
  constructor(private readonly http: IHttpClient = apiClient) {}

  public async obtenerProductos(
    sucursalId: number,
    params?: { texto?: string; categoriaId?: number },
  ): Promise<ProductoCatalogoB2B[]> {
    const queryParams: Record<string, string | number> = {
      limit: 100,
      page: 1,
      isActive: 'true',
    };
    if (params?.texto) queryParams.texto = params.texto;
    if (params?.categoriaId) queryParams.categoriaId = params.categoriaId;

    const [response, stock] = await Promise.all([
      this.http.get<{
        items: ProductoResponse[];
        total: number;
      } | ProductoResponse[]>('/inventario/productos', { params: queryParams }),
      this.http.get<StockSucursalResponseDTO[]>('/inventario/stock', { params: { sucursalId } }),
    ]);

    const stockPorProducto = new Map(stock.map((s) => [s.productoId, Number(s.stockActual)]));
    const productos = Array.isArray(response) ? response : response.items || [];
    return productos.map((p) => ({ ...p, stockSede: stockPorProducto.get(p.id) ?? 0 }));
  }

  public async obtenerCategorias(): Promise<Array<{ id: number; nombre: string }>> {
    try {
      const response = await this.http.get<
        Array<{ id: number; nombre: string }> | { items: Array<{ id: number; nombre: string }> }
      >('/inventario/categorias');
      if (Array.isArray(response)) return response;
      if (response && Array.isArray((response as { items?: Array<{ id: number; nombre: string }> }).items)) {
        return (response as { items: Array<{ id: number; nombre: string }> }).items;
      }
      return [];
    } catch {
      return [];
    }
  }

  public async buscarClientes(texto?: string): Promise<ClienteDto[]> {
    const params: Record<string, string | number> = { limite: 50 };
    if (texto && texto.trim()) {
      params.texto = texto.trim();
    }
    const response = await this.http.get<ClienteDto[] | { items: ClienteDto[] }>(
      '/ventas/clientes',
      { params },
    );
    if (Array.isArray(response)) return response;
    if (response && Array.isArray((response as { items?: ClienteDto[] }).items)) {
      return (response as { items: ClienteDto[] }).items;
    }
    return [];
  }

  public obtenerParametrosFiscales(): Promise<ConfiguracionFiscalPublicaDto> {
    return this.http.get<ConfiguracionFiscalPublicaDto>('/ventas/parametros-fiscales');
  }

  public validarNitColombia(nit: string): Promise<ValidacionNitDto> {
    return this.http.post<ValidacionNitDto>('/ventas/clientes/validar-nit', { nit });
  }

  public crearCliente(cliente: CrearClienteInput): Promise<CrearClienteResultadoDto> {
    return this.http.post<CrearClienteResultadoDto>('/ventas/clientes', cliente);
  }

  public simularCreditoB2B(payload: SimularCreditoB2BInput): Promise<EvaluacionCreditoB2BDto> {
    return this.http.post<EvaluacionCreditoB2BDto>('/ventas/clientes/simular-credito', payload);
  }

  public crearCotizacionB2B(payload: CrearCotizacionB2BInput): Promise<CotizacionB2BDto> {
    return this.http.post<CotizacionB2BDto>('/ventas/cotizaciones-b2b', payload);
  }

  public async listarCotizacionesB2B(): Promise<CotizacionB2BDto[]> {
    try {
      const response = await this.http.get<CotizacionB2BDto[]>('/ventas/cotizaciones-b2b');
      return Array.isArray(response) ? response : [];
    } catch {
      return [];
    }
  }

  public facturarCotizacionB2B(
    cotizacionId: string,
    payload?: { medioPago?: MedioPago; referenciaTransaccion?: string | null },
  ): Promise<FacturarCotizacionResultadoDto> {
    return this.http.post<FacturarCotizacionResultadoDto>(
      `/ventas/cotizaciones-b2b/${cotizacionId}/facturar`,
      payload ?? {},
    );
  }

  public async listarFacturasB2B(limite = 30): Promise<FacturaDto[]> {
    try {
      const response = await this.http.get<FacturaDto[] | { items: FacturaDto[] }>(
        '/ventas/facturas',
        { params: { limite, tipo: 'B2B' } },
      );
      if (Array.isArray(response)) return response;
      if (response && Array.isArray((response as { items?: FacturaDto[] }).items)) {
        return (response as { items: FacturaDto[] }).items;
      }
      return [];
    } catch {
      return [];
    }
  }

  public obtenerFacturaDian(facturaId: string): Promise<FacturaElectronicaDianDto> {
    return this.http.get<FacturaElectronicaDianDto>(`/ventas/facturas/${facturaId}/dian`);
  }

  public emitirFacturaDian(
    facturaId: string,
    opciones?: EmitirFacturaDianOpcionesInput,
  ): Promise<FacturaElectronicaDianDto> {
    return this.http.post<FacturaElectronicaDianDto>(
      `/ventas/facturas/${facturaId}/dian/emitir`,
      opciones ?? {},
    );
  }

  public registrarEventoRadian(
    facturaId: string,
    payload: RegistrarEventoRadianInput,
  ): Promise<RegistrarEventoRadianResultadoDto> {
    return this.http.post<RegistrarEventoRadianResultadoDto>(
      `/ventas/facturas/${facturaId}/radian/eventos`,
      payload,
    );
  }
}

export const vendedorB2bService = new VendedorB2bService();
