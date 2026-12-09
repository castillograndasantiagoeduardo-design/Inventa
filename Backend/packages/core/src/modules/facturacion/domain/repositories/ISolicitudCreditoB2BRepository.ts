import type {
  DecisionUnderwritingB2B,
  EstadoPagareElectronico,
  MatrizScoringB2BDto,
  ReporteCentralRiesgoDto,
  SolicitudCreditoUnderwritingDto,
} from '@inventa/contracts';

export interface CrearSolicitudUnderwritingDatos {
  id: string;
  clienteId: string;
  solicitadoPor: string;
  habeasDataAceptado: boolean;
  habeasDataFecha: Date;
  habeasDataIp: string;
  habeasDataVersion: string;
  habeasDataSoporteReferencia: string;
  representanteLegalNombre: string;
  representanteLegalDocumento: string;
  representanteLegalCorreo: string;
  documentoRutReferencia: string;
  documentoCamaraComercioReferencia: string;
  estadosFinancierosReferencia: string | null;
  gananciaNetaMensual: number;
  antiguedadEmpresaMeses: number;
  plazoSolicitadoDias: number;
  cupoBaseCapacidad: number;
  reporteCentral: ReporteCentralRiesgoDto;
  scoring: MatrizScoringB2BDto;
  decision: DecisionUnderwritingB2B;
  porcentajeCupoAplicado: number;
  cupoOtorgado: number;
  plazoOtorgadoDias: number;
  justificacionDecision: string;
  pagareNumero: string | null;
  pagareEstado: EstadoPagareElectronico;
  pagareHashSha256?: string | null;
  pagareFirmadoNombre?: string | null;
  pagareFirmadoDocumento?: string | null;
  pagareFirmadoEn?: Date | null;
  pagareFirmadoIp?: string | null;
}

export interface RegistrarFirmaPagareDatos {
  solicitudId: string;
  hashSha256: string;
  firmadoPorNombre: string;
  firmadoPorDocumento: string;
  firmadoEn: Date;
  firmadoIp: string;
}

export interface ISolicitudCreditoB2BRepository {
  crear(datos: CrearSolicitudUnderwritingDatos): Promise<SolicitudCreditoUnderwritingDto>;
  obtenerPorId(solicitudId: string): Promise<SolicitudCreditoUnderwritingDto | null>;
  listarPorCliente(clienteId: string, limite?: number): Promise<SolicitudCreditoUnderwritingDto[]>;
  obtenerUltimasPorClientes(
    clienteIds: string[],
  ): Promise<Record<string, SolicitudCreditoUnderwritingDto>>;
  registrarFirmaPagare(datos: RegistrarFirmaPagareDatos): Promise<SolicitudCreditoUnderwritingDto>;
}
