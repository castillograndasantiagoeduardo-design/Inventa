import {
  calcularDesgloseTributarioColombia,
  EMISOR_FISCAL_DEFAULT,
  liquidarLineasTributarias,
  PARAMETROS_FISCALES_DEFAULT,
  type DesgloseTributarioColombiaDto,
  type LineaCalculoTributario,
  type LineaLiquidadaTributaria,
  type OpcionesMotorTributario,
  type PerfilFiscalClienteDto,
} from '@inventa/contracts';

export type { LineaCalculoTributario, LineaLiquidadaTributaria };

/**
 * Configuración fiscal con la que opera la empresa emisora:
 * su propio perfil RUT (incluida su tarifa ICA) y los parámetros con vigencia (UVT, IBC).
 * Se inyecta desde el Composition Root; nunca se fija en el dominio.
 */
export type ConfiguracionFiscalB2B = OpcionesMotorTributario;

export const CONFIGURACION_FISCAL_DEFAULT: ConfiguracionFiscalB2B = {
  emisor: EMISOR_FISCAL_DEFAULT,
  parametros: PARAMETROS_FISCALES_DEFAULT,
};

/**
 * Servicio de dominio de liquidación tributaria B2B (IVA 0/5/19 + ReteFuente, ReteIVA, ReteICA).
 *
 * La regla vive en `@inventa/contracts` como función pura para que la vista previa del frontend
 * y la liquidación definitiva del backend sean idénticas; este servicio es la puerta de entrada
 * del dominio y siempre recibe la configuración fiscal del emisor.
 */
export class MotorTributarioColombia {
  public static liquidarLineas(
    items: ReadonlyArray<LineaCalculoTributario>,
    emisorResponsableIva = true,
  ): LineaLiquidadaTributaria[] {
    return liquidarLineasTributarias(items, emisorResponsableIva);
  }

  public static calcularDesglose(
    items: ReadonlyArray<LineaCalculoTributario>,
    comprador: PerfilFiscalClienteDto | null,
    configuracion: ConfiguracionFiscalB2B = CONFIGURACION_FISCAL_DEFAULT,
  ): DesgloseTributarioColombiaDto {
    return calcularDesgloseTributarioColombia(items, comprador, configuracion);
  }
}
