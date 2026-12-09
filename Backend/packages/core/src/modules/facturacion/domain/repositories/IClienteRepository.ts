import type {
    EstadoCreditoCliente,
    NivelRiesgoCredito,
    RegimenTributarioRut,
} from '@inventa/contracts';
import { Cliente, TipoCliente, TipoDocumentoCliente } from '../entities/Cliente.ts';

export interface DatosCliente {
    tipoDocumento: TipoDocumentoCliente;
    numeroDocumento: string;
    digitoVerificacion?: string | null;
    nombreRazonSocial: string;
    tipoCliente: TipoCliente;
    email: string | null;
    telefono: string | null;
    direccion: string | null;
    granContribuyente?: boolean;
    responsableIva?: boolean;
    autorretenedor?: boolean;
    regimenTributario?: RegimenTributarioRut;
    agenteRetenedorIca?: boolean;
    actividadCiiu?: string | null;
    gananciaNetaMensual?: number | null;
    antiguedadEmpresaMeses?: number | null;
    plazoCreditoDias?: number | null;
    cupoCreditoSugerido?: number;
    nivelRiesgoCredito?: NivelRiesgoCredito | null;
    estadoCredito?: EstadoCreditoCliente;
    observacionFinanciera?: string | null;
}

export interface FiltrosClientes {
    texto?: string;
    tipoDocumento?: TipoDocumentoCliente;
    limite: number;
}

export interface FiltrosClientesPaginado {
    texto?: string;
    tipoDocumento?: TipoDocumentoCliente;
    tipoCliente?: TipoCliente;
    creditoHabilitado?: boolean;
    estado?: 'activo' | 'inactivo';
    page: number;
    limite: number;
    offset: number;
}

export interface ResumenClientesResultado {
    total: number;
    b2b: number;
    b2c: number;
    conCredito: number;
    saldoPendienteTotal: number;
}

export interface ClientesPaginadosResultado {
    items: Cliente[];
    total: number;
    totalPaginas: number;
    page: number;
    limite: number;
    resumen: ResumenClientesResultado;
}

export interface DatosActualizarCliente {
    nombreRazonSocial?: string;
    email?: string | null;
    telefono?: string | null;
    direccion?: string | null;
    creditoHabilitado?: boolean;
    granContribuyente?: boolean;
    responsableIva?: boolean;
    autorretenedor?: boolean;
    regimenTributario?: RegimenTributarioRut;
    agenteRetenedorIca?: boolean;
    actividadCiiu?: string | null;
}

export interface DatosDecisionCreditoCliente {
    creditoHabilitado: boolean;
    estadoCredito: EstadoCreditoCliente;
    cupoCreditoAprobado: number;
    plazoCreditoDias?: number | null;
    creditoAprobadoPor: string;
    creditoAprobadoEn: Date;
    motivoDecisionCredito: string | null;
}

export interface DatosSolicitudCreditoCliente {
    gananciaNetaMensual: number;
    antiguedadEmpresaMeses: number | null;
    plazoCreditoDias: number;
    cupoCreditoSugerido: number;
    nivelRiesgoCredito: NivelRiesgoCredito;
    estadoCredito: EstadoCreditoCliente;
    observacionFinanciera: string | null;
}

export interface IClienteRepository {
    buscar(filtros: FiltrosClientes): Promise<Cliente[]>;
    buscarPaginado?(filtros: FiltrosClientesPaginado): Promise<ClientesPaginadosResultado>;
    findByDocumento(tipo: TipoDocumentoCliente, numero: string): Promise<Cliente | null>;
    findById(id: string): Promise<Cliente | null>;
    crear(datos: DatosCliente): Promise<Cliente>;
    actualizar(id: string, datos: DatosActualizarCliente): Promise<Cliente>;
    solicitarCredito?(id: string, datos: DatosSolicitudCreditoCliente): Promise<Cliente>;
    decidirCredito?(id: string, datos: DatosDecisionCreditoCliente): Promise<Cliente>;
    listarCreditosPendientes?(): Promise<Cliente[]>;
    registrarConsumoCredito?(id: string, monto: number): Promise<void>;
}