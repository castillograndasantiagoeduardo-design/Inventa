import { assertEquals } from 'jsr:@std/assert@^1';
import { calcularDigitoVerificacionNitDian } from '@inventa/contracts';
import { ValidadorNitDian } from '../../src/modules/facturacion/domain/services/ValidadorNitDian.ts';

Deno.test('ValidadorNitDian: calcula correctamente el dígito de verificación Módulo 11 DIAN', () => {
  assertEquals(calcularDigitoVerificacionNitDian('900123456'), 8);
  assertEquals(calcularDigitoVerificacionNitDian('800197268'), 4);

  const ok = ValidadorNitDian.validarDocumentoClienteB2B('NIT', '800197268-4', {
    permitirFixturesSandbox: false,
  });
  assertEquals(ok.isSuccess, true);
  assertEquals(ok.value?.digitoVerificacionCalculado, '4');
});

Deno.test('ValidadorNitDian: rechaza NIT con dígito de verificación erróneo (NIT_DV_INVALIDO)', () => {
  const fallo = ValidadorNitDian.validarDocumentoClienteB2B('NIT', '800197268-9', {
    permitirFixturesSandbox: true,
  });
  assertEquals(fallo.isFailure, true);
  assertEquals(fallo.error.code, 'NIT_DV_INVALIDO');
});

Deno.test('ValidadorNitDian: acepta los 3 NITs semilla del Sandbox cuando está activo y los rechaza en modo estricto', () => {
  for (const nitDemo of ['900111111-1', '900222222-2', '900333333-3']) {
    const enSandbox = ValidadorNitDian.validarDocumentoClienteB2B('NIT', nitDemo, {
      permitirFixturesSandbox: true,
    });
    assertEquals(enSandbox.isSuccess, true);
    assertEquals(enSandbox.value?.esFixtureSandbox, true);

    const enProduccionEstricta = ValidadorNitDian.validarDocumentoClienteB2B('NIT', nitDemo, {
      permitirFixturesSandbox: false,
    });
    assertEquals(enProduccionEstricta.isFailure, true);
  }
});
