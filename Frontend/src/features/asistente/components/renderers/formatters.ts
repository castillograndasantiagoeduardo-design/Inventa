import type { McpStructuredColumn, McpStructuredMetricItem } from '@inventa/contracts';

const formateadorMonedaCop = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

const formateadorNumero = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 2,
});

export function formatearMonedaCOP(valor: number): string {
  return formateadorMonedaCop.format(valor);
}

export function formatearValorEstructurado(
  valor: unknown,
  format?: McpStructuredColumn['format'] | McpStructuredMetricItem['format'],
): string {
  if (valor === null || valor === undefined || valor === '') {
    return '—';
  }

  if (format === 'moneda') {
    const num = Number(valor);
    return Number.isFinite(num) ? formatearMonedaCop(num) : String(valor);
  }

  if (format === 'numero') {
    const num = Number(valor);
    return Number.isFinite(num) ? formateadorNumero.format(num) : String(valor);
  }

  if (format === 'porcentaje') {
    const num = Number(valor);
    return Number.isFinite(num) ? `${formateadorNumero.format(num)} %` : String(valor);
  }

  if (format === 'fecha') {
    const texto = String(valor);
    // Si viene en formato YYYY-MM-DD, conservar fecha limpia
    if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
      return texto;
    }
    const fecha = new Date(texto);
    if (!Number.isNaN(fecha.getTime())) {
      return fecha.toLocaleString('es-CO', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    return texto;
  }

  if (typeof valor === 'object') {
    return JSON.stringify(valor);
  }

  return String(valor);
}

export function obtenerTonoEstado(
  valor: unknown,
): 'success' | 'danger' | 'warning' | 'info' | 'neutral' {
  const texto = String(valor ?? '').toLowerCase();
  if (
    texto.includes('activ') ||
    texto.includes('disponible') ||
    texto.includes('pagad') ||
    texto.includes('complet') ||
    texto.includes('normal')
  ) {
    return 'success';
  }
  if (
    texto.includes('agotad') ||
    texto.includes('anulad') ||
    texto.includes('inactiv') ||
    texto.includes('baja') ||
    texto.includes('crit')
  ) {
    return 'danger';
  }
  if (
    texto.includes('mantenimiento') ||
    texto.includes('bajo') ||
    texto.includes('pendiente') ||
    texto.includes('diferencia')
  ) {
    return 'warning';
  }
  if (texto.includes('asignad') || texto.includes('abiert')) {
    return 'info';
  }
  return 'neutral';
}
