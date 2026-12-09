import { z } from 'zod';
import {
  ESTADOS_CREDITO_CLIENTE,
  PLAZOS_CREDITO_DIAS,
  TIPOS_DOCUMENTO_CLIENTE,
  type EstadoCreditoCliente,
  type NivelRiesgoCredito,
  type PlazoCreditoDias,
} from './cliente.schema.ts';
import type { RegimenTributarioRut } from './tributario-colombia.schema.ts';
import type { SolicitudCreditoUnderwritingDto } from './underwriting-b2b.schema.ts';

export type TipoDocumentoCartera = (typeof TIPOS_DOCUMENTO_CLIENTE)[number];

/** Rangos de edades de cartera B2B (Aging). 'al_dia' = sin mora; '1_30' = de 1 a 30 días de mora, etc. */
export const EDADES_CARTERA_B2B = ['al_dia', '1_30', '31_60', '61_90', 'mas_90'] as const;
export type EdadCarteraB2B = (typeof EDADES_CARTERA_B2B)[number];

/** Estados del aviso previo al reporte negativo (Ley 2157 de 2021 — 20 días calendario). */
export const ESTADOS_AVISO_LEY_2157 = [
  'sin_aviso',
  'aviso_enviado',
  'habilitado_reporte',
  'subsanado',
] as const;
export type EstadoAvisoLey2157 = (typeof ESTADOS_AVISO_LEY_2157)[number];

export interface EdadesCarteraResumenDto {
  alDia: number;
  de1a30: number;
  de31a60: number;
  de61a90: number;
  mas90: number;
}

/**
 * Estados de una obligación de crédito corporativo B2B.
 * - `vigente`: saldo > 0 y fecha_vencimiento >= hoy
 * - `en_mora`: estado derivado cuando saldo > 0 y fecha_vencimiento < hoy
 * - `pagado`: saldo === 0
 */
export const ESTADOS_CARTERA_B2B = ['vigente', 'pagado', 'en_mora'] as const;
export type EstadoCarteraB2B = (typeof ESTADOS_CARTERA_B2B)[number];

/**
 * Estados persistidos en la tabla `creditos_b2b` (la mora se deriva por fecha).
 */
export const ESTADOS_CREDITO_PERSISTIDO = ['vigente', 'pagado'] as const;
export type EstadoCreditoPersistido = (typeof ESTADOS_CREDITO_PERSISTIDO)[number];

/**
 * Estados de un aviso de pago emitido por el vendedor B2B.
 */
export const ESTADOS_AVISO_PAGO = ['pendiente', 'confirmado', 'rechazado'] as const;
export type EstadoAvisoPago = (typeof ESTADOS_AVISO_PAGO)[number];

/**
 * Representación de una obligación de crédito B2B derivada de una factura a crédito.
 */
export interface CreditoB2BDto {
  id: string;
  facturaId: string;
  facturaConsecutivo: number;
  clienteId: string;
  clienteNombre: string;
  sucursalId: number;
  monto: number;
  saldo: number;
  totalAbonado: number;
  fechaEmision: string;
  fechaVencimiento: string;
  estado: EstadoCarteraB2B;
  diasMora: number;
  diasTranscurridos: number;
  createdAt: string;
  // Desglose legal Colombia (interés moratorio exclusivo sobre capital + usura + Ley 2157)
  capitalInicial?: number;
  impuestosFactura?: number;
  saldoCapital?: number;
  retencionesAplicadas?: number;
  interesesMoraCausados?: number;
  interesesMoraPagados?: number;
  tasaIbcEa?: number;
  tasaUsuraEa?: number;
  tasaMoraDiariaPct?: number;
  totalExigibleConMora?: number;
  edadCartera?: EdadCarteraB2B;
  avisoLey2157Estado?: EstadoAvisoLey2157;
  avisoLey2157Fecha?: string | null;
  diasCalendarioDesdeAvisoLey2157?: number | null;
  diasRestantesParaReporteLey2157?: number | null;
  diasSimuladosOffset?: number;
}

/**
 * Abono aplicado a un crédito corporativo B2B (inmutable / append-only).
 */
export interface AbonoCreditoDto {
  id: string;
  creditoId: string;
  monto: number;
  fecha: string;
  registradoPor: string;
  registradoPorNombre?: string | null;
  avisoId: string | null;
  montoEfectivo?: number;
  reteFuentePracticada?: number;
  reteIvaPracticada?: number;
  reteIcaPracticada?: number;
  certificadoRetencionRef?: string | null;
  interesMoraCobrado?: number;
  capitalAmortizado?: number;
}

export const registrarAbonoCreditoSchema = z.object({
  monto: z.coerce
    .number({ required_error: 'El monto del abono en efectivo/banco es obligatorio.' })
    .nonnegative({ message: 'El monto del abono no puede ser negativo.' })
    .max(999_999_999_999),
  reteFuentePracticada: z.coerce.number().min(0).max(999_999_999_999).optional().default(0),
  reteIvaPracticada: z.coerce.number().min(0).max(999_999_999_999).optional().default(0),
  reteIcaPracticada: z.coerce.number().min(0).max(999_999_999_999).optional().default(0),
  certificadoRetencionRef: z.string().trim().max(80).nullable().optional(),
  pagarInteresesMora: z.boolean().optional().default(true),
}).refine(
  (d) => d.monto + d.reteFuentePracticada + d.reteIvaPracticada + d.reteIcaPracticada > 0,
  { message: 'El cruce de pago (efectivo + retenciones practicadas) debe ser mayor a $0.', path: ['monto'] },
);

export type RegistrarAbonoCreditoInput = z.infer<typeof registrarAbonoCreditoSchema>;

/**
 * Resumen financiero, crediticio y de rentabilidad de una empresa B2B.
 */
export interface EmpresaB2BResumenDto {
  id: string;
  tipoDocumento: TipoDocumentoCartera;
  numeroDocumento: string;
  nombreRazonSocial: string;
  email: string | null;
  telefono: string | null;
  direccion: string | null;
  creditoHabilitado: boolean;
  estadoCredito: EstadoCreditoCliente;
  nivelRiesgoCredito: NivelRiesgoCredito | null;
  plazoCreditoDias: number | null;
  cupoCreditoSugerido: number;
  cupoCreditoAprobado: number;
  cupoCreditoUtilizado: number;
  cupoCreditoDisponible: number;
  saldoPendiente: number;
  gananciaNetaMensual: number | null;
  antiguedadEmpresaMeses: number | null;
  observacionFinanciera: string | null;
  motivoDecisionCredito: string | null;
  // Rentabilidad frente al crédito (calculada desde facturas emitidas - devoluciones)
  totalFacturado: number;
  totalDevoluciones: number;
  gananciaGenerada: number;
  rentabilidadSobreCredito: number | null;
  // Resumen de cartera
  creditosVigentesCount: number;
  creditosPagadosCount: number;
  creditosEnMoraCount: number;
  montoVencido: number;
  diasMoraMax: number;
  antiguedadCarteraDias: number | null;
  avisosPendientesCount: number;
  // Perfil fiscal RUT, bloqueo día +1 y underwriting
  bloqueadoPorMora?: boolean;
  granContribuyente?: boolean;
  responsableIva?: boolean;
  autorretenedor?: boolean;
  regimenTributario?: RegimenTributarioRut;
  agenteRetenedorIca?: boolean;
  actividadCiiu?: string | null;
  ultimoScoreExterno?: number | null;
  pagareEstado?: string | null;
}

/**
 * Detalle completo de una empresa B2B con su historial de créditos y abonos.
 */
export interface EmpresaB2BDetalleDto extends EmpresaB2BResumenDto {
  creditos: CreditoB2BDto[];
  abonosRecientes: AbonoCreditoDto[];
  avisosPago: AvisoPagoCreditoDto[];
  solicitudesUnderwriting?: SolicitudCreditoUnderwritingDto[];
  edadesCartera?: EdadesCarteraResumenDto;
}

const numeroOpcionalCartera = (valor: unknown) => {
  if (valor === '' || valor === null || valor === undefined) return undefined;
  const parsed = Number(valor);
  return Number.isNaN(parsed) ? valor : parsed;
};

const textoOpcionalCartera = (valor: unknown) =>
  typeof valor === 'string' && valor.trim() === '' ? undefined : valor;

/**
 * Solicitud de crédito corporativo B2B ("Soltar crédito") para una empresa existente.
 */
export const solicitarCreditoB2BSchema = z.object({
  gananciaNetaMensual: z.coerce
    .number({ required_error: 'La ganancia neta mensual es obligatoria.' })
    .positive({ message: 'La ganancia neta mensual debe ser mayor a 0.' })
    .max(999_999_999_999),
  antiguedadEmpresaMeses: z.preprocess(
    numeroOpcionalCartera,
    z.number().int().min(0, { message: 'La antigüedad no puede ser negativa.' }).max(1200).optional(),
  ),
  plazoCreditoDias: z.preprocess(
    numeroOpcionalCartera,
    z
      .number()
      .int()
      .refine((v): v is PlazoCreditoDias => (PLAZOS_CREDITO_DIAS as readonly number[]).includes(v), {
        message: 'El plazo de crédito debe ser 15, 30, 45 o 60 días.',
      })
      .default(30),
  ),
  observacionFinanciera: z.preprocess(
    textoOpcionalCartera,
    z.string().trim().max(500, { message: 'La observación financiera no puede exceder 500 caracteres.' }).optional(),
  ),
});

export type SolicitarCreditoB2BInput = z.infer<typeof solicitarCreditoB2BSchema>;

/**
 * Resumen consolidado de cartera corporativa B2B de la sucursal.
 */
export interface ResumenCarteraDto {
  totalEmpresasB2B: number;
  empresasConCredito: number;
  cupoTotalAprobado: number;
  cupoTotalUtilizado: number;
  cupoTotalDisponible: number;
  saldoTotalPendiente: number;
  montoTotalVencido: number;
  empresasEnMora: number;
  creditosVigentesCount: number;
  creditosPagadosCount: number;
  gananciaTotalGenerada: number;
  avisosPendientesCount: number;
  edadesCartera?: EdadesCarteraResumenDto;
  interesesMoraTotalesCausados?: number;
}

/**
 * Resumen de una empresa con obligaciones vencidas (en mora).
 */
export interface EmpresaEnMoraDto {
  clienteId: string;
  nombreRazonSocial: string;
  tipoDocumento: TipoDocumentoCartera;
  numeroDocumento: string;
  telefono: string | null;
  montoVencido: number;
  diasMoraMax: number;
  creditosVencidosCount: number;
  creditoMasAntiguoVencido: string;
}

const booleanoOpcional = (valor: unknown) => {
  if (valor === undefined || valor === null || valor === '') return undefined;
  if (typeof valor === 'boolean') return valor;
  if (valor === 'true' || valor === '1') return true;
  if (valor === 'false' || valor === '0') return false;
  return valor;
};

export const filtrosEmpresasB2BSchema = z.object({
  buscar: z.preprocess(textoOpcionalCartera, z.string().trim().max(100).optional()),
  estadoCredito: z.preprocess(
    textoOpcionalCartera,
    z.enum(ESTADOS_CREDITO_CLIENTE).optional(),
  ),
  soloEnMora: z.preprocess(booleanoOpcional, z.boolean().optional()),
  conCartera: z.preprocess(booleanoOpcional, z.boolean().optional()),
});

export type FiltrosEmpresasB2B = z.infer<typeof filtrosEmpresasB2BSchema>;

export const filtrosCarteraB2BSchema = z.object({
  clienteId: z.preprocess(textoOpcionalCartera, z.string().uuid().optional()),
  estado: z.preprocess(textoOpcionalCartera, z.enum(ESTADOS_CARTERA_B2B).optional()),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

export type FiltrosCarteraB2B = z.infer<typeof filtrosCarteraB2BSchema>;

/**
 * Aviso de pago reportado por el vendedor B2B para revisión del admin de sucursal.
 */
export interface AvisoPagoCreditoDto {
  id: string;
  creditoId: string;
  facturaId: string;
  facturaConsecutivo: number;
  clienteId: string;
  clienteNombre: string;
  sucursalId: number;
  monto: number;
  saldoActualCredito: number;
  referencia: string;
  nota: string | null;
  estado: EstadoAvisoPago;
  avisadoPor: string;
  avisadoPorNombre: string | null;
  fechaAviso: string;
  revisadoPor: string | null;
  revisadoPorNombre: string | null;
  fechaRevision: string | null;
  motivoRechazo: string | null;
}

export const avisarPagoCreditoSchema = z.object({
  monto: z.coerce
    .number({ required_error: 'El monto del pago es obligatorio.' })
    .positive({ message: 'El monto debe ser mayor a 0.' })
    .max(999_999_999_999),
  referencia: z
    .string({ required_error: 'La referencia de pago es obligatoria.' })
    .trim()
    .min(3, { message: 'La referencia debe tener al menos 3 caracteres.' })
    .max(100, { message: 'La referencia no puede exceder 100 caracteres.' }),
  nota: z.preprocess(
    textoOpcionalCartera,
    z.string().trim().max(300, { message: 'La nota no puede exceder 300 caracteres.' }).optional(),
  ),
});

export type AvisarPagoInput = z.infer<typeof avisarPagoCreditoSchema>;

export const resolverAvisoPagoSchema = z
  .object({
    decision: z.enum(['confirmar', 'rechazar'], {
      message: 'La decisión debe ser confirmar o rechazar.',
    }),
    motivoRechazo: z.preprocess(
      textoOpcionalCartera,
      z.string().trim().max(300, { message: 'El motivo de rechazo no puede exceder 300 caracteres.' }).optional(),
    ),
  })
  .superRefine((datos, ctx) => {
    if (datos.decision === 'rechazar' && (!datos.motivoRechazo || datos.motivoRechazo.trim().length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['motivoRechazo'],
        message: 'Debes indicar un motivo de rechazo (mínimo 5 caracteres).',
      });
    }
  });

export type ResolverAvisoInput = z.infer<typeof resolverAvisoPagoSchema>;

export const filtrosAvisosPagoSchema = z.object({
  estado: z.preprocess(textoOpcionalCartera, z.enum(ESTADOS_AVISO_PAGO).optional()),
  clienteId: z.preprocess(textoOpcionalCartera, z.string().uuid().optional()),
  pagina: z.coerce.number().int().min(1).default(1),
  limite: z.coerce.number().int().min(1).max(100).default(20),
});

export type FiltrosAvisosPago = z.infer<typeof filtrosAvisosPagoSchema>;

export const simularTiempoCreditoSchema = z.object({
  modo: z
    .enum(['avanzar_mora_35d', 'avanzar_radian_5d', 'avanzar_dias', 'restaurar'])
    .default('avanzar_mora_35d'),
  dias: z.coerce.number().int().min(1).max(365).optional(),
});

export type SimularTiempoCreditoInput = z.infer<typeof simularTiempoCreditoSchema>;

export interface ResultadoSimulacionTiempoB2BDto {
  credito: CreditoB2BDto;
  diasDesplazados: number;
  bloqueadoPorMora: boolean;
  cupoDisponibleEfectivo: number;
  radianAceptacionTacitaGenerada: boolean;
  avisoLey2157Sugerido: boolean;
  resumenDemo: string;
}

export interface AvisoPrevioLey2157Dto {
  creditoId: string;
  clienteId: string;
  clienteNombre: string;
  clienteDocumento: string;
  facturaConsecutivo: number;
  saldoPendiente: number;
  saldoCapital: number;
  interesesMoraCausados: number;
  diasMora: number;
  fechaEnvioAviso: string;
  fechaHabilitacionReporteCentrales: string;
  diasCalendarioTranscurridos: number;
  diasCalendarioRestantes: number;
  estado: EstadoAvisoLey2157;
  textoLegalNotificacion: string;
}
