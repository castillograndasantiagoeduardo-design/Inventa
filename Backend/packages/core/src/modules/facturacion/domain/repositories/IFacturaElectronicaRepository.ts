import type {
  AmbienteDian,
  CodigoEventoRadian,
  EstadoDianFactura,
  EventoRadianDto,
  FacturaElectronicaDianDto,
} from '@inventa/contracts';

export interface GuardarFacturaElectronicaDianDatos {
  id: string;
  facturaId: string;
  prefijo: string;
  numeroDocumentoDian: string;
  resolucionDian: string;
  nitEmisor: string;
  razonSocialEmisor: string;
  nitAdquirente: string;
  razonSocialAdquirente: string;
  ambiente: AmbienteDian;
  cufe: string;
  cadenaConcatenadaCufe: string;
  qrContenido: string;
  xmlResumen: string;
  codigoRespuestaDian: string;
  mensajeRespuestaDian: string;
  estadoDian: EstadoDianFactura;
  fechaValidacion: Date;
}

export interface GuardarEventoRadianDatos {
  id: string;
  facturaElectronicaId: string;
  facturaId: string;
  codigoEvento: CodigoEventoRadian;
  descripcionEvento: string;
  cude: string;
  fechaEvento: Date;
  esAutomaticoTacito: boolean;
  registradoPor: string | null;
  observacion: string | null;
  convierteEnTituloValor: boolean;
}

export interface IFacturaElectronicaRepository {
  guardarEmision(datos: GuardarFacturaElectronicaDianDatos): Promise<FacturaElectronicaDianDto>;
  obtenerPorFacturaId(facturaId: string, fechaReferencia?: Date): Promise<FacturaElectronicaDianDto | null>;
  obtenerPorFacturaIds(
    facturaIds: string[],
    fechaReferencia?: Date,
  ): Promise<Record<string, FacturaElectronicaDianDto>>;
  registrarEventoRadian(datos: GuardarEventoRadianDatos): Promise<{
    evento: EventoRadianDto;
    documentoActualizado: FacturaElectronicaDianDto;
  }>;
  desplazarFechaRecibo032Simulacion?(facturaId: string, diasHaciaAtras: number): Promise<boolean>;
}
