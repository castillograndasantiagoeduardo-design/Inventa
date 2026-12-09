import { assert, assertEquals } from 'jsr:@std/assert@^1';
import { MockDianService } from '../src/dian/mock-dian.service.ts';
import { MockCentralRiesgoAdapter } from '../src/riesgo/mock-central-riesgo.adapter.ts';
import { MockPagareElectronicoAdapter } from '../src/riesgo/mock-pagare-electronico.adapter.ts';

const baseParams = {
  facturaId: 'fac-uuid-101',
  consecutivoInterno: 101,
  sucursalId: 1,
  fechaEmision: new Date('2026-11-15T14:30:00.000Z'),
  adquirente: {
    tipoDocumento: 'NIT',
    numeroDocumento: '900111111-0',
    razonSocial: 'Grupo Industrial Triple A Colombia S.A.S.',
    direccion: 'Av. El Dorado # 68C-61',
    telefono: '6017458900',
    email: 'tesoreria@triplea.demo.co',
    perfilFiscal: {
      granContribuyente: true,
      responsableIva: true,
      autorretenedor: false,
      regimenTributario: 'ordinario' as const,
      agenteRetenedorIca: true,
      actividadCiiu: '4659',
    },
  },
  lineas: [
    {
      sku: 'BEB-001',
      descripcion: 'Agua mineral 600 ml',
      cantidad: 100,
      precioUnitario: 10_000,
      descuento: 0,
      subtotal: 1_000_000,
      tarifaIva: 19,
      valorIva: 190_000,
    },
  ],
  subtotal: 1_000_000,
  iva: 190_000,
  total: 1_190_000,
  reteFuente: 0,
  reteIva: 0,
  reteIca: 0,
  netoAPagar: 1_190_000,
  esCredito: true,
  plazoDias: 60,
};

Deno.test('MockDianService: calcula CUFE real en SHA-384 (96 hex), genera QR y rechaza descuadre matemático FAU04', async () => {
  const dian = new MockDianService({ ambiente: '2' });

  const ok = await dian.emitirYValidarFactura(baseParams);

  assertEquals(ok.aceptada, true);
  assertEquals(ok.codigoRespuestaDian, '00');
  assertEquals(ok.cufe.length, 96);
  assert(/^[0-9a-f]{96}$/.test(ok.cufe));
  assert(ok.qrContenido.includes(ok.cufe));

  const rechazo = await dian.emitirYValidarFactura({
    ...baseParams,
    consecutivoInterno: 102,
    forzarSimulacionErrorCuadre: true,
  });

  assertEquals(rechazo.aceptada, false);
  assertEquals(rechazo.codigoRespuestaDian, 'FAU04');
});

Deno.test('MockCentralRiesgoAdapter & MockPagareElectronicoAdapter: retornan scores exactos para los 3 NITs semilla y firman pagaré SHA-256', async () => {
  const central = new MockCentralRiesgoAdapter();
  const pagare = new MockPagareElectronicoAdapter();

  const r1 = await central.consultarHistorialCrediticio({
    nitCompleto: '900111111-0',
    nitBase: '900111111',
    razonSocial: 'AAA',
  });
  assertEquals(r1.score, 890);
  assertEquals(r1.diasMoraActiva, 0);

  const r2 = await central.consultarHistorialCrediticio({
    nitCompleto: '900222222-6',
    nitBase: '900222222',
    razonSocial: 'Medio',
  });
  assertEquals(r2.score, 640);

  const r3 = await central.consultarHistorialCrediticio({
    nitCompleto: '900333333-1',
    nitBase: '900333333',
    razonSocial: 'Reportado',
  });
  assertEquals(r3.score, 380);
  assert(r3.diasMoraActiva > 60);

  const firma = await pagare.firmarPagareConOtp({
    numeroPagare: 'PAG-B2B-2026-123456',
    clienteDocumento: '900111111-0',
    cupoOtorgado: 30_000_000,
    firmanteNombre: 'Carlos Mendoza',
    firmanteDocumento: '79845120',
    codigoOtp: '123456',
    ipFirmante: '127.0.0.1',
    fechaFirma: new Date('2026-11-15T15:00:00.000Z'),
  });
  assertEquals(firma.valido, true);
  assertEquals(firma.hashSha256?.length, 64);
});
