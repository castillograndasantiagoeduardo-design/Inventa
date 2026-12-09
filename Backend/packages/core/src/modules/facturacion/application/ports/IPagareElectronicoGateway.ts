export interface GenerarPagareParams {
  solicitudId: string;
  clienteDocumento: string;
  clienteRazonSocial: string;
  cupoOtorgado: number;
  plazoDias: number;
}

export interface PagareGeneradoResultado {
  numeroPagare: string;
  contenidoResumen: string;
}

export interface FirmarPagareParams {
  numeroPagare: string;
  clienteDocumento: string;
  cupoOtorgado: number;
  firmanteNombre: string;
  firmanteDocumento: string;
  codigoOtp: string;
  ipFirmante: string;
  fechaFirma: Date;
}

export interface ResultadoFirmaPagare {
  valido: boolean;
  hashSha256: string | null;
  motivoError?: string;
}

/**
 * Puerto de salida (Adapter Pattern) para desmaterialización y firma electrónica
 * de pagarés corporativos B2B (ej. Deceval / Certicámara en producción; Mock en Sandbox).
 */
export interface IPagareElectronicoGateway {
  readonly nombreProveedor: string;
  generarPagareEnBlanco(params: GenerarPagareParams): Promise<PagareGeneradoResultado>;
  firmarPagareConOtp(params: FirmarPagareParams): Promise<ResultadoFirmaPagare>;
}
