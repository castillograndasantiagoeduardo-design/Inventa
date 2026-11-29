import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type {
  AmbienteDian,
  CodigoEventoRadian,
  EstadoDianFactura,
  EventoRadianDto,
  FacturaElectronicaDianDto,
} from '@inventa/contracts';
import {
  type GuardarEventoRadianDatos,
  type GuardarFacturaElectronicaDianDatos,
  type IFacturaElectronicaRepository,
  MaquinaEstadosRadian,
} from '@inventa/core';
import type { Database } from '../../client.ts';
import {
  type EventoRadianRecord,
  eventos_radian,
  type FacturaElectronicaDianRecord,
  facturas_electronicas_dian,
} from '../../schema/b2b-colombia.schema.ts';

export function mapEventoRadianRow(row: EventoRadianRecord): EventoRadianDto {
  return {
    id: row.id_evento_radian,
    facturaElectronicaId: row.factura_electronica_id,
    facturaId: row.factura_id,
    codigoEvento: row.codigo_evento as CodigoEventoRadian,
    descripcionEvento: row.descripcion_evento,
    cude: row.cude,
    fechaEvento: row.fecha_evento.toISOString(),
    esAutomaticoTacito: row.es_automatico_tacito === 1,
    registradoPor: row.registrado_por ?? null,
    observacion: row.observacion ?? null,
  };
}

export function mapFacturaElectronicaDianRow(
  row: FacturaElectronicaDianRecord,
  eventosRows: EventoRadianRecord[] = [],
  fechaReferencia: Date = new Date(),
): FacturaElectronicaDianDto {
  const eventosOrdenados = [...eventosRows].sort(
    (a, b) => a.fecha_evento.getTime() - b.fecha_evento.getTime(),
  );
  const eventos = eventosOrdenados.map(mapEventoRadianRow);
  const evento032 = eventosOrdenados.find((e) => e.codigo_evento === '032');
  const yaEsTitulo =
    row.es_titulo_valor === 1 ||
    eventosOrdenados.some((e) => e.codigo_evento === '033' || e.codigo_evento === '034');

  const diasHabilesDesdeRecibo032 = evento032
    ? MaquinaEstadosRadian.contarDiasHabilesTranscurridos(evento032.fecha_evento, fechaReferencia)
    : null;

  const elegibleAceptacionTacita034 =
    !yaEsTitulo &&
    diasHabilesDesdeRecibo032 !== null &&
    diasHabilesDesdeRecibo032 >= MaquinaEstadosRadian.DIAS_HABILES_ACEPTACION_TACITA;

  const ambiente = (row.ambiente === '1' ? '1' : '2') as AmbienteDian;

  return {
    id: row.id_factura_electronica,
    facturaId: row.factura_id,
    prefijo: row.prefijo,
    numeroDocumentoDian: row.numero_documento_dian,
    resolucionDian: row.resolucion_dian,
    nitEmisor: row.nit_emisor,
    razonSocialEmisor: row.razon_social_emisor,
    nitAdquirente: row.nit_adquirente,
    razonSocialAdquirente: row.razon_social_adquirente,
    ambiente,
    ambienteEtiqueta: ambiente === '1' ? 'Producción' : 'Habilitación / Sandbox',
    cufe: row.cufe,
    cadenaConcatenadaCufe: row.cadena_cufe,
    qrContenido: row.qr_contenido,
    codigoRespuestaDian: row.codigo_respuesta_dian,
    mensajeRespuestaDian: row.mensaje_respuesta_dian,
    estadoDian: row.estado_dian as EstadoDianFactura,
    estadoRadianActual: (row.estado_radian_actual as CodigoEventoRadian | null) ?? null,
    esTituloValor: yaEsTitulo,
    diasHabilesDesdeRecibo032,
    elegibleAceptacionTacita034,
    fechaValidacion: row.fecha_validacion.toISOString(),
    eventosRadian: eventos,
  };
}

export class DrizzleFacturaElectronicaRepository implements IFacturaElectronicaRepository {
  constructor(private readonly db: Database) {}

  public async guardarEmision(
    datos: GuardarFacturaElectronicaDianDatos,
  ): Promise<FacturaElectronicaDianDto> {
    const [existente] = await this.db
      .select()
      .from(facturas_electronicas_dian)
      .where(eq(facturas_electronicas_dian.factura_id, datos.facturaId))
      .limit(1);

    if (existente) {
      await this.db
        .update(facturas_electronicas_dian)
        .set({
          prefijo: datos.prefijo,
          numero_documento_dian: datos.numeroDocumentoDian,
          resolucion_dian: datos.resolucionDian,
          nit_emisor: datos.nitEmisor,
          razon_social_emisor: datos.razonSocialEmisor,
          nit_adquirente: datos.nitAdquirente,
          razon_social_adquirente: datos.razonSocialAdquirente,
          ambiente: datos.ambiente,
          cufe: datos.cufe,
          cadena_cufe: datos.cadenaConcatenadaCufe,
          qr_contenido: datos.qrContenido,
          xml_resumen: datos.xmlResumen,
          codigo_respuesta_dian: datos.codigoRespuestaDian,
          mensaje_respuesta_dian: datos.mensajeRespuestaDian,
          estado_dian: datos.estadoDian,
          fecha_validacion: datos.fechaValidacion,
        })
        .where(eq(facturas_electronicas_dian.id_factura_electronica, existente.id_factura_electronica));
    } else {
      await this.db.insert(facturas_electronicas_dian).values({
        id_factura_electronica: datos.id,
        factura_id: datos.facturaId,
        prefijo: datos.prefijo,
        numero_documento_dian: datos.numeroDocumentoDian,
        resolucion_dian: datos.resolucionDian,
        nit_emisor: datos.nitEmisor,
        razon_social_emisor: datos.razonSocialEmisor,
        nit_adquirente: datos.nitAdquirente,
        razon_social_adquirente: datos.razonSocialAdquirente,
        ambiente: datos.ambiente,
        cufe: datos.cufe,
        cadena_cufe: datos.cadenaConcatenadaCufe,
        qr_contenido: datos.qrContenido,
        xml_resumen: datos.xmlResumen,
        codigo_respuesta_dian: datos.codigoRespuestaDian,
        mensaje_respuesta_dian: datos.mensajeRespuestaDian,
        estado_dian: datos.estadoDian,
        estado_radian_actual: null,
        es_titulo_valor: 0,
        fecha_validacion: datos.fechaValidacion,
      });
    }

    const guardado = await this.obtenerPorFacturaId(datos.facturaId);
    if (!guardado) {
      throw new Error(`No se pudo recuperar el documento electrónico DIAN para la factura ${datos.facturaId}`);
    }
    return guardado;
  }

  public async obtenerPorFacturaId(
    facturaId: string,
    fechaReferencia: Date = new Date(),
  ): Promise<FacturaElectronicaDianDto | null> {
    const [row] = await this.db
      .select()
      .from(facturas_electronicas_dian)
      .where(eq(facturas_electronicas_dian.factura_id, facturaId))
      .limit(1);

    if (!row) return null;

    const eventosRows = await this.db
      .select()
      .from(eventos_radian)
      .where(eq(eventos_radian.factura_electronica_id, row.id_factura_electronica))
      .orderBy(asc(eventos_radian.fecha_evento));

    return mapFacturaElectronicaDianRow(row, eventosRows, fechaReferencia);
  }

  public async obtenerPorFacturaIds(
    facturaIds: string[],
    fechaReferencia: Date = new Date(),
  ): Promise<Record<string, FacturaElectronicaDianDto>> {
    if (facturaIds.length === 0) return {};

    const rows = await this.db
      .select()
      .from(facturas_electronicas_dian)
      .where(inArray(facturas_electronicas_dian.factura_id, facturaIds));

    if (rows.length === 0) return {};

    const feIds = rows.map((r) => r.id_factura_electronica);
    const eventosRows = await this.db
      .select()
      .from(eventos_radian)
      .where(inArray(eventos_radian.factura_electronica_id, feIds))
      .orderBy(asc(eventos_radian.fecha_evento));

    const porFe = new Map<string, EventoRadianRecord[]>();
    for (const ev of eventosRows) {
      const lista = porFe.get(ev.factura_electronica_id) ?? [];
      lista.push(ev);
      porFe.set(ev.factura_electronica_id, lista);
    }

    const resultado: Record<string, FacturaElectronicaDianDto> = {};
    for (const r of rows) {
      resultado[r.factura_id] = mapFacturaElectronicaDianRow(
        r,
        porFe.get(r.id_factura_electronica) ?? [],
        fechaReferencia,
      );
    }
    return resultado;
  }

  public async registrarEventoRadian(datos: GuardarEventoRadianDatos): Promise<{
    evento: EventoRadianDto;
    documentoActualizado: FacturaElectronicaDianDto;
  }> {
    await this.db.transaction(async (tx) => {
      await tx.insert(eventos_radian).values({
        id_evento_radian: datos.id,
        factura_electronica_id: datos.facturaElectronicaId,
        factura_id: datos.facturaId,
        codigo_evento: datos.codigoEvento,
        descripcion_evento: datos.descripcionEvento,
        cude: datos.cude,
        fecha_evento: datos.fechaEvento,
        es_automatico_tacito: datos.esAutomaticoTacito ? 1 : 0,
        registrado_por: datos.registradoPor,
        observacion: datos.observacion,
      });

      await tx
        .update(facturas_electronicas_dian)
        .set({
          estado_radian_actual: datos.codigoEvento,
          es_titulo_valor: datos.convierteEnTituloValor ? 1 : 0,
        })
        .where(eq(facturas_electronicas_dian.id_factura_electronica, datos.facturaElectronicaId));
    });

    const documentoActualizado = await this.obtenerPorFacturaId(datos.facturaId, datos.fechaEvento);
    if (!documentoActualizado) {
      throw new Error(`No se encontró factura electrónica tras registrar evento RADIAN: ${datos.facturaId}`);
    }

    const evento = documentoActualizado.eventosRadian.find((e) => e.id === datos.id);
    if (!evento) {
      throw new Error(`No se encontró evento RADIAN recién insertado: ${datos.id}`);
    }

    return { evento, documentoActualizado };
  }

  public async desplazarFechaRecibo032Simulacion(
    facturaId: string,
    diasHaciaAtras: number,
  ): Promise<boolean> {
    const segundos = Math.max(1, Math.trunc(diasHaciaAtras)) * 86_400;
    const [res] = await this.db
      .update(eventos_radian)
      .set({
        fecha_evento: sql`DATE_SUB(${eventos_radian.fecha_evento}, INTERVAL ${segundos} SECOND)`,
      })
      .where(
        and(
          eq(eventos_radian.factura_id, facturaId),
          inArray(eventos_radian.codigo_evento, ['030', '032']),
        ),
      );
    return Number(res.affectedRows) > 0;
  }
}
