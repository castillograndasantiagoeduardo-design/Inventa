'use client';

import React from 'react';
import type {
  McpStructuredColumn,
  McpStructuredMetricItem,
} from '@inventa/contracts';
import { EmptyState } from '@/components/ui';
import { formatearValorEstructurado } from './formatters';

interface StructuredListRendererProps {
  columnas?: McpStructuredColumn[];
  filas?: Array<Record<string, unknown>>;
  metricas?: McpStructuredMetricItem[];
  puedeVerFinanzas: boolean;
  resumenVacio?: string;
}

export function StructuredListRenderer({
  columnas = [],
  filas = [],
  metricas = [],
  puedeVerFinanzas,
  resumenVacio,
}: StructuredListRendererProps) {
  const columnasVisibles = columnas.filter(
    (col) => !col.esFinanciero || puedeVerFinanzas,
  );
  const metricasVisibles = metricas.filter(
    (m) => !m.esFinanciero || puedeVerFinanzas,
  );

  const itemsPares: Array<{ id: string; etiqueta: string; valor: string }> = [];

  if (filas.length === 1 && columnasVisibles.length > 0) {
    const unica = filas[0];
    for (const col of columnasVisibles) {
      itemsPares.push({
        id: col.key,
        etiqueta: col.label,
        valor: formatearValorEstructurado(unica[col.key], col.format),
      });
    }
  } else if (filas.length > 1 && columnasVisibles.length > 0) {
    const colEtiqueta = columnasVisibles[0];
    const colValor = columnasVisibles[1];
    filas.forEach((fila, idx) => {
      const etiqueta = formatearValorEstructurado(
        fila[colEtiqueta.key],
        colEtiqueta.format,
      );
      const valor = colValor
        ? formatearValorEstructurado(fila[colValor.key], colValor.format)
        : '—';
      itemsPares.push({
        id: `${colEtiqueta.key}-${idx}`,
        etiqueta,
        valor,
      });
    });
  } else if (metricasVisibles.length > 0) {
    for (const m of metricasVisibles) {
      itemsPares.push({
        id: m.key,
        etiqueta: m.label,
        valor: formatearValorEstructurado(m.valor, m.format),
      });
    }
  }

  if (itemsPares.length === 0) {
    return (
      <EmptyState
        title="Sin elementos"
        description={
          resumenVacio || 'No se encontraron resultados para esta consulta.'
        }
        className="py-6"
      />
    );
  }

  return (
    <dl className="rounded-xl border border-border overflow-hidden">
      {itemsPares.map((item, idx) => (
        <div
          key={item.id}
          className={`flex items-center justify-between gap-4 px-3.5 py-2.5 text-xs ${
            idx > 0 ? 'border-t border-border' : ''
          }`}
        >
          <dt className="font-normal text-text-muted">{item.etiqueta}</dt>
          <dd className="font-medium text-text tabular-nums text-right">
            {item.valor}
          </dd>
        </div>
      ))}
    </dl>
  );
}
