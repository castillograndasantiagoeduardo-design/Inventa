import { DomainError, Result } from '@inventa/shared-kernel';
import {
  calcularDigitoVerificacionNitDian,
  validarNitColombia,
  type ValidacionNitDto,
} from '@inventa/contracts';
import type { TipoDocumentoCliente } from '../entities/Cliente.ts';
import { NitDigitoVerificacionInvalidoError } from '../errors/FacturacionErrors.ts';

export interface OpcionesValidacionNitDominio {
  permitirFixturesSandbox?: boolean;
  exigirGuionDv?: boolean;
}

/**
 * Servicio puro de dominio para validación tributaria del NIT colombiano
 * según el algoritmo oficial Módulo 11 de la DIAN (Resolución DIAN / Estatuto Tributario).
 */
export class ValidadorNitDian {
  public static calcularDigitoVerificacion(nitBase: string): number | null {
    return calcularDigitoVerificacionNitDian(nitBase);
  }

  public static validar(
    nitRaw: string,
    opciones: OpcionesValidacionNitDominio = {},
  ): ValidacionNitDto {
    return validarNitColombia(nitRaw, {
      permitirFixturesSandbox: opciones.permitirFixturesSandbox ?? true,
      exigirGuionDv: opciones.exigirGuionDv ?? true,
    });
  }

  /**
   * Valida el documento de un cliente B2B cuando el tipo es NIT o RUT.
   * Para retrocompatibilidad con clientes legacy sin guion, si `exigirGuionDv` es false
   * calcula el DV automáticamente; si incluye guion `-`, valida siempre el DV con rigor Módulo 11.
   */
  public static validarDocumentoClienteB2B(
    tipoDocumento: TipoDocumentoCliente,
    numeroDocumento: string,
    opciones: OpcionesValidacionNitDominio = {},
  ): Result<ValidacionNitDto | null, DomainError> {
    if (tipoDocumento !== 'NIT' && tipoDocumento !== 'RUT') {
      return Result.ok(null);
    }

    const limpio = numeroDocumento.trim();
    const tieneGuion = limpio.includes('-');
    const exigirGuion = opciones.exigirGuionDv ?? tieneGuion;

    const resultado = validarNitColombia(limpio, {
      permitirFixturesSandbox: opciones.permitirFixturesSandbox ?? true,
      exigirGuionDv: exigirGuion,
    });

    if (!resultado.valido) {
      return Result.fail(new NitDigitoVerificacionInvalidoError(resultado.mensaje));
    }

    return Result.ok(resultado);
  }
}
