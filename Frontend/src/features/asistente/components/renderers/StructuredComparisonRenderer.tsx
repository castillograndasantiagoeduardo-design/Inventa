'use client';

import React from 'react';
import type { McpStructuredData } from '@inventa/contracts';
import { Insignia } from '@/features/admin-sucursal/components/Insignia';
import { formatearValorEstructurado } from './formatters';

interface StructuredComparisonRendererProps {
  comparacion: NonNullable<McpStructuredData['comparacion']>;
  puedeVerFinanzas: boolean;
}

function esMetricaMenorMejor(key: string): boolean {
  const k = key.toLowerCase();
  return (
    k.includes('alerta') ||
    k.includes('agotad') ||
    k.includes('inactiv') ||
    k.includes('devolucion') ||
    k.includes('anulad')
  );
}

export function StructuredComparisonRenderer({
  comparacion,
  puedeVerFinanzas,
}: StructuredComparisonRendererProps) {
  const { izquierda, derecha } = comparacion;
  const metricasIzq = izquierda.metricas.filter(
    (m) => !m.esFinanciero || puedeVerFinanzas,
  );
  const mapaDer = new Map(
    derecha.metricas
      .filter((m) => !m.esFinanciero || puedeVerFinanzas)
      .map((m) => [m.key, m]),
  );

  return (
    <div className="rounded-xl border border-border overflow-hidden">
      <table className="w-full text-xs font-sans">
        <thead className="bg-slate-900/3 dark:bg-white/3 border-b border-border">
          <tr>
            <th className="px-3 py-2.5 text-left text-[11px] uppercase tracking-wider font-medium text-text-muted">
              Métrica
            </th>
            <th className="px-3 py-2.5 text-right font-titulos font-semibold text-xs text-text">
              {izquierda.titulo}
            </th>
            <th className="px-3 py-2.5 text-right font-titulos font-semibold text-xs text-text">
              {derecha.titulo}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {metricasIzq.map((mIzq) => {
            const mDer = mapaDer.get(mIzq.key);
            const valIzq = Number(mIzq.valor);
            const valDer = mDer ? Number(mDer.valor) : Number.NaN;

            let ganador: 'izq' | 'der' | null = null;
            if (Number.isFinite(valIzq) && Number.isFinite(valDer) && valIzq !== valDer) {
              const menorMejor = esMetricaMenorMejor(mIzq.key);
              if (menorMejor) {
                ganador = valIzq < valDer ? 'izq' : 'der';
              } else {
                ganador = valIzq > valDer ? 'izq' : 'der';
              }
            }

            return (
              <tr key={mIzq.key} className="h-[52px]">
                <td className="px-3 py-2 font-normal text-text-muted">
                  {mIzq.label}
                </td>
                <td className="px-3 py-2 text-right tabular-nums font-medium text-text">
                  <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                    {ganador === 'izq' && (
                      <Insignia variante="success" tamano="sm">
                        Mejor
                      </Insignia>
                    )}
                    <span>{formatearValorEstructurado(mIzq.valor, mIzq.format)}</span>
                  </div>
                </td>
                <td className="px-3 py-2 text-right tabular-nums font-medium text-text">
                  <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                    {ganador === 'der' && (
                      <Insignia variante="success" tamano="sm">
                        Mejor
                      </Insignia>
                    )}
                    <span>
                      {mDer ? formatearValorEstructurado(mDer.valor, mDer.format) : '—'}
                    </span>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
