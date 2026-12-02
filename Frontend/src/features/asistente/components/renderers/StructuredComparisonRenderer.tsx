'use client';

import React from 'react';
import type { McpStructuredData } from '@inventa/contracts';
import { formatearValorEstructurado } from './formatters';

interface StructuredComparisonRendererProps {
  comparacion: NonNullable<McpStructuredData['comparacion']>;
  puedeVerFinanzas: boolean;
}

export function StructuredComparisonRenderer({
  comparacion,
  puedeVerFinanzas,
}: StructuredComparisonRendererProps) {
  const bloques = [comparacion.izquierda, comparacion.derecha];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      {bloques.map((lado, idx) => {
        const metricasVisibles = lado.metricas.filter(
          (m) => !m.esFinanciero || puedeVerFinanzas,
        );

        return (
          <div
            key={`${lado.titulo}-${idx}`}
            className="superficie-control rounded-xl border border-border p-3.5 space-y-2.5"
          >
            <h4 className="font-titulos font-semibold text-sm text-text tracking-normal border-b border-border pb-2">
              {lado.titulo}
            </h4>
            <dl className="space-y-2">
              {metricasVisibles.map((m) => (
                <div
                  key={m.key}
                  className="flex items-baseline justify-between gap-3 text-xs"
                >
                  <dt className="font-normal text-text-muted">{m.label}</dt>
                  <dd className="font-semibold text-text tabular-nums text-right">
                    {formatearValorEstructurado(m.valor, m.format)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        );
      })}
    </div>
  );
}
