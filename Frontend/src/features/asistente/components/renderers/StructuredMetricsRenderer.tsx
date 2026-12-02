'use client';

import React from 'react';
import type { McpStructuredMetricItem } from '@inventa/contracts';
import { EmptyState } from '@/components/ui';
import { formatearValorEstructurado } from './formatters';

interface StructuredMetricsRendererProps {
  metricas: McpStructuredMetricItem[];
  puedeVerFinanzas: boolean;
}

export function StructuredMetricsRenderer({
  metricas,
  puedeVerFinanzas,
}: StructuredMetricsRendererProps) {
  const visibles = metricas.filter((m) => !m.esFinanciero || puedeVerFinanzas);

  if (visibles.length === 0) {
    return (
      <EmptyState
        title="Sin métricas disponibles"
        description="No hay indicadores visibles para los filtros o permisos actuales."
        className="py-6"
      />
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {visibles.map((item) => (
        <div
          key={item.key}
          className="superficie-control rounded-xl border border-border px-3.5 py-3 flex flex-col gap-1"
        >
          <span className="text-[11px] font-medium uppercase tracking-wider text-text-muted">
            {item.label}
          </span>
          <span className="font-titulos font-semibold text-lg text-text tabular-nums tracking-normal">
            {formatearValorEstructurado(item.valor, item.format)}
          </span>
          {item.detalle && (
            <span className="text-[11px] font-normal text-text-muted">
              {item.detalle}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
