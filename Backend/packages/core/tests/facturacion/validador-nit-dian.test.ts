import { assertEquals } from 'jsr:@std/assert@^1';
import { calcularDigitoVerificacionNitDian, NITS_SANDBOX_DEMO } from '@inventa/contracts';
import { ValidadorNitDian } from '../../src/modules/facturacion/domain/services/ValidadorNitDian.ts';

Deno.test('ValidadorNitDian: calcula correctamente el dígito de verificación Módulo 11 DIAN', () => {
  assertEquals(calcularDigitoVerificacionNitDian('900123456'), 8);
  assertEquals(calcularDigitoVerificacionNitDian('800197268'), 4);
  assertEquals(calcularDigitoVerificacionNitDian('900555444'), 3);

  const ok = ValidadorNitDian.validarDocumentoClienteB2B('NIT', '800197268-4');
  assertEquals(ok.isSuccess, true);
  assertEquals(ok.value?.digitoVerificacionCalculado, '4');
});

Deno.test('ValidadorNitDian: rechaza NIT con dígito de verificación erróneo (NIT_DV_INVALIDO)', () => {
  const fallo = ValidadorNitDian.validarDocumentoClienteB2B('NIT', '800197268-9');
  assertEquals(fallo.isFailure, true);
  assertEquals(fallo.error.code, 'NIT_DV_INVALIDO');

  const falloDemoGuion = ValidadorNitDian.validarDocumentoClienteB2B('NIT', '900555444-9');
  assertEquals(falloDemoGuion.isFailure, true);
});

Deno.test('ValidadorNitDian: los 3 NITs de demostración tienen DV real y no necesitan excepciones', () => {
  assertEquals([...NITS_SANDBOX_DEMO], ['900111111-0', '900222222-6', '900333333-1']);
  for (const nitDemo of NITS_SANDBOX_DEMO) {
    const res = ValidadorNitDian.validarDocumentoClienteB2B('NIT', nitDemo);
    assertEquals(res.isSuccess, true);
  }
  // Los NITs viejos del guion (DV inventado) ya NO se aceptan.
  for (const nitViejo of ['900111111-1', '900222222-2', '900333333-3']) {
    assertEquals(ValidadorNitDian.validarDocumentoClienteB2B('NIT', nitViejo).isFailure, true);
  }
});
