-- ==============================================================================
-- CAMBIO 017: Correcciones de lógica de negocio del módulo B2B
--   1. Clientes: el RUT no es tipo de documento (RUT -> NIT); régimen de renta y
--      responsabilidad de IVA separados; la tarifa ICA sale del cliente (es del EMISOR)
--      y se reemplaza por el indicador "agente retenedor de ICA".
--   2. NITs de demostración con su dígito de verificación REAL (Módulo 11 DIAN).
--   3. Underwriting: el Habeas Data y el pagaré los otorga el REPRESENTANTE LEGAL.
--   4. RADIAN: evento 031 (Reclamo) y eventos 100% inmutables (sin UPDATE ni DELETE).
-- ==============================================================================

-- ------------------------------------------------------------------
-- 1. Clientes: tipo de documento y perfil fiscal
-- ------------------------------------------------------------------
UPDATE `clientes` SET `tipo_documento` = 'NIT' WHERE `tipo_documento` = 'RUT';

ALTER TABLE `clientes` DROP CHECK `chk_clientes_tipo_documento`;
ALTER TABLE `clientes`
  ADD CONSTRAINT `chk_clientes_tipo_documento` CHECK (`tipo_documento` IN ('CC', 'NIT'));

-- 'no_responsable' era responsabilidad de IVA, no régimen de renta.
UPDATE `clientes`
SET `responsable_iva` = 0, `regimen_tributario` = 'ordinario'
WHERE `regimen_tributario` = 'no_responsable';

ALTER TABLE `clientes` DROP CHECK `chk_clientes_regimen_tributario`;
ALTER TABLE `clientes`
  ADD CONSTRAINT `chk_clientes_regimen_tributario` CHECK (`regimen_tributario` IN ('ordinario', 'simple'));

ALTER TABLE `clientes` DROP CHECK `chk_clientes_tarifa_ica`;
ALTER TABLE `clientes`
  ADD COLUMN `agente_retenedor_ica` TINYINT(1) NOT NULL DEFAULT 0 AFTER `regimen_tributario`;

-- Los grandes contribuyentes suelen estar designados como agentes retenedores de ICA.
UPDATE `clientes` SET `agente_retenedor_ica` = 1 WHERE `gran_contribuyente` = 1;

ALTER TABLE `clientes` DROP COLUMN `tarifa_ica_por_mil`;

-- ------------------------------------------------------------------
-- 2. NITs de demostración con DV real (antes tenían un DV inventado)
-- ------------------------------------------------------------------
UPDATE `clientes` SET `numero_documento` = '900111111-0', `digito_verificacion` = '0'
WHERE `tipo_documento` = 'NIT' AND `numero_documento` = '900111111-1';
UPDATE `clientes` SET `numero_documento` = '900222222-6', `digito_verificacion` = '6'
WHERE `tipo_documento` = 'NIT' AND `numero_documento` = '900222222-2';
UPDATE `clientes` SET `numero_documento` = '900333333-1', `digito_verificacion` = '1'
WHERE `tipo_documento` = 'NIT' AND `numero_documento` = '900333333-3';

-- ------------------------------------------------------------------
-- 3. Underwriting: representante legal que otorga Habeas Data y firma el pagaré
--    (columnas NULL para no romper solicitudes históricas)
-- ------------------------------------------------------------------
ALTER TABLE `solicitudes_credito_b2b`
  ADD COLUMN `habeas_data_soporte_ref` VARCHAR(255) NULL AFTER `habeas_data_version`,
  ADD COLUMN `representante_legal_nombre` VARCHAR(150) NULL AFTER `habeas_data_soporte_ref`,
  ADD COLUMN `representante_legal_documento` VARCHAR(20) NULL AFTER `representante_legal_nombre`,
  ADD COLUMN `representante_legal_correo` VARCHAR(150) NULL AFTER `representante_legal_documento`;

-- ------------------------------------------------------------------
-- 4. RADIAN: evento 031 (Reclamo) e inmutabilidad total de eventos
-- ------------------------------------------------------------------
ALTER TABLE `facturas_electronicas_dian` DROP CHECK `chk_facturas_dian_radian`;
ALTER TABLE `facturas_electronicas_dian`
  ADD CONSTRAINT `chk_facturas_dian_radian`
  CHECK (`estado_radian_actual` IS NULL OR `estado_radian_actual` IN ('030', '031', '032', '033', '034'));

ALTER TABLE `eventos_radian` DROP CHECK `chk_eventos_radian_codigo`;
ALTER TABLE `eventos_radian`
  ADD CONSTRAINT `chk_eventos_radian_codigo` CHECK (`codigo_evento` IN ('030', '031', '032', '033', '034'));

DROP TRIGGER IF EXISTS `trg_eventos_radian_bloquea_update`;

DELIMITER $$

-- Antes se permitía mover `fecha_evento` para el simulador de demo. Ya no: ningún evento
-- RADIAN registrado puede modificarse (el simulador usa un reloj simulado, no reescribe fechas).
CREATE TRIGGER `trg_eventos_radian_bloquea_update`
BEFORE UPDATE ON `eventos_radian`
FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Los eventos RADIAN son jurídicamente inmutables: no se pueden modificar.';
END$$

DELIMITER ;
