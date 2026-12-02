'use client';

import React from 'react';
import type { McpStructuredColumn } from '@inventa/contracts';
import { Badge, EmptyState } from '@/components/ui';
import { formatearValorEstructurado, obtenerTonoEstado } from './formatters';

interface StructuredTableRendererProps {
  columnas: McpStructuredColumn[];
  filas: Array<Record<string, unknown>>;
  puedeVerFinanzas: boolean;
  esRanking?: boolean;
}

export function StructuredTableRenderer({
  columnas,
  filas,
  puedeVerFinanzas,
  esRanking = false,
}: StructuredTableRendererProps) {
  const columnasVisibles = columnas.filter(
    (col) => !col.esFinanciero || puedeVerFinanzas,
  );

  if (filas.length === 0 || columnasVisibles.length === 0) {
    return (
      <EmptyState
        title="Sin registros para mostrar"
        description="La consulta se completó correctamente pero no arrojó filas con los filtros aplicados."
        className="py-6"
      />
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full border-collapse text-left text-xs font-sans">
        <thead>
          <tr className="border-b border-border bg-slate-900/4 dark:bg-white/4">
            {esRanking && (
              <th className="px-3 py-2.5 text-[11px] uppercase tracking-wider font-medium text-text-muted w-10">
                #
              </th>
            )}
            {columnasVisibles.map((col) => (
              <th
                key={col.key}
                className={`px-3 py-2.5 text-[11px] uppercase tracking-wider font-medium text-text-muted whitespace-nowrap ${
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                    ? 'text-center'
                    : 'text-left'
                }`}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {filas.map((fila, rowIdx) => (
            <tr
              key={rowIdx}
              className="hover:bg-slate-900/3 dark:hover:bg-white/4 transition-colors"
            >
              {esRanking && (
                <td className="px-3 py-2.5 font-semibold text-brand-600 dark:text-brand-300 tabular-nums">
                  {rowIdx + 1}
                </td>
              )}
              {columnasVisibles.map((col) => {
                const rawVal = fila[col.key];
                const alineacion =
                  col.align === 'right'
                    ? 'text-right'
                    : col.align === 'center'
                    ? 'text-center'
                    : 'text-left';

                const esTabular =
                  col.format === 'numero' ||
                  col.format === 'moneda' ||
                  col.format === 'porcentaje' ||
                  col.format === 'fecha';

                if (col.format === 'estado') {
                  return (
                    <td key={col.key} className={`px-3 py-2.5 ${alineacion}`}>
                      <Badge tone={obtenerTonoEstado(rawVal)}>
                        {formatearValorEstructurado(rawVal)}
                      </Badge>
                    </td>
                  );
                }

                return (
                  <td
                    key={col.key}
                    className={`px-3 py-2.5 text-text ${alineacion} ${
                      col.format === 'codigo'
                        ? 'font-mono text-[11px]'
                        : esTabular
                        ? 'font-sans tabular-nums font-medium'
                        : 'font-normal'
                    }`}
                  >
                    {formatearValorEstructurado(rawVal, col.format)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
