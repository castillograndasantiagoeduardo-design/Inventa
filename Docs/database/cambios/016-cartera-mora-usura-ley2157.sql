-- ==============================================================================
-- CAMBIO 016: Cartera B2B Avanzada Colombia — Capital vs Impuestos (Cero Anatocismo),
--             Cruce de Retenciones, Tasa Usura (1.5 x IBC), Ley 2157 y Simulador Demo
-- ==============================================================================

ALTER TABLE `creditos_b2b`
  ADD COLUMN `capital_inicial` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `sucursal_id`,
  ADD COLUMN `impuestos_factura` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `capital_inicial`,
  ADD COLUMN `saldo_capital` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `saldo`,
  ADD COLUMN `retenciones_aplicadas` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `saldo_capital`,
  ADD COLUMN `intereses_mora_pagados` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `retenciones_aplicadas`,
  ADD COLUMN `tasa_ibc_ea_referencia` DECIMAL(6,3) NOT NULL DEFAULT 19.000 AFTER `intereses_mora_pagados`,
  ADD COLUMN `aviso_ley2157_fecha` DATETIME NULL AFTER `estado`,
  ADD COLUMN `aviso_ley2157_estado` VARCHAR(30) NOT NULL DEFAULT 'sin_aviso' AFTER `aviso_ley2157_fecha`,
  ADD COLUMN `dias_simulados_offset` INT NOT NULL DEFAULT 0 AFTER `aviso_ley2157_estado`,
  ADD CONSTRAINT `chk_creditos_b2b_ley2157` CHECK (`aviso_ley2157_estado` IN ('sin_aviso', 'aviso_enviado', 'habilitado_reporte', 'subsanado'));

-- Inicializar capital_inicial y saldo_capital en registros previos existentes
UPDATE `creditos_b2b` c
INNER JOIN `facturas` f ON f.`id_factura` = c.`factura_id`
SET c.`capital_inicial` = f.`subtotal`,
    c.`impuestos_factura` = f.`iva`,
    c.`saldo_capital` = LEAST(c.`saldo`, f.`subtotal`)
WHERE c.`capital_inicial` = 0.00;

-- Desglose de cruce de pagos y retenciones practicadas en abonos (tabla append-only)
ALTER TABLE `abonos_credito_b2b`
  ADD COLUMN `monto_efectivo` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `monto`,
  ADD COLUMN `retefuente_practicada` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `monto_efectivo`,
  ADD COLUMN `reteiva_practicada` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `retefuente_practicada`,
  ADD COLUMN `reteica_practicada` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `reteiva_practicada`,
  ADD COLUMN `certificado_retencion_ref` VARCHAR(80) NULL AFTER `reteica_practicada`,
  ADD COLUMN `interes_mora_cobrado` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `certificado_retencion_ref`,
  ADD COLUMN `capital_amortizado` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `interes_mora_cobrado`;
