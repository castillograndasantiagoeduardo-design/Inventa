import { validarNitColombia, type AmbienteDian } from '@inventa/contracts';
import type {
  IFacturacionElectronicaGateway,
  RespuestaEmisionDian,
  SolicitudCudeRadianParams,
  SolicitudEmisionDianParams,
} from '@inventa/core';

async function sha384Hex(texto: string): Promise<string> {
  const bytes = new TextEncoder().encode(texto);
  const buffer = await crypto.subtle.digest('SHA-384', bytes);
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function formatearFechaBogota(fecha: Date): { fecFac: string; horFac: string } {
  // Ajuste a UTC-5 (Hora Oficial de Colombia para Anexo Técnico DIAN 1.9)
  const colMs = fecha.getTime() - 5 * 60 * 60 * 1000;
  const col = new Date(colMs);
  const yyyy = col.getUTCFullYear();
  const mm = String(col.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(col.getUTCDate()).padStart(2, '0');
  const hh = String(col.getUTCHours()).padStart(2, '0');
  const min = String(col.getUTCMinutes()).padStart(2, '0');
  const ss = String(col.getUTCSeconds()).padStart(2, '0');
  return {
    fecFac: `${yyyy}-${mm}-${dd}`,
    horFac: `${hh}:${min}:${ss}-05:00`,
  };
}

export interface ConfiguracionMockDian {
  nitEmisor?: string;
  razonSocialEmisor?: string;
  prefijo?: string;
  resolucionDian?: string;
  claveTecnica?: string;
  ambiente?: AmbienteDian;
}

/**
 * MockDianService — Adaptador local de Facturación Electrónica DIAN (Anexo Técnico V1.9).
 *
 * - Valida estructura obligatoria, NIT Módulo 11 del adquirente y cuadre matemático al centavo.
 * - Calcula el CUFE real mediante SHA-384 (96 caracteres hexadecimales) sobre la cadena oficial DIAN.
 * - Genera la cadena de código QR de verificación y resumen XML UBL 2.1.
 * - Simula respuestas reales (`00 - Procesado Correctamente` y reglas de rechazo DIAN si falla).
 */
export class MockDianService implements IFacturacionElectronicaGateway {
  public readonly nombreProveedor = 'MockDianService (Anexo Técnico DIAN 1.9 Sandbox)';

  private readonly nitEmisor: string;
  private readonly nitEmisorSinDv: string;
  private readonly razonSocialEmisor: string;
  private readonly prefijo: string;
  private readonly resolucionDian: string;
  private readonly claveTecnica: string;
  private readonly ambiente: AmbienteDian;

  constructor(config: ConfiguracionMockDian = {}) {
    this.nitEmisor = config.nitEmisor ?? '900888777-1';
    this.nitEmisorSinDv = this.nitEmisor.split('-')[0].replace(/\D/g, '');
    this.razonSocialEmisor = config.razonSocialEmisor ?? 'INVENTA COMERCIAL S.A.S.';
    this.prefijo = config.prefijo ?? 'SETT';
    this.resolucionDian =
      config.resolucionDian ??
      'Autorización Habilitación DIAN No. 18760000001 — Vigencia 2026/2027 — Prefijo SETT del 1 al 5000000';
    this.claveTecnica =
      config.claveTecnica ?? 'fc8eac422eba16e22ffd8c6f94b3f40a6e38162c';
    this.ambiente = config.ambiente ?? '2';
  }

  public async emitirYValidarFactura(
    params: SolicitudEmisionDianParams,
  ): Promise<RespuestaEmisionDian> {
    const fechaValidacion = new Date();
    const numeroDocumentoDian = `${this.prefijo}${params.consecutivoInterno}`;
    const { fecFac, horFac } = formatearFechaBogota(params.fechaEmision);

    // 1. Validación de documento tributario del adquirente (Regla FAJ43 DIAN)
    const tipoDoc = params.adquirente.tipoDocumento.toUpperCase();
    const docRaw = params.adquirente.numeroDocumento.trim();
    let nitAdqBase = docRaw.split('-')[0].replace(/\D/g, '') || docRaw;

    if (tipoDoc === 'NIT' || tipoDoc === 'RUT') {
      const valNit = validarNitColombia(docRaw, {
        permitirFixturesSandbox: true,
        exigirGuionDv: docRaw.includes('-'),
      });
      if (!valNit.valido) {
        const cadenaRechazo = `${numeroDocumentoDian}|RECHAZO_FAJ43|${docRaw}|${fecFac}`;
        const cufeRechazo = await sha384Hex(cadenaRechazo);
        return {
          aceptada: false,
          estadoDian: 'rechazada',
          codigoRespuestaDian: 'FAJ43',
          mensajeRespuestaDian: `Regla FAJ43 — Rechazo DIAN: ${valNit.mensaje}`,
          prefijo: this.prefijo,
          numeroDocumentoDian,
          resolucionDian: this.resolucionDian,
          nitEmisor: this.nitEmisor,
          razonSocialEmisor: this.razonSocialEmisor,
          ambiente: this.ambiente,
          cufe: cufeRechazo,
          cadenaConcatenadaCufe: cadenaRechazo,
          qrContenido: `ESTADO:RECHAZADA_DIAN|REGLA:FAJ43|DOC:${numeroDocumentoDian}`,
          xmlResumen: `<ApplicationResponse><ResponseCode>FAJ43</ResponseCode><Description>${valNit.mensaje}</Description></ApplicationResponse>`,
          fechaValidacion,
        };
      }
      nitAdqBase = valNit.nitBase;
    }

    // 2. Validación de estructura e integridad matemática (Reglas FAU04 / FAD02 DIAN)
    const sumaSubtotalesLineas =
      Math.round(params.lineas.reduce((acc, l) => acc + l.subtotal, 0) * 100) / 100;
    const sumaIvaLineas =
      Math.round(params.lineas.reduce((acc, l) => acc + l.valorIva, 0) * 100) / 100;
    const totalEsperado = Math.round((params.subtotal + params.iva) * 100) / 100;

    const descuadreSubtotales = Math.abs(sumaSubtotalesLineas - params.subtotal) > 0.02;
    const descuadreIva = Math.abs(sumaIvaLineas - params.iva) > 0.02;
    const descuadreTotal = Math.abs(totalEsperado - params.total) > 0.02;

    if (
      params.forzarSimulacionErrorCuadre ||
      params.lineas.length === 0 ||
      descuadreSubtotales ||
      descuadreIva ||
      descuadreTotal
    ) {
      const detalleError = params.forzarSimulacionErrorCuadre
        ? 'Descuadre matemático simulado en totales de impuestos vs cabecera UBL.'
        : descuadreSubtotales
        ? `Sumatoria de líneas (${sumaSubtotalesLineas.toFixed(2)}) no coincide con Subtotal (${params.subtotal.toFixed(2)}).`
        : descuadreIva
        ? `Sumatoria de IVA por línea (${sumaIvaLineas.toFixed(2)}) no coincide con IVA cabecera (${params.iva.toFixed(2)}).`
        : `Subtotal + IVA (${totalEsperado.toFixed(2)}) no coincide con Total (${params.total.toFixed(2)}).`;

      const cadenaRechazo = `${numeroDocumentoDian}|RECHAZO_FAU04|${fecFac}|${horFac}`;
      const cufeRechazo = await sha384Hex(cadenaRechazo);
      return {
        aceptada: false,
        estadoDian: 'rechazada',
        codigoRespuestaDian: 'FAU04',
        mensajeRespuestaDian: `Regla FAU04 — Rechazo DIAN por cuadre matemático: ${detalleError}`,
        prefijo: this.prefijo,
        numeroDocumentoDian,
        resolucionDian: this.resolucionDian,
        nitEmisor: this.nitEmisor,
        razonSocialEmisor: this.razonSocialEmisor,
        ambiente: this.ambiente,
        cufe: cufeRechazo,
        cadenaConcatenadaCufe: cadenaRechazo,
        qrContenido: `ESTADO:RECHAZADA_DIAN|REGLA:FAU04|DOC:${numeroDocumentoDian}`,
        xmlResumen: `<ApplicationResponse><ResponseCode>FAU04</ResponseCode><Description>${detalleError}</Description></ApplicationResponse>`,
        fechaValidacion,
      };
    }

    // 3. Construcción exacta de cadena reglamentaria DIAN y cálculo criptográfico CUFE en SHA-384
    const valFac = params.subtotal.toFixed(2);
    const valImp1 = params.iva.toFixed(2); // 01: IVA
    const valImp2 = '0.00'; // 04: INC
    const valImp3 = '0.00'; // 03: ICA facturado
    const valTot = params.total.toFixed(2);

    const cadenaConcatenadaCufe = [
      numeroDocumentoDian,
      fecFac,
      horFac,
      valFac,
      '01',
      valImp1,
      '04',
      valImp2,
      '03',
      valImp3,
      valTot,
      this.nitEmisorSinDv,
      nitAdqBase,
      this.claveTecnica,
      this.ambiente,
    ].join('');

    const cufe = await sha384Hex(cadenaConcatenadaCufe);

    const urlVerificacionDian =
      this.ambiente === '1'
        ? `https://catalogo-vpfe.dian.gov.co/document/searchqr?documentkey=${cufe}`
        : `https://catalogo-vpfe-hab.dian.gov.co/document/searchqr?documentkey=${cufe}`;

    const qrContenido = [
      `NumFac:${numeroDocumentoDian}`,
      `FecFac:${fecFac}`,
      `HorFac:${horFac}`,
      `NitFac:${this.nitEmisorSinDv}`,
      `DocAdq:${nitAdqBase}`,
      `ValFac:${valFac}`,
      `ValIva:${valImp1}`,
      `ValOtroIm:0.00`,
      `ValTolFac:${valTot}`,
      `CUFE:${cufe}`,
      `URL:${urlVerificacionDian}`,
    ].join('|');

    const formaPagoCodigo = params.esCredito ? '2' : '1'; // 1 Contado, 2 Crédito (Tabla DIAN)
    const xmlResumen = [
      `<?xml version="1.0" encoding="UTF-8"?>`,
      `<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2">`,
      `  <cbc:UBLVersionID>UBL 2.1</cbc:UBLVersionID>`,
      `  <cbc:ProfileExecutionID>${this.ambiente}</cbc:ProfileExecutionID>`,
      `  <cbc:ID>${numeroDocumentoDian}</cbc:ID>`,
      `  <cbc:UUID schemeID="${this.ambiente}" schemeName="CUFE-sha384">${cufe}</cbc:UUID>`,
      `  <cbc:IssueDate>${fecFac}</cbc:IssueDate>`,
      `  <cbc:IssueTime>${horFac}</cbc:IssueTime>`,
      `  <cac:AccountingSupplierParty><cbc:CompanyID>${this.nitEmisor}</cbc:CompanyID><cbc:RegistrationName>${this.razonSocialEmisor}</cbc:RegistrationName></cac:AccountingSupplierParty>`,
      `  <cac:AccountingCustomerParty><cbc:CompanyID>${params.adquirente.numeroDocumento}</cbc:CompanyID><cbc:RegistrationName>${params.adquirente.razonSocial}</cbc:RegistrationName></cac:AccountingCustomerParty>`,
      `  <cac:PaymentMeans><cbc:ID>${formaPagoCodigo}</cbc:ID></cac:PaymentMeans>`,
      `  <cac:TaxTotal><cbc:TaxAmount currencyID="COP">${valImp1}</cbc:TaxAmount></cac:TaxTotal>`,
      `  <cac:LegalMonetaryTotal><cbc:LineExtensionAmount currencyID="COP">${valFac}</cbc:LineExtensionAmount><cbc:TaxInclusiveAmount currencyID="COP">${valTot}</cbc:TaxInclusiveAmount><cbc:PayableAmount currencyID="COP">${valTot}</cbc:PayableAmount></cac:LegalMonetaryTotal>`,
      `</Invoice>`,
    ].join('\n');

    return {
      aceptada: true,
      estadoDian: 'validada',
      codigoRespuestaDian: '00',
      mensajeRespuestaDian: '00 - Procesado Correctamente. Documento electrónico validado por la DIAN (Sandbox).',
      prefijo: this.prefijo,
      numeroDocumentoDian,
      resolucionDian: this.resolucionDian,
      nitEmisor: this.nitEmisor,
      razonSocialEmisor: this.razonSocialEmisor,
      ambiente: this.ambiente,
      cufe,
      cadenaConcatenadaCufe,
      qrContenido,
      xmlResumen,
      fechaValidacion,
    };
  }

  public async generarCudeEventoRadian(params: SolicitudCudeRadianParams): Promise<string> {
    const { fecFac, horFac } = formatearFechaBogota(params.fechaEvento);
    const nitEmisorBase = params.nitEmisor.split('-')[0].replace(/\D/g, '');
    const nitAdqBase = params.nitAdquirente.split('-')[0].replace(/\D/g, '');
    const cadenaCude = [
      params.numeroDocumentoDian,
      fecFac,
      horFac,
      params.codigoEvento,
      nitEmisorBase,
      nitAdqBase,
      params.cufeFactura,
      this.ambiente,
    ].join('');
    return await sha384Hex(cadenaCude);
  }
}
