import { sql } from 'drizzle-orm';
import {
  char,
  check,
  datetime,
  decimal,
  index,
  int,
  mediumtext,
  mysqlTable,
  smallint,
  tinyint,
  uniqueIndex,
  varchar,
} from 'drizzle-orm/mysql-core';
import { varcharBin } from './column-types.ts';
import { usuarios } from './autenticacion.schema.ts';
import { clientes, facturas } from './facturacion.schema.ts';

/**
 * Tabla: solicitudes_credito_b2b
 * Historial auditable de evaluaciones de riesgo (Underwriting), Habeas Data y pagarés electrónicos.
 */
export const solicitudes_credito_b2b = mysqlTable('solicitudes_credito_b2b', {
  id_solicitud: char('id_solicitud', { length: 36 })
    .notNull()
    .default(sql.raw('(UUID())'))
    .primaryKey(),
  cliente_id: char('cliente_id', { length: 36 })
    .notNull()
    .references(() => clientes.id_cliente, { onDelete: 'restrict' }),
  solicitado_por: char('solicitado_por', { length: 36 })
    .notNull()
    .references(() => usuarios.id_usuario, { onDelete: 'restrict' }),
  habeas_data_aceptado: tinyint('habeas_data_aceptado').notNull(),
  habeas_data_fecha: datetime('habeas_data_fecha', { mode: 'date' }).notNull(),
  habeas_data_ip: varchar('habeas_data_ip', { length: 45 }).notNull(),
  habeas_data_version: varchar('habeas_data_version', { length: 30 }).notNull().default('v1.0-Ley1266-1581'),
  habeas_data_soporte_ref: varchar('habeas_data_soporte_ref', { length: 255 }),
  representante_legal_nombre: varchar('representante_legal_nombre', { length: 150 }),
  representante_legal_documento: varchar('representante_legal_documento', { length: 20 }),
  representante_legal_correo: varchar('representante_legal_correo', { length: 150 }),
  documento_rut_ref: varchar('documento_rut_ref', { length: 255 }).notNull(),
  documento_camara_comercio_ref: varchar('documento_camara_comercio_ref', { length: 255 }).notNull(),
  estados_financieros_ref: varchar('estados_financieros_ref', { length: 255 }),
  ganancia_neta_mensual: decimal('ganancia_neta_mensual', { precision: 14, scale: 2 }).notNull(),
  antiguedad_empresa_meses: int('antiguedad_empresa_meses', { unsigned: true }).notNull().default(0),
  plazo_solicitado_dias: smallint('plazo_solicitado_dias', { unsigned: true }).notNull().default(30),
  cupo_base_capacidad: decimal('cupo_base_capacidad', { precision: 14, scale: 2 }).notNull().default('0.00'),
  central_consultada: varchar('central_consultada', { length: 60 }).notNull(),
  score_externo: int('score_externo').notNull(),
  calificacion_externa: varchar('calificacion_externa', { length: 10 }).notNull(),
  mora_activa_dias_externa: int('mora_activa_dias_externa').notNull().default(0),
  mora_historica_dias_externa: int('mora_historica_dias_externa').notNull().default(0),
  es_nit_semilla_demo: tinyint('es_nit_semilla_demo').notNull().default(0),
  resumen_central: varchar('resumen_central', { length: 400 }).notNull(),
  puntaje_externo_100: decimal('puntaje_externo_100', { precision: 5, scale: 2 }).notNull(),
  ponderado_externo_40: decimal('ponderado_externo_40', { precision: 5, scale: 2 }).notNull(),
  puntaje_interno_100: decimal('puntaje_interno_100', { precision: 5, scale: 2 }).notNull(),
  ponderado_interno_25: decimal('ponderado_interno_25', { precision: 5, scale: 2 }).notNull(),
  puntaje_capacidad_100: decimal('puntaje_capacidad_100', { precision: 5, scale: 2 }).notNull(),
  ponderado_capacidad_25: decimal('ponderado_capacidad_25', { precision: 5, scale: 2 }).notNull(),
  puntaje_antiguedad_100: decimal('puntaje_antiguedad_100', { precision: 5, scale: 2 }).notNull(),
  ponderado_antiguedad_10: decimal('ponderado_antiguedad_10', { precision: 5, scale: 2 }).notNull(),
  score_ponderado_final: decimal('score_ponderado_final', { precision: 5, scale: 2 }).notNull(),
  regla_knockout: varchar('regla_knockout', { length: 160 }),
  decision: varchar('decision', { length: 30 }).notNull(),
  porcentaje_cupo_aplicado: decimal('porcentaje_cupo_aplicado', { precision: 5, scale: 2 }).notNull().default('0.00'),
  cupo_otorgado: decimal('cupo_otorgado', { precision: 14, scale: 2 }).notNull().default('0.00'),
  plazo_otorgado_dias: smallint('plazo_otorgado_dias', { unsigned: true }).notNull().default(0),
  justificacion_decision: varchar('justificacion_decision', { length: 500 }).notNull(),
  pagare_numero: varchar('pagare_numero', { length: 40 }),
  pagare_estado: varchar('pagare_estado', { length: 25 }).notNull().default('no_requerido'),
  pagare_hash_sha256: varcharBin('pagare_hash_sha256', { length: 64 }),
  pagare_firmado_nombre: varchar('pagare_firmado_nombre', { length: 150 }),
  pagare_firmado_documento: varchar('pagare_firmado_documento', { length: 30 }),
  pagare_firmado_en: datetime('pagare_firmado_en', { mode: 'date' }),
  pagare_firmado_ip: varchar('pagare_firmado_ip', { length: 45 }),
  created_at: datetime('created_at', { mode: 'date' })
    .notNull()
    .default(sql.raw('CURRENT_TIMESTAMP')),
}, (table) => [
  index('idx_solicitudes_credito_cliente').on(table.cliente_id, table.created_at),
  index('idx_solicitudes_credito_decision').on(table.decision),
  check('chk_solicitudes_habeas_data', sql`${table.habeas_data_aceptado} = 1`),
]);

export type SolicitudCreditoB2BRecord = typeof solicitudes_credito_b2b.$inferSelect;
export type NuevaSolicitudCreditoB2BRecord = typeof solicitudes_credito_b2b.$inferInsert;

/**
 * Tabla: facturas_electronicas_dian
 * Documento electrónico validado (Mock DIAN o Proveedor Tecnológico) con CUFE SHA-384 y estado Título Valor.
 */
export const facturas_electronicas_dian = mysqlTable('facturas_electronicas_dian', {
  id_factura_electronica: char('id_factura_electronica', { length: 36 })
    .notNull()
    .default(sql.raw('(UUID())'))
    .primaryKey(),
  factura_id: char('factura_id', { length: 36 })
    .notNull()
    .references(() => facturas.id_factura, { onDelete: 'restrict' }),
  prefijo: varchar('prefijo', { length: 10 }).notNull().default('SETT'),
  numero_documento_dian: varchar('numero_documento_dian', { length: 30 }).notNull(),
  resolucion_dian: varchar('resolucion_dian', { length: 120 }).notNull(),
  nit_emisor: varchar('nit_emisor', { length: 20 }).notNull(),
  razon_social_emisor: varchar('razon_social_emisor', { length: 150 }).notNull(),
  nit_adquirente: varchar('nit_adquirente', { length: 30 }).notNull(),
  razon_social_adquirente: varchar('razon_social_adquirente', { length: 200 }).notNull(),
  ambiente: char('ambiente', { length: 1 }).notNull().default('2'),
  cufe: varcharBin('cufe', { length: 96 }).notNull(),
  cadena_cufe: varchar('cadena_cufe', { length: 600 }).notNull(),
  qr_contenido: varchar('qr_contenido', { length: 600 }).notNull(),
  xml_resumen: mediumtext('xml_resumen'),
  codigo_respuesta_dian: varchar('codigo_respuesta_dian', { length: 10 }).notNull(),
  mensaje_respuesta_dian: varchar('mensaje_respuesta_dian', { length: 255 }).notNull(),
  estado_dian: varchar('estado_dian', { length: 20 }).notNull().default('validada'),
  estado_radian_actual: char('estado_radian_actual', { length: 3 }),
  es_titulo_valor: tinyint('es_titulo_valor').notNull().default(0),
  fecha_validacion: datetime('fecha_validacion', { mode: 'date' })
    .notNull()
    .default(sql.raw('CURRENT_TIMESTAMP')),
  created_at: datetime('created_at', { mode: 'date' })
    .notNull()
    .default(sql.raw('CURRENT_TIMESTAMP')),
}, (table) => [
  uniqueIndex('uq_facturas_dian_factura').on(table.factura_id),
  uniqueIndex('uq_facturas_dian_cufe').on(table.cufe),
  index('idx_facturas_dian_estado').on(table.estado_dian),
  index('idx_facturas_dian_titulo').on(table.es_titulo_valor),
]);

export type FacturaElectronicaDianRecord = typeof facturas_electronicas_dian.$inferSelect;
export type NuevaFacturaElectronicaDianRecord = typeof facturas_electronicas_dian.$inferInsert;

/**
 * Tabla: eventos_radian
 * Registro inmutable de eventos RADIAN (030, 032, 033, 034).
 */
export const eventos_radian = mysqlTable('eventos_radian', {
  id_evento_radian: char('id_evento_radian', { length: 36 })
    .notNull()
    .default(sql.raw('(UUID())'))
    .primaryKey(),
  factura_electronica_id: char('factura_electronica_id', { length: 36 })
    .notNull()
    .references(() => facturas_electronicas_dian.id_factura_electronica, { onDelete: 'restrict' }),
  factura_id: char('factura_id', { length: 36 })
    .notNull()
    .references(() => facturas.id_factura, { onDelete: 'restrict' }),
  codigo_evento: char('codigo_evento', { length: 3 }).notNull(),
  descripcion_evento: varchar('descripcion_evento', { length: 120 }).notNull(),
  cude: varcharBin('cude', { length: 96 }).notNull(),
  fecha_evento: datetime('fecha_evento', { mode: 'date' })
    .notNull()
    .default(sql.raw('CURRENT_TIMESTAMP')),
  es_automatico_tacito: tinyint('es_automatico_tacito').notNull().default(0),
  registrado_por: char('registrado_por', { length: 36 }).references(
    () => usuarios.id_usuario,
    { onDelete: 'set null' },
  ),
  observacion: varchar('observacion', { length: 255 }),
  created_at: datetime('created_at', { mode: 'date' })
    .notNull()
    .default(sql.raw('CURRENT_TIMESTAMP')),
}, (table) => [
  uniqueIndex('uq_eventos_radian_factura_codigo').on(table.factura_id, table.codigo_evento),
  index('idx_eventos_radian_fe').on(table.factura_electronica_id),
]);

export type EventoRadianRecord = typeof eventos_radian.$inferSelect;
export type NuevoEventoRadianRecord = typeof eventos_radian.$inferInsert;
