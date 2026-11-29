import { assertEquals } from 'jsr:@std/assert@^1';
import { MaquinaEstadosRadian } from '../../src/modules/facturacion/domain/services/MaquinaEstadosRadian.ts';

Deno.test('MaquinaEstadosRadian: exige prelación estricta 030 -> 032 -> 033 y constituye Título Valor', () => {
  // Intentar 032 sin 030 falla
  const saltoInvalido = MaquinaEstadosRadian.validarTransicion({
    nuevoEvento: '032',
    estadoDian: 'validada',
    esVentaACredito: true,
    eventosPrevios: [],
  });
  assertEquals(saltoInvalido.isFailure, true);
  assertEquals(saltoInvalido.error.code, 'RADIAN_TRANSICION_INVALIDA');

  // 030 válido
  const ev030 = MaquinaEstadosRadian.validarTransicion({
    nuevoEvento: '030',
    estadoDian: 'validada',
    esVentaACredito: true,
    eventosPrevios: [],
  });
  assertEquals(ev030.isSuccess, true);
  assertEquals(ev030.value.convierteEnTituloValor, false);

  // 032 válido tras 030
  const fecha030 = new Date('2026-11-02T14:00:00.000Z'); // Lunes
  const fecha032 = new Date('2026-11-02T16:00:00.000Z');
  const ev032 = MaquinaEstadosRadian.validarTransicion({
    nuevoEvento: '032',
    estadoDian: 'validada',
    esVentaACredito: true,
    eventosPrevios: [{ codigoEvento: '030', fechaEvento: fecha030 }],
    fechaReferencia: fecha032,
  });
  assertEquals(ev032.isSuccess, true);

  // 033 aceptación expresa inmediata constituye Título Valor
  const ev033 = MaquinaEstadosRadian.validarTransicion({
    nuevoEvento: '033',
    estadoDian: 'validada',
    esVentaACredito: true,
    eventosPrevios: [
      { codigoEvento: '030', fechaEvento: fecha030 },
      { codigoEvento: '032', fechaEvento: fecha032 },
    ],
    fechaReferencia: fecha032,
  });
  assertEquals(ev033.isSuccess, true);
  assertEquals(ev033.value.convierteEnTituloValor, true);
});

Deno.test('MaquinaEstadosRadian: 034 Aceptación Tácita exige mínimo 3 días hábiles tras el recibo 032', () => {
  const fecha030 = new Date('2026-11-02T13:00:00.000Z'); // Lunes 2 nov
  const fecha032 = new Date('2026-11-02T15:00:00.000Z'); // Lunes 2 nov

  // Miércoles 4 nov (solo 2 días hábiles: martes 3 y miércoles 4) -> falla
  const antesDeTiempo = MaquinaEstadosRadian.validarTransicion({
    nuevoEvento: '034',
    estadoDian: 'validada',
    esVentaACredito: true,
    eventosPrevios: [
      { codigoEvento: '030', fechaEvento: fecha030 },
      { codigoEvento: '032', fechaEvento: fecha032 },
    ],
    fechaReferencia: new Date('2026-11-04T18:00:00.000Z'),
  });
  assertEquals(antesDeTiempo.isFailure, true);

  // Jueves 5 nov (3 días hábiles completos: martes 3, miércoles 4, jueves 5) -> constituye Título Valor tácito
  const cumplidos3DiasHabiles = MaquinaEstadosRadian.validarTransicion({
    nuevoEvento: '034',
    estadoDian: 'validada',
    esVentaACredito: true,
    eventosPrevios: [
      { codigoEvento: '030', fechaEvento: fecha030 },
      { codigoEvento: '032', fechaEvento: fecha032 },
    ],
    fechaReferencia: new Date('2026-11-05T18:00:00.000Z'),
  });
  assertEquals(cumplidos3DiasHabiles.isSuccess, true);
  assertEquals(cumplidos3DiasHabiles.value.convierteEnTituloValor, true);
  assertEquals(cumplidos3DiasHabiles.value.esAutomaticoTacito, true);
});
