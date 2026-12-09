import { z } from 'zod';
import { PLAZOS_CREDITO_DIAS, type ClienteDto, type PlazoCreditoDias } from './cliente.schema.ts';

export const DECISIONES_UNDERWRITING_B2B = [
  'aprobado_automatico',
  'aprobado_condicionado',
  'rechazado_knockout',
  'pendiente_superadmin',
] as const;
export type DecisionUnderwritingB2B = (typeof DECISIONES_UNDERWRITING_B2B)[number];

export const ESTADOS_PAGARE_ELECTRONICO = [
  'no_requerido',
  'pendiente_firma',
  'firmado',
  'rechazado',
] as const;
export type EstadoPagareElectronico = (typeof ESTADOS_PAGARE_ELECTRONICO)[number];

export const CALIFICACIONES_CENTRAL_RIESGO = [
  'AAA',
  'AA',
  'A',
  'BBB',
  'BB',
  'C',
  'D',
  'E',
] as const;
export type CalificacionCentralRiesgo = (typeof CALIFICACIONES_CENTRAL_RIESGO)[number];

const numeroOpcionalUw = (valor: unknown) => {
  if (valor === '' || valor === null || valor === undefined) return undefined;
  const parsed = Number(valor);
  return Number.isNaN(parsed) ? valor : parsed;
};

const textoOpcionalUw = (valor: unknown) =>
  typeof valor === 'string' && valor.trim() === '' ? undefined : valor;

export const evaluarUnderwritingCreditoSchema = z.object({
  gananciaNetaMensual: z.coerce
    .number({ required_error: 'La ganancia neta mensual es obligatoria.' })
    .positive({ message: 'La ganancia neta mensual debe ser mayor a $0 COP.' })
    .max(999_999_999_999),
  antiguedadEmpresaMeses: z.preprocess(
    numeroOpcionalUw,
    z.number().int().min(0, { message: 'La antigüedad no puede ser negativa.' }).max(1200).default(24),
  ),
  plazoSolicitadoDias: z.preprocess(
    numeroOpcionalUw,
    z
      .number()
      .int()
      .refine((v): v is PlazoCreditoDias => (PLAZOS_CREDITO_DIAS as readonly number[]).includes(v), {
        message: 'El plazo solicitado debe ser 15, 30, 45 o 60 días.',
      })
      .default(30),
  ),
  cupoSolicitado: z.preprocess(
    numeroOpcionalUw,
    z.number().positive({ message: 'El cupo solicitado debe ser mayor a 0.' }).max(999_999_999_999).optional(),
  ),
  habeasDataAceptado: z.literal(true, {
    errorMap: () => ({
      message:
        'Debes aceptar expresamente la autorización de Habeas Data (Ley 1266 de 2008 y Ley 1581 de 2012) para consultar centrales de riesgo.',
    }),
  }),
  habeasDataVersion: z.string().trim().min(2).max(30).default('v1.0-Ley1266-1581'),
  // La autorización de Habeas Data la otorga el REPRESENTANTE LEGAL de la empresa (titular de los datos),
  // no el vendedor. Se registra con sus datos y el soporte firmado (formato escaneado o firma electrónica).
  representanteLegalNombre: z
    .string({ required_error: 'El nombre del representante legal es obligatorio.' })
    .trim()
    .min(3, { message: 'Ingresa el nombre completo del representante legal.' })
    .max(150),
  representanteLegalDocumento: z
    .string({ required_error: 'La cédula del representante legal es obligatoria.' })
    .trim()
    .regex(/^\d{5,12}$/, {
      message: 'Ingresa la cédula del representante legal (5 a 12 dígitos, sin puntos). El NIT es de la empresa, no de la persona.',
    }),
  representanteLegalCorreo: z
    .string({ required_error: 'El correo del representante legal es obligatorio.' })
    .trim()
    .email({ message: 'Ingresa un correo válido del representante legal (allí llega el código OTP del pagaré).' })
    .max(150),
  autorizacionHabeasDataReferencia: z
    .string({ required_error: 'Adjunta o referencia la autorización de Habeas Data firmada por el representante legal.' })
    .trim()
    .min(4, { message: 'Ingresa el nombre o radicado del formato de autorización firmado.' })
    .max(255),
  documentoRutReferencia: z
    .string({ required_error: 'La referencia o soporte del RUT es obligatoria.' })
    .trim()
    .min(4, { message: 'Ingresa el nombre o radicado del soporte RUT (mínimo 4 caracteres).' })
    .max(255),
  documentoCamaraComercioReferencia: z
    .string({ required_error: 'La referencia de Cámara de Comercio es obligatoria.' })
    .trim()
    .min(4, { message: 'Ingresa el soporte de Cámara de Comercio vigente (<= 30 días).' })
    .max(255),
  estadosFinancierosReferencia: z.preprocess(
    textoOpcionalUw,
    z.string().trim().max(255).optional(),
  ),
  observacionFinanciera: z.preprocess(
    textoOpcionalUw,
    z.string().trim().max(500).optional(),
  ),
});

export type EvaluarUnderwritingCreditoInput = z.infer<typeof evaluarUnderwritingCreditoSchema>;

export const firmarPagareElectronicoSchema = z.object({
  firmanteNombre: z
    .string({ required_error: 'El nombre del representante legal es obligatorio.' })
    .trim()
    .min(3, { message: 'Ingresa el nombre completo del representante legal.' })
    .max(150),
  firmanteDocumento: z
    .string({ required_error: 'El documento del representante legal es obligatorio.' })
    .trim()
    .min(5, { message: 'Ingresa un documento válido (mínimo 5 caracteres).' })
    .max(30),
  codigoOtpFirma: z
    .string({ required_error: 'Ingresa el código OTP de firma electrónica.' })
    .trim()
    .regex(/^\d{4,6}$/, { message: 'El código OTP de firma debe tener entre 4 y 6 dígitos numéricos.' }),
  aceptaTerminosPagare: z.literal(true, {
    errorMap: () => ({
      message: 'Debes aceptar la carta de instrucciones y suscripción del pagaré electrónico en blanco.',
    }),
  }),
});

export type FirmarPagareElectronicoInput = z.infer<typeof firmarPagareElectronicoSchema>;

export interface ReporteCentralRiesgoDto {
  nitConsultado: string;
  nitBase: string;
  central: string;
  score: number;
  calificacion: CalificacionCentralRiesgo;
  diasMoraActiva: number;
  moraHistoricaMaximaDias: number;
  obligacionesVigentesExternas: number;
  endeudamientoTotalCop: number;
  reporteNegativoActivo: boolean;
  esNitSemillaDemo: boolean;
  resumenEjecutivo: string;
  fechaConsulta: string;
}

export interface MatrizScoringB2BDto {
  puntajeHistorialExterno100: number;
  ponderadoExterno40: number;
  puntajeComportamientoInterno100: number;
  ponderadoInterno25: number;
  puntajeCapacidadFinanciera100: number;
  ponderadoCapacidad25: number;
  puntajeAntiguedad100: number;
  ponderadoAntiguedad10: number;
  scorePonderadoFinal: number;
  knockoutDisparado: boolean;
  reglaKnockout: string | null;
}

export interface PagareElectronicoDto {
  numeroPagare: string | null;
  estado: EstadoPagareElectronico;
  hashSha256: string | null;
  firmadoPorNombre: string | null;
  firmadoPorDocumento: string | null;
  firmadoEn: string | null;
  /** IP del dispositivo desde el que se firmó (en firma asistida, el equipo del vendedor). */
  firmadoIp: string | null;
}

export interface RepresentanteLegalDto {
  nombre: string;
  documento: string;
  correo: string;
}

export interface SolicitudCreditoUnderwritingDto {
  id: string;
  clienteId: string;
  solicitadoPor: string;
  habeasDataAceptado: boolean;
  habeasDataFecha: string;
  /** IP del equipo desde el que se REGISTRÓ la autorización (no prueba por sí sola quién autorizó). */
  habeasDataIp: string;
  habeasDataVersion: string;
  /** Soporte firmado por el representante legal: esta es la prueba de la autorización. */
  habeasDataSoporteReferencia: string | null;
  representanteLegal: RepresentanteLegalDto | null;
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
  cupoOtorgado: number;
  plazoOtorgadoDias: number;
  porcentajeCupoAplicado: number;
  justificacionDecision: string;
  pagare: PagareElectronicoDto;
  createdAt: string;
}

export interface ResultadoUnderwritingB2BDto {
  solicitud: SolicitudCreditoUnderwritingDto;
  cliente: ClienteDto;
  creditoOperativoInmediato: boolean;
}
