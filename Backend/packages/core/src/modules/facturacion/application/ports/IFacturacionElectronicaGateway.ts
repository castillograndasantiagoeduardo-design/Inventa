import type {
  AmbienteDian,
  CodigoEventoRadian,
  EstadoDianFactura,
  PerfilFiscalClienteDto,
} from '@inventa/contracts';

export interface LineaDocumentoElectronicoDian {
  sku?: string | null;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  descuento: number;
  subtotal: number;
  tarifaIva: number;
  valorIva: number;
}

export interface SolicitudEmisionDianParams {
  facturaId: string;
  consecutivoInterno: number;
  sucursalId: number;
  fechaEmision: Date;
  adquirente: {
    tipoDocumento: string;
    numeroDocumento: string;
    razonSocial: string;
    direccion: string | null;
    telefono: string | null;
    email: string | null;
    perfilFiscal: PerfilFiscalClienteDto;
  };
  lineas: ReadonlyArray<LineaDocumentoElectronicoDian>;
  subtotal: number;
  iva: number;
  total: number;
  reteFuente: number;
  reteIva: number;
  reteIca: number;
  netoAPagar: number;
  esCredito: boolean;
  plazoDias?: number;
  forzarSimulacionErrorCuadre?: boolean;
}

export interface RespuestaEmisionDian {
  aceptada: boolean;
  estadoDian: EstadoDianFactura;
  codigoRespuestaDian: string;
  mensajeRespuestaDian: string;
  prefijo: string;
  numeroDocumentoDian: string;
  resolucionDian: string;
  nitEmisor: string;
  razonSocialEmisor: string;
  ambiente: AmbienteDian;
  cufe: string;
  cadenaConcatenadaCufe: string;
  qrContenido: string;
  xmlResumen: string;
  fechaValidacion: Date;
}

export interface SolicitudCudeRadianParams {
  numeroDocumentoDian: string;
  fechaEvento: Date;
  codigoEvento: CodigoEventoRadian;
  nitEmisor: string;
  nitAdquirente: string;
  cufeFactura: string;
}

/**
 * Puerto de salida (Adapter Pattern) para Facturación Electrónica DIAN (Anexo Técnico 1.9)
 * y cálculo criptográfico de CUFE / CUDE en SHA-384.
 */
export interface IFacturacionElectronicaGateway {
  readonly nombreProveedor: string;
  emitirYValidarFactura(params: SolicitudEmisionDianParams): Promise<RespuestaEmisionDian>;
  generarCudeEventoRadian(params: SolicitudCudeRadianParams): Promise<string>;
}
