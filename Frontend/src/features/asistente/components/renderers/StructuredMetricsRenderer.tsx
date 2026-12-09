'use client';

import React from 'react';
import type { McpStructuredMetricItem } from '@inventa/contracts';
import { EmptyState } from '@/components/ui';
import { TarjetaKpi } from '@/features/admin-sucursal/components/TarjetaKpi';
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
    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
      {visibles.map((item) => (
        <TarjetaKpi
          key={item.key}
          compacta
          titulo={item.label}
          valor={formatearValorEstructurado(item.valor, item.format)}
          badgeTexto={item.detalle}
          badgeVariante="neutral"
        />
      ))}
    </div>
  );
}
