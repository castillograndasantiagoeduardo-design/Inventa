import { z } from 'zod';

/** Códigos oficiales de eventos en el registro RADIAN (Resolución DIAN 000085 de 2022). */
export const CODIGOS_EVENTO_RADIAN = ['030', '031', '032', '033', '034'] as const;
export type CodigoEventoRadian = (typeof CODIGOS_EVENTO_RADIAN)[number];

export const DESCRIPCION_EVENTO_RADIAN: Record<CodigoEventoRadian, string> = {
  '030': 'Acuse de recibo de la Factura Electrónica de Venta',
  '031': 'Reclamo de la Factura Electrónica de Venta (rechazo del comprador)',
  '032': 'Recibo del bien o prestación del servicio',
  '033': 'Aceptación expresa de la Factura Electrónica de Venta',
  '034': 'Aceptación tácita (3 días hábiles sin reclamo tras recibo 032)',
};

export const ESTADOS_DIAN_FACTURA = ['validada', 'rechazada'] as const;
export type EstadoDianFactura = (typeof ESTADOS_DIAN_FACTURA)[number];

export const AMBIENTES_DIAN = ['1', '2'] as const;
export type AmbienteDian = (typeof AMBIENTES_DIAN)[number];

export const registrarEventoRadianSchema = z.object({
  codigoEvento: z.enum(CODIGOS_EVENTO_RADIAN, {
    message: 'El código de evento RADIAN debe ser 030, 031, 032, 033 o 034.',
  }),
  observacion: z
    .string()
    .trim()
    .max(255, { message: 'La observación no puede superar 255 caracteres.' })
    .nullable()
    .optional(),
});

export type RegistrarEventoRadianInput = z.infer<typeof registrarEventoRadianSchema>;

export const emitirFacturaDianOpcionesSchema = z.object({
  forzarSimulacionErrorCuadre: z.boolean().optional().default(false),
});

export type EmitirFacturaDianOpcionesInput = z.infer<typeof emitirFacturaDianOpcionesSchema>;

export interface EventoRadianDto {
  id: string;
  facturaElectronicaId: string;
  facturaId: string;
  codigoEvento: CodigoEventoRadian;
  descripcionEvento: string;
  cude: string;
  fechaEvento: string;
  esAutomaticoTacito: boolean;
  registradoPor: string | null;
  observacion: string | null;
}

export interface FacturaElectronicaDianDto {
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
  ambienteEtiqueta: 'Producción' | 'Habilitación / Sandbox';
  cufe: string;
  cadenaConcatenadaCufe?: string;
  qrContenido: string;
  codigoRespuestaDian: string;
  mensajeRespuestaDian: string;
  estadoDian: EstadoDianFactura;
  estadoRadianActual: CodigoEventoRadian | null;
  esTituloValor: boolean;
  diasHabilesDesdeRecibo032: number | null;
  elegibleAceptacionTacita034: boolean;
  fechaValidacion: string;
  eventosRadian: EventoRadianDto[];
}
