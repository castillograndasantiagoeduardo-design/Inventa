import { assertEquals } from 'jsr:@std/assert@^1';
import { EMISOR_FISCAL_DEFAULT, PARAMETROS_FISCALES_DEFAULT } from '@inventa/contracts';
import { MotorTributarioColombia } from '../../src/modules/facturacion/domain/services/MotorTributarioColombia.ts';

const CONFIG_EMISOR_ICA_10 = {
  emisor: { ...EMISOR_FISCAL_DEFAULT, tarifaIcaPorMil: 10 },
  parametros: PARAMETROS_FISCALES_DEFAULT,
};

Deno.test('MotorTributarioColombia: liquida IVA 0%, 5% y 19% más ReteFuente, ReteIVA y ReteICA para Gran Contribuyente', () => {
  const desglose = MotorTributarioColombia.calcularDesglose(
    [
      { cantidad: 10, precioUnitario: 100_000, tarifaIva: 19 }, // base 1.000.000, IVA 190.000
      { cantidad: 10, precioUnitario: 50_000, tarifaIva: 5 }, // base 500.000, IVA 25.000
      { cantidad: 5, precioUnitario: 100_000, tarifaIva: 0 }, // base 500.000, IVA 0
    ],
    {
      granContribuyente: true,
      responsableIva: true,
      autorretenedor: false,
      regimenTributario: 'ordinario',
      agenteRetenedorIca: true,
      actividadCiiu: '4659',
    },
    CONFIG_EMISOR_ICA_10,
  );

  // Subtotal = 2.000.000 (>= 27 UVT)
  assertEquals(desglose.subtotalBase, 2_000_000);
  assertEquals(desglose.iva19Valor, 190_000);
  assertEquals(desglose.iva5Valor, 25_000);
  assertEquals(desglose.iva0Base, 500_000);
  assertEquals(desglose.totalIva, 215_000);
  assertEquals(desglose.totalFacturaBruto, 2_215_000);

  // ReteFuente 2.5% de 2M = 50.000; ReteIVA 15% de 215k = 32.250; ReteICA 10‰ (tarifa del EMISOR) de 2M = 20.000
  assertEquals(desglose.reteFuente, 50_000);
  assertEquals(desglose.reteIva, 32_250);
  assertEquals(desglose.reteIca, 20_000);
  assertEquals(desglose.totalRetenciones, 102_250);
  assertEquals(desglose.netoAPagar, 2_112_750);
});

Deno.test('MotorTributarioColombia: la tarifa ICA es del EMISOR; sin agente retenedor de ICA no hay ReteICA', () => {
  const desglose = MotorTributarioColombia.calcularDesglose(
    [{ cantidad: 20, precioUnitario: 100_000, tarifaIva: 19 }],
    {
      granContribuyente: true,
      responsableIva: true,
      autorretenedor: false,
      regimenTributario: 'ordinario',
      agenteRetenedorIca: false,
      actividadCiiu: null,
    },
    CONFIG_EMISOR_ICA_10,
  );
  assertEquals(desglose.reteIca, 0);
  assertEquals(desglose.aplicaReteIca, false);
});

Deno.test('MotorTributarioColombia: cliente en Régimen Simple (RST) no practica ReteFuente ni ReteIVA si no es Gran Contribuyente', () => {
  const desglose = MotorTributarioColombia.calcularDesglose(
    [{ cantidad: 20, precioUnitario: 100_000, tarifaIva: 19 }],
    {
      granContribuyente: false,
      responsableIva: true,
      autorretenedor: false,
      regimenTributario: 'simple',
      agenteRetenedorIca: false,
      actividadCiiu: null,
    },
  );

  assertEquals(desglose.subtotalBase, 2_000_000);
  assertEquals(desglose.totalIva, 380_000);
  assertEquals(desglose.reteFuente, 0);
  assertEquals(desglose.reteIva, 0);
  assertEquals(desglose.netoAPagar, 2_380_000);
});

Deno.test('MotorTributarioColombia: emisor autorretenedor → el comprador no practica ReteFuente', () => {
  const desglose = MotorTributarioColombia.calcularDesglose(
    [{ cantidad: 20, precioUnitario: 100_000, tarifaIva: 19 }],
    {
      granContribuyente: false,
      responsableIva: true,
      autorretenedor: false,
      regimenTributario: 'ordinario',
      agenteRetenedorIca: false,
      actividadCiiu: null,
    },
    { emisor: { ...EMISOR_FISCAL_DEFAULT, autorretenedor: true }, parametros: PARAMETROS_FISCALES_DEFAULT },
  );
  assertEquals(desglose.reteFuente, 0);
});
