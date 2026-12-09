import { DomainError, Result } from '@inventa/shared-kernel';
import {
  calcularDigitoVerificacionNitDian,
  validarNitColombia,
  type ValidacionNitDto,
} from '@inventa/contracts';
import type { TipoDocumentoCliente } from '../entities/Cliente.ts';
import { NitDigitoVerificacionInvalidoError } from '../errors/FacturacionErrors.ts';

export interface OpcionesValidacionNitDominio {
  exigirGuionDv?: boolean;
}

/**
 * Servicio puro de dominio para validación tributaria del NIT colombiano
 * según el algoritmo oficial Módulo 11 de la DIAN.
 *
 * No hay excepciones ni "NITs mágicos": los NITs de demostración también
 * tienen su dígito de verificación real (900111111-0, 900222222-6, 900333333-1).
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
      exigirGuionDv: opciones.exigirGuionDv ?? true,
    });
  }

  /**
   * Valida el documento de un cliente B2B cuando el tipo es NIT.
   * Para clientes antiguos sin guion, si `exigirGuionDv` es false calcula el DV automáticamente;
   * si incluye guion `-`, valida siempre el DV con rigor Módulo 11.
   */
  public static validarDocumentoClienteB2B(
    tipoDocumento: TipoDocumentoCliente,
    numeroDocumento: string,
    opciones: OpcionesValidacionNitDominio = {},
  ): Result<ValidacionNitDto | null, DomainError> {
    if (tipoDocumento !== 'NIT') {
      return Result.ok(null);
    }

    const limpio = numeroDocumento.trim();
    const exigirGuion = opciones.exigirGuionDv ?? limpio.includes('-');

    const resultado = validarNitColombia(limpio, { exigirGuionDv: exigirGuion });

    if (!resultado.valido) {
      return Result.fail(new NitDigitoVerificacionInvalidoError(resultado.mensaje));
    }

    return Result.ok(resultado);
  }
}
