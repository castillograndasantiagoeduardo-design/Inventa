import type { McpStructuredColumn, McpStructuredMetricItem } from '@inventa/contracts';
import {
  formatCOP,
  formatNumero,
  formatPorcentaje,
} from '@/lib/format/moneda';
import {
  formatFechaCorta,
  formatFechaHora,
  formatRangoCorto,
} from '@/lib/format/fecha';

export {
  formatCOP,
  formatNumero,
  formatPorcentaje,
  formatFechaCorta,
  formatFechaHora,
  formatRangoCorto,
};

const formateadorDecimal = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 2,
});

export function formatearMonedaCOP(valor: number): string {
  return formatCOP(valor);
}

export function formatearNumeroCO(valor: number): string {
  if (!Number.isFinite(valor)) return '—';
  return Number.isInteger(valor) ? formatNumero(valor) : formateadorDecimal.format(valor);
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
    return Number.isFinite(num) ? formatCOP(num) : String(valor);
  }

  if (format === 'numero') {
    const num = Number(valor);
    return Number.isFinite(num) ? formatearNumeroCO(num) : String(valor);
  }

  if (format === 'porcentaje') {
    const num = Number(valor);
    return Number.isFinite(num) ? formatPorcentaje(num) : String(valor);
  }

  if (format === 'fecha') {
    const texto = String(valor);
    if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
      return formatFechaCorta(texto);
    }
    return formatFechaHora(texto);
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
    texto.includes('normal') ||
    texto.includes('óptim') ||
    texto.includes('optim')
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
