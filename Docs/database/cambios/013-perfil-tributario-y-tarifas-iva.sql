-- ==============================================================================
-- CAMBIO 013: Perfil Tributario RUT (Clientes B2B), Tarifas IVA (Productos)
--             y Desglose de Retenciones en Cotizaciones y Facturas
-- ==============================================================================

-- 1. Tarifa de IVA en catálogo de productos (0%, 5% o 19% según Estatuto Tributario)
ALTER TABLE `productos`
  ADD COLUMN `tarifa_iva` DECIMAL(5,2) NOT NULL DEFAULT 19.00 AFTER `precio_corporativo_actualizado_en`,
  ADD CONSTRAINT `chk_productos_tarifa_iva` CHECK (`tarifa_iva` IN (0.00, 5.00, 19.00));

-- 2. Perfil fiscal RUT del adquirente en `clientes`
ALTER TABLE `clientes`
  ADD COLUMN `digito_verificacion` CHAR(1) NULL AFTER `numero_documento`,
  ADD COLUMN `gran_contribuyente` TINYINT(1) NOT NULL DEFAULT 0 AFTER `credito_habilitado`,
  ADD COLUMN `responsable_iva` TINYINT(1) NOT NULL DEFAULT 0 AFTER `gran_contribuyente`,
  ADD COLUMN `autorretenedor` TINYINT(1) NOT NULL DEFAULT 0 AFTER `responsable_iva`,
  ADD COLUMN `regimen_tributario` VARCHAR(25) NOT NULL DEFAULT 'ordinario' AFTER `autorretenedor`,
  ADD COLUMN `tarifa_ica_por_mil` DECIMAL(6,3) NOT NULL DEFAULT 9.660 AFTER `regimen_tributario`,
  ADD COLUMN `actividad_ciiu` VARCHAR(10) NULL AFTER `tarifa_ica_por_mil`,
  ADD CONSTRAINT `chk_clientes_regimen_tributario` CHECK (`regimen_tributario` IN ('ordinario', 'simple', 'no_responsable')),
  ADD CONSTRAINT `chk_clientes_tarifa_ica` CHECK (`tarifa_ica_por_mil` >= 0 AND `tarifa_ica_por_mil` <= 33);

-- 3. Desglose de IVA por ítem y retenciones informativas en cotizaciones B2B
ALTER TABLE `cotizacion_b2b_items`
  ADD COLUMN `tarifa_iva` DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER `descuento`,
  ADD COLUMN `valor_iva` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `tarifa_iva`;

ALTER TABLE `cotizaciones_b2b`
  ADD COLUMN `retefuente` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `total`,
  ADD COLUMN `reteiva` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `retefuente`,
  ADD COLUMN `reteica` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `reteiva`,
  ADD COLUMN `total_retenciones` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `reteica`,
  ADD COLUMN `neto_a_pagar` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `total_retenciones`;

-- 4. Desglose de IVA por ítem y retenciones en facturas emitidas
ALTER TABLE `factura_items`
  ADD COLUMN `tarifa_iva` DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER `descuento`,
  ADD COLUMN `valor_iva` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `tarifa_iva`;

ALTER TABLE `facturas`
  ADD COLUMN `retefuente` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `total`,
  ADD COLUMN `reteiva` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `retefuente`,
  ADD COLUMN `reteica` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `reteiva`,
  ADD COLUMN `total_retenciones` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `reteica`,
  ADD COLUMN `neto_a_pagar` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `total_retenciones`;
