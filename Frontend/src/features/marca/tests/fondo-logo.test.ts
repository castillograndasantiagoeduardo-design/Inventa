import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { clasificarFondoLogo } from '../lib/fondo-logo.ts';

type Pixel = [number, number, number, number];

/** Construye un buffer RGBA repitiendo cada color la cantidad de veces indicada. */
function logo(partes: Array<[Pixel, number]>): Uint8ClampedArray {
  const total = partes.reduce((n, [, c]) => n + c, 0);
  const datos = new Uint8ClampedArray(total * 4);
  let i = 0;
  for (const [px, cantidad] of partes) {
    for (let k = 0; k < cantidad; k++) {
      datos.set(px, i);
      i += 4;
    }
  }
  return datos;
}

const BLANCO: Pixel = [255, 255, 255, 255];
const GRIS_BORDE: Pixel = [170, 170, 170, 140];
const AZUL: Pixel = [37, 81, 214, 255];
const NEGRO: Pixel = [10, 10, 10, 255];
const ROJO: Pixel = [200, 30, 40, 255];
const AMARILLO_PASTEL: Pixel = [255, 236, 140, 255];
const TRANSPARENTE: Pixel = [0, 0, 0, 0];

describe('clasificarFondoLogo', () => {
  it('logo blanco con bordes suavizados grises → fondo oscuro (antes quedaba sobre blanco)', () => {
    assert.equal(clasificarFondoLogo(logo([[BLANCO, 70], [GRIS_BORDE, 30], [TRANSPARENTE, 200]])), 'oscuro');
  });

  it('logo blanco con un detalle azul → fondo oscuro', () => {
    assert.equal(clasificarFondoLogo(logo([[BLANCO, 60], [AZUL, 40]])), 'oscuro');
  });

  it('logo amarillo pastel (claro aunque tenga color) → fondo oscuro', () => {
    assert.equal(clasificarFondoLogo(logo([[AMARILLO_PASTEL, 100]])), 'oscuro');
  });

  it('logo negro → fondo blanco', () => {
    assert.equal(clasificarFondoLogo(logo([[NEGRO, 100], [TRANSPARENTE, 50]])), 'blanco');
  });

  it('logo a color sin partes claras → fondo blanco', () => {
    assert.equal(clasificarFondoLogo(logo([[ROJO, 50], [AZUL, 50]])), 'blanco');
  });

  it('logo con mucho blanco y mucho negro → fondo gris (se ven las dos partes)', () => {
    assert.equal(clasificarFondoLogo(logo([[BLANCO, 50], [NEGRO, 50]])), 'gris');
  });

  it('imagen totalmente transparente → fondo blanco', () => {
    assert.equal(clasificarFondoLogo(logo([[TRANSPARENTE, 100]])), 'blanco');
  });
});
