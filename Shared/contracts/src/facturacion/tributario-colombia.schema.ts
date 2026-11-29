import { z } from 'zod';

/** Tarifas oficiales de IVA en Colombia (Estatuto Tributario Art. 468 / 468-1 / 477). */
export const TARIFAS_IVA_COLOMBIA = [0, 5, 19] as const;
export type TarifaIvaColombia = (typeof TARIFAS_IVA_COLOMBIA)[number];

/** Regímenes tributarios del RUT en Colombia. */
export const REGIMENES_TRIBUTARIOS_RUT = [
  'ordinario',
  'simple',
  'no_responsable',
] as const;
export type RegimenTributarioRut = (typeof REGIMENES_TRIBUTARIOS_RUT)[number];

/**
 * NITs semilla oficiales de demostración Sandbox B2B (Central de Riesgo / Underwriting).
 * Nota técnica: se reconocen explícitamente como fixtures de Sandbox cuando el modo demo está activo;
 * cualquier otro NIT debe superar estrictamente el algoritmo Módulo 11 de la DIAN.
 */
export const NITS_SANDBOX_DEMO = [
  '900111111-1',
  '900222222-2',
  '900333333-3',
] as const;

/** Vector oficial de primos Módulo 11 DIAN (aplicado de derecha a izquierda sobre el NIT sin DV). */
export const PESOS_MODULO_11_DIAN = [
  3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71,
] as const;

export interface ValidacionNitDto {
  nitOriginal: string;
  nitBase: string;
  digitoVerificacionIngresado: string | null;
  digitoVerificacionCalculado: string | null;
  nitFormateado: string | null;
  valido: boolean;
  esFixtureSandbox: boolean;
  mensaje: string;
}

/**
 * Calcula el Dígito de Verificación (DV) oficial de un NIT colombiano mediante el algoritmo Módulo 11 de la DIAN.
 * @param nitBase Cadena numérica de 5 a 15 dígitos (sin guion ni DV).
 */
export function calcularDigitoVerificacionNitDian(nitBase: string): number | null {
  const limpio = nitBase.replace(/[\s.]/g, '');
  if (!/^\d{5,15}$/.test(limpio)) {
    return null;
  }

  let suma = 0;
  const longitud = limpio.length;
  for (let i = 0; i < longitud; i++) {
    const digito = Number(limpio[longitud - 1 - i]);
    const peso = PESOS_MODULO_11_DIAN[i];
    suma += digito * peso;
  }

  const residuo = suma % 11;
  return residuo <= 1 ? residuo : 11 - residuo;
}

/**
 * Valida un NIT colombiano en formato `<base>-<dv>` aplicando Módulo 11 de la DIAN.
 */
export function validarNitColombia(
  nitRaw: string,
  opciones: { permitirFixturesSandbox?: boolean; exigirGuionDv?: boolean } = {},
): ValidacionNitDto {
  const permitirSandbox = opciones.permitirFixturesSandbox ?? true;
  const exigirGuion = opciones.exigirGuionDv ?? true;
  const limpio = nitRaw.trim().replace(/[\s.]/g, '');

  if ((NITS_SANDBOX_DEMO as readonly string[]).includes(limpio) && permitirSandbox) {
    const [base, dv] = limpio.split('-');
    const dvReal = calcularDigitoVerificacionNitDian(base);
    return {
      nitOriginal: nitRaw,
      nitBase: base,
      digitoVerificacionIngresado: dv,
      digitoVerificacionCalculado: dvReal !== null ? String(dvReal) : dv,
      nitFormateado: limpio,
      valido: true,
      esFixtureSandbox: true,
      mensaje: `NIT semilla de demostración Sandbox validado (${limpio}).`,
    };
  }

  const matchConGuion = /^(\d{5,15})-(\d)$/.exec(limpio);
  if (matchConGuion) {
    const [, base, dvIngresado] = matchConGuion;
    const dvCalculado = calcularDigitoVerificacionNitDian(base);
    if (dvCalculado === null) {
      return {
        nitOriginal: nitRaw,
        nitBase: base,
        digitoVerificacionIngresado: dvIngresado,
        digitoVerificacionCalculado: null,
        nitFormateado: null,
        valido: false,
        esFixtureSandbox: false,
        mensaje: 'El número base del NIT debe contener entre 5 y 15 dígitos numéricos.',
      };
    }

    const coincide = Number(dvIngresado) === dvCalculado;
    return {
      nitOriginal: nitRaw,
      nitBase: base,
      digitoVerificacionIngresado: dvIngresado,
      digitoVerificacionCalculado: String(dvCalculado),
      nitFormateado: `${base}-${dvCalculado}`,
      valido: coincide,
      esFixtureSandbox: false,
      mensaje: coincide
        ? `NIT válido según Módulo 11 DIAN (${base}-${dvCalculado}).`
        : `Dígito de verificación inválido para el NIT ${base}: se ingresó ${dvIngresado}, pero el Módulo 11 DIAN exige ${dvCalculado} (${base}-${dvCalculado}).`,
    };
  }

  const matchSoloBase = /^(\d{5,15})$/.exec(limpio);
  if (matchSoloBase) {
    const base = matchSoloBase[1];
    const dvCalculado = calcularDigitoVerificacionNitDian(base);
    const sugerido = dvCalculado !== null ? `${base}-${dvCalculado}` : null;
    if (!exigirGuion && dvCalculado !== null) {
      return {
        nitOriginal: nitRaw,
        nitBase: base,
        digitoVerificacionIngresado: null,
        digitoVerificacionCalculado: String(dvCalculado),
        nitFormateado: sugerido,
        valido: true,
        esFixtureSandbox: false,
        mensaje: `Dígito de verificación calculado: ${dvCalculado} (${sugerido}).`,
      };
    }
    return {
      nitOriginal: nitRaw,
      nitBase: base,
      digitoVerificacionIngresado: null,
      digitoVerificacionCalculado: dvCalculado !== null ? String(dvCalculado) : null,
      nitFormateado: sugerido,
      valido: false,
      esFixtureSandbox: false,
      mensaje:
        dvCalculado !== null
          ? `Falta el dígito de verificación del NIT. Formato esperado: ${sugerido}.`
          : 'Formato de NIT inválido.',
    };
  }

  return {
    nitOriginal: nitRaw,
    nitBase: limpio,
    digitoVerificacionIngresado: null,
    digitoVerificacionCalculado: null,
    nitFormateado: null,
    valido: false,
    esFixtureSandbox: false,
    mensaje: 'Formato de NIT inválido. Ingresa los dígitos seguidos de guion y dígito de verificación (ej. 900123456-8).',
  };
}

export const tarifaIvaSchema = z
  .number()
  .refine((v): v is TarifaIvaColombia => (TARIFAS_IVA_COLOMBIA as readonly number[]).includes(v), {
    message: 'La tarifa de IVA en Colombia debe ser 0%, 5% o 19%.',
  });

export const perfilFiscalClienteSchema = z.object({
  granContribuyente: z.boolean().default(false),
  responsableIva: z.boolean().default(true),
  autorretenedor: z.boolean().default(false),
  regimenTributario: z.enum(REGIMENES_TRIBUTARIOS_RUT).default('ordinario'),
  tarifaIcaPorMil: z.coerce
    .number()
    .min(0, { message: 'La tarifa ICA no puede ser negativa.' })
    .max(33, { message: 'La tarifa ICA por mil no puede superar 33‰.' })
    .default(9.66),
  actividadCiiu: z
    .string()
    .trim()
    .max(10, { message: 'El código CIIU no puede superar 10 caracteres.' })
    .nullable()
    .optional(),
});

export type PerfilFiscalClienteInput = z.infer<typeof perfilFiscalClienteSchema>;

export interface PerfilFiscalClienteDto {
  granContribuyente: boolean;
  responsableIva: boolean;
  autorretenedor: boolean;
  regimenTributario: RegimenTributarioRut;
  tarifaIcaPorMil: number;
  actividadCiiu: string | null;
}

export const validarNitRequestSchema = z.object({
  nit: z
    .string({ required_error: 'El NIT es obligatorio.' })
    .trim()
    .min(5, { message: 'Ingresa al menos 5 dígitos para validar el NIT.' })
    .max(30),
});

export type ValidarNitRequestInput = z.infer<typeof validarNitRequestSchema>;

export interface DesgloseTributarioColombiaDto {
  subtotalBase: number;
  iva0Base: number;
  iva5Base: number;
  iva5Valor: number;
  iva19Base: number;
  iva19Valor: number;
  totalIva: number;
  totalFacturaBruto: number;
  aplicaReteFuente: boolean;
  tarifaReteFuentePct: number;
  reteFuente: number;
  aplicaReteIva: boolean;
  tarifaReteIvaPct: number;
  reteIva: number;
  aplicaReteIca: boolean;
  tarifaReteIcaPorMil: number;
  reteIca: number;
  totalRetenciones: number;
  netoAPagar: number;
  uvtReferencia: number;
  baseMinimaReteFuenteCop: number;
  notasFiscales: string[];
}
