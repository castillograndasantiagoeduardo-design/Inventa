/**
 * fondo-logo.ts — Elige el fondo sobre el que se ve mejor el logo de la empresa (avatar y vista previa).
 *
 * Antes el avatar solo usaba fondo oscuro si el logo era blanco PURO en promedio; un logo blanco con
 * bordes suavizados, sombra o un detalle de color quedaba "a color" y se pintaba sobre blanco, invisible.
 * Ahora se mira qué PROPORCIÓN del logo visible es clara u oscura:
 * - hay partes claras importantes y casi nada oscuro → fondo oscuro;
 * - hay partes claras y oscuras importantes a la vez → fondo gris (ambas se ven);
 * - en cualquier otro caso → fondo blanco.
 *
 * Es una función pura (recibe los bytes RGBA) para poder probarla sin navegador.
 */

export type FondoLogo = 'blanco' | 'oscuro' | 'gris';

/** Píxeles con alfa por debajo de esto se consideran transparentes. */
const UMBRAL_ALFA = 16;
/** Luminancia relativa (0..1) desde la que un píxel "se pierde" sobre blanco. */
const LUM_CLARO = 0.78;
/** Luminancia relativa (0..1) hasta la que un píxel "se pierde" sobre un fondo oscuro. */
const LUM_OSCURO = 0.3;
/** Fracción del logo visible que debe ser clara (u oscura) para considerarla importante. */
const FRACCION_SIGNIFICATIVA = 0.2;

export function clasificarFondoLogo(rgba: ArrayLike<number>): FondoLogo {
  let pesoTotal = 0;
  let pesoClaro = 0;
  let pesoOscuro = 0;

  for (let i = 0; i + 3 < rgba.length; i += 4) {
    const a = rgba[i + 3];
    if (a <= UMBRAL_ALFA) continue;
    const peso = a / 255;
    const lum = (0.2126 * rgba[i] + 0.7152 * rgba[i + 1] + 0.0722 * rgba[i + 2]) / 255;
    pesoTotal += peso;
    if (lum >= LUM_CLARO) pesoClaro += peso;
    else if (lum <= LUM_OSCURO) pesoOscuro += peso;
  }

  if (pesoTotal === 0) return 'blanco';
  const fraccionClara = pesoClaro / pesoTotal;
  const fraccionOscura = pesoOscuro / pesoTotal;

  if (fraccionClara >= FRACCION_SIGNIFICATIVA && fraccionOscura >= FRACCION_SIGNIFICATIVA) return 'gris';
  if (fraccionClara >= FRACCION_SIGNIFICATIVA) return 'oscuro';
  return 'blanco';
}

/** Clases de Tailwind del contenedor del logo según el fondo elegido. */
export const CLASE_FONDO_LOGO: Record<FondoLogo, string> = {
  blanco: '!bg-white ring-slate-900/12 dark:ring-white/25',
  oscuro: '!bg-slate-900 ring-white/20',
  gris: '!bg-slate-500 ring-slate-900/15 dark:ring-white/20',
};
