/**
 * pos.format.ts — Utilidades de formateo monetario y numérico para la terminal POS.
 */

const formateadorCOP = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

/**
 * Formatea un valor numérico en Pesos Colombianos (COP) sin decimales.
 */
export function formatoCOP(monto: number): string {
  const valorSeguro = Number.isFinite(monto) ? monto : 0;
  return formateadorCOP.format(valorSeguro);
}
