import type { ReporteCentralRiesgoDto } from '@inventa/contracts';

export interface ConsultaCentralRiesgoParams {
  nitCompleto: string;
  nitBase: string;
  razonSocial: string;
}

/**
 * Puerto de salida (Adapter Pattern) para consultar centrales de riesgo financiero
 * (Datacrédito Experian / TransUnion CIFIN).
 *
 * En modo Sandbox se inyecta `MockCentralRiesgoAdapter`; en producción se reemplaza
 * por el conector certificado sin alterar casos de uso ni dominio.
 */
export interface ICentralRiesgoGateway {
  readonly nombreProveedor: string;
  consultarHistorialCrediticio(params: ConsultaCentralRiesgoParams): Promise<ReporteCentralRiesgoDto>;
}
