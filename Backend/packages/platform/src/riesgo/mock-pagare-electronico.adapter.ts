import type {
  FirmarPagareParams,
  GenerarPagareParams,
  IPagareElectronicoGateway,
  PagareGeneradoResultado,
  ResultadoFirmaPagare,
} from '@inventa/core';

async function sha256Hex(texto: string): Promise<string> {
  const bytes = new TextEncoder().encode(texto);
  const buffer = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Adaptador Sandbox/Mock para emisión y firma electrónica de Pagarés Desmaterializados B2B
 * (con carta de instrucciones según Art. 622 del Código de Comercio Colombiano y Ley 527 de 1999).
 */
export class MockPagareElectronicoAdapter implements IPagareElectronicoGateway {
  public readonly nombreProveedor = 'Depósito Centralizado Pagaré Digital (Sandbox Mock)';

  public generateShortSuffix(id: string): string {
    return id.replace(/-/g, '').slice(0, 8).toUpperCase();
  }

  public generarPagareEnBlanco(params: GenerarPagareParams): Promise<PagareGeneradoResultado> {
    const anio = new Date().getUTCFullYear();
    const numeroPagare = `PAG-${anio}-${this.generateShortSuffix(params.solicitudId)}`;
    const contenidoResumen = [
      `PAGARÉ ELECTRÓNICO DESMATERIALIZADO CON CARTA DE INSTRUCCIONES No. ${numeroPagare}`,
      `DEUDOR: ${params.clienteRazonSocial} (${params.clienteDocumento})`,
      `ACREEDOR: INVENTA COMERCIAL S.A.S.`,
      `CUPO ROTATIVO RESPALDADO: $${params.cupoOtorgado.toLocaleString('es-CO')} COP — PLAZO: ${params.plazoDias} DÍAS`,
      `NORMATIVA: Art. 622 y 709 Código de Comercio Colombiano / Ley 527 de 1999.`,
    ].join('\n');

    return Promise.resolve({
      numeroPagare,
      contenidoResumen,
    });
  }

  public async firmarPagareConOtp(params: FirmarPagareParams): Promise<ResultadoFirmaPagare> {
    const otp = params.codigoOtp.trim();
    // En modo demostración se rechaza explícitamente '0000' para permitir probar OTP fallido si se desea
    if (!/^\d{4,6}$/.test(otp) || otp === '0000') {
      return {
        valido: false,
        hashSha256: null,
        motivoError:
          'Código OTP de firma electrónica inválido. En modo demostración ingresa cualquier código numérico de 4 a 6 dígitos distinto de 0000 (ej. 123456).',
      };
    }

    const evidenciaFirma = [
      params.numeroPagare,
      params.clienteDocumento,
      params.cupoOtorgado.toFixed(2),
      params.firmanteNombre.trim(),
      params.firmanteDocumento.trim(),
      params.ipFirmante,
      params.fechaFirma.toISOString(),
      `OTP:${otp}`,
    ].join('|');

    const hashSha256 = await sha256Hex(evidenciaFirma);
    return {
      valido: true,
      hashSha256,
    };
  }
}
