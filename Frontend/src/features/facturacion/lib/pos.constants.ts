/**
 * pos.constants.ts — Constantes operativas centralizadas para la terminal POS.
 */

export const MONTOS_RAPIDOS_APERTURA: ReadonlyArray<number> = [
  50_000,
  100_000,
  200_000,
  500_000,
];

export const DENOMINACIONES_EFECTIVO: ReadonlyArray<number> = [
  10_000,
  20_000,
  50_000,
  100_000,
];

export const MIN_CARACTERES_BUSQUEDA_CLIENTE = 2;

export const DEBOUNCE_BUSQUEDA_CLIENTE_MS = 280;

export interface OpcionTipoDocumentoPos {
  readonly valor: 'CC' | 'NIT' | 'RUT';
  readonly etiqueta: string;
}

export const TIPOS_DOCUMENTO_MOSTRADOR_POS: ReadonlyArray<OpcionTipoDocumentoPos> = [
  { valor: 'CC', etiqueta: 'Cédula de Ciudadanía (CC)' },
  { valor: 'NIT', etiqueta: 'NIT (Factura de contado con NIT)' },
  { valor: 'RUT', etiqueta: 'RUT' },
];

export const AVISO_REGISTRO_MOSTRADOR_POS =
  'Registro rápido para ventas de contado en mostrador (B2C). La vinculación de cuentas corporativas a crédito (B2B) se gestiona desde el canal corporativo.';

export interface OpcionAlertaPos {
  readonly valor: string;
  readonly etiqueta: string;
}

export const OPCIONES_ALERTA_POS: ReadonlyArray<OpcionAlertaPos> = [
  { valor: 'autorizacion_descuento', etiqueta: 'Autorización de descuento o cambio de precio' },
  { valor: 'anulacion_factura', etiqueta: 'Solicitud de anulación / devolución de factura' },
  { valor: 'diferencia_arqueo', etiqueta: 'Diferencia o novedad en efectivo de caja' },
  { valor: 'stock_inconsistente', etiqueta: 'Inconsistencia física vs. stock del sistema' },
  { valor: 'apoyo_operativo', etiqueta: 'Apoyo operativo urgente en terminal POS' },
];
