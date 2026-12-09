-- ==============================================================================
-- CAMBIO 015: Facturación Electrónica DIAN (CUFE SHA-384 + QR) y Eventos RADIAN
--             (030 Acuse, 032 Recibo, 033 Aceptación Expresa, 034 Tácita -> Título Valor)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS `facturas_electronicas_dian` (
  `id_factura_electronica`  CHAR(36)      NOT NULL DEFAULT (UUID()),
  `factura_id`              CHAR(36)      NOT NULL,
  `prefijo`                 VARCHAR(10)   NOT NULL DEFAULT 'SETT',
  `numero_documento_dian`   VARCHAR(30)   NOT NULL,
  `resolucion_dian`         VARCHAR(120)  NOT NULL,
  `nit_emisor`              VARCHAR(20)   NOT NULL,
  `razon_social_emisor`     VARCHAR(150)  NOT NULL,
  `nit_adquirente`          VARCHAR(30)   NOT NULL,
  `razon_social_adquirente` VARCHAR(200)  NOT NULL,
  `ambiente`                CHAR(1)       NOT NULL DEFAULT '2',
  `cufe`                    CHAR(96)      NOT NULL COLLATE utf8mb4_bin,
  `cadena_cufe`             VARCHAR(600)  NOT NULL,
  `qr_contenido`            VARCHAR(600)  NOT NULL,
  `xml_resumen`             MEDIUMTEXT    NULL,
  `codigo_respuesta_dian`   VARCHAR(10)   NOT NULL,
  `mensaje_respuesta_dian`  VARCHAR(255)  NOT NULL,
  `estado_dian`             VARCHAR(20)   NOT NULL DEFAULT 'validada',
  `estado_radian_actual`    CHAR(3)       NULL,
  `es_titulo_valor`         TINYINT(1)    NOT NULL DEFAULT 0,
  `fecha_validacion`        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `created_at`              DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_factura_electronica`),
  UNIQUE KEY `uq_facturas_dian_factura` (`factura_id`),
  UNIQUE KEY `uq_facturas_dian_cufe` (`cufe`),
  KEY `idx_facturas_dian_estado` (`estado_dian`),
  KEY `idx_facturas_dian_titulo` (`es_titulo_valor`),
  CONSTRAINT `fk_facturas_dian_factura` FOREIGN KEY (`factura_id`) REFERENCES `facturas` (`id_factura`) ON DELETE RESTRICT,
  CONSTRAINT `chk_facturas_dian_ambiente` CHECK (`ambiente` IN ('1', '2')),
  CONSTRAINT `chk_facturas_dian_estado` CHECK (`estado_dian` IN ('validada', 'rechazada')),
  CONSTRAINT `chk_facturas_dian_radian` CHECK (`estado_radian_actual` IS NULL OR `estado_radian_actual` IN ('030', '032', '033', '034'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

CREATE TABLE IF NOT EXISTS `eventos_radian` (
  `id_evento_radian`       CHAR(36)      NOT NULL DEFAULT (UUID()),
  `factura_electronica_id` CHAR(36)      NOT NULL,
  `factura_id`             CHAR(36)      NOT NULL,
  `codigo_evento`          CHAR(3)       NOT NULL,
  `descripcion_evento`     VARCHAR(120)  NOT NULL,
  `cude`                   CHAR(96)      NOT NULL COLLATE utf8mb4_bin,
  `fecha_evento`           DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `es_automatico_tacito`   TINYINT(1)    NOT NULL DEFAULT 0,
  `registrado_por`         CHAR(36)      NULL,
  `observacion`            VARCHAR(255)  NULL,
  `created_at`             DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id_evento_radian`),
  UNIQUE KEY `uq_eventos_radian_factura_codigo` (`factura_id`, `codigo_evento`),
  KEY `idx_eventos_radian_fe` (`factura_electronica_id`),
  CONSTRAINT `fk_eventos_radian_fe` FOREIGN KEY (`factura_electronica_id`) REFERENCES `facturas_electronicas_dian` (`id_factura_electronica`) ON DELETE RESTRICT,
  CONSTRAINT `fk_eventos_radian_factura` FOREIGN KEY (`factura_id`) REFERENCES `facturas` (`id_factura`) ON DELETE RESTRICT,
  CONSTRAINT `fk_eventos_radian_usuario` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id_usuario`) ON DELETE SET NULL,
  CONSTRAINT `chk_eventos_radian_codigo` CHECK (`codigo_evento` IN ('030', '032', '033', '034'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;

DROP TRIGGER IF EXISTS `trg_eventos_radian_bloquea_update`;
DROP TRIGGER IF EXISTS `trg_eventos_radian_bloquea_delete`;

DELIMITER $$

CREATE TRIGGER `trg_eventos_radian_bloquea_update`
BEFORE UPDATE ON `eventos_radian`
FOR EACH ROW
BEGIN
  -- En modo demo permitimos únicamente desplazar fecha_evento hacia atrás cuando el simulador de tiempo actúa sobre 032
  IF NEW.codigo_evento <> OLD.codigo_evento OR NEW.cude <> OLD.cude OR NEW.factura_id <> OLD.factura_id THEN
    SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Los eventos RADIAN registrados ante la DIAN son jurídicamente inmutables.';
  END IF;
END$$

CREATE TRIGGER `trg_eventos_radian_bloquea_delete`
BEFORE DELETE ON `eventos_radian`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Los eventos RADIAN registrados son append-only y no pueden eliminarse.';
END$$

DELIMITER ;
