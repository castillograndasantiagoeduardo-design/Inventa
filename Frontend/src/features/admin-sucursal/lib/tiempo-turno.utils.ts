/**
 * tiempo-turno.utils.ts — Utilidades puras de turnos de caja (sin React, para poder probarlas con node:test).
 */

/** Tiempo transcurrido desde la apertura del turno en formato corto: "< 1m", "25m" o "2h 5m". */
export function calcularTiempoTranscurrido(fechaApertura: string | Date): string {
  if (!fechaApertura) return '—';
  const inicio = new Date(fechaApertura).getTime();
  const ahora = Date.now();
  const diffMs = Math.max(0, ahora - inicio);

  const minutosTotales = Math.floor(diffMs / (1000 * 60));
  const horas = Math.floor(minutosTotales / 60);
  const minutos = minutosTotales % 60;

  if (horas === 0 && minutos === 0) return '< 1m';
  if (horas === 0) return `${minutos}m`;
  return `${horas}h ${minutos}m`;
}
