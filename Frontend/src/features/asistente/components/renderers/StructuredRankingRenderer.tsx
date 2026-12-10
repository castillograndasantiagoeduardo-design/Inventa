'use client';

import React from 'react';
import type { McpStructuredColumn } from '@inventa/contracts';
import { EmptyState } from '@/components/ui';
import { Insignia } from '@/features/admin-sucursal/components/Insignia';
import { formatearValorEstructurado } from './formatters';

interface StructuredRankingRendererProps {
  columnas: McpStructuredColumn[];
  filas: Array<Record<string, unknown>>;
  puedeVerFinanzas: boolean;
  orden?: string;
  resumenVacio?: string;
  onVerTodas?: () => void;
}

const MAX_FILAS_RANKING = 8;

function detectarColumnaNombre(
  columnasVisibles: McpStructuredColumn[],
): McpStructuredColumn | undefined {
  const clavesPrioritarias = [
    'nombreSucursal',
    'nombreProducto',
    'nombre',
    'etiquetaMedioPago',
    'sucursalNombre',
  ];
  for (const clave of clavesPrioritarias) {
    const col = columnasVisibles.find((c) => c.key === clave);
    if (col) return col;
  }
  return columnasVisibles.find((c) => c.format === 'texto' || !c.format);
}

function detectarColumnaValor(
  columnasVisibles: McpStructuredColumn[],
): McpStructuredColumn | undefined {
  const clavesPrioritarias = [
    'totalVentas',
    'ingresosTotales',
    'monto',
    'unidadesVendidas',
    'totalFacturas',
  ];
  for (const clave of clavesPrioritarias) {
    const col = columnasVisibles.find((c) => c.key === clave);
    if (col) return col;
  }
  return columnasVisibles.find(
    (c) =>
      c.key !== 'posicion' &&
      (c.format === 'moneda' || c.format === 'numero' || c.format === 'porcentaje'),
  );
}

export function StructuredRankingRenderer({
  columnas,
  filas,
  puedeVerFinanzas,
  orden,
  resumenVacio,
  onVerTodas,
}: StructuredRankingRendererProps) {
  const columnasVisibles = columnas.filter(
    (col) => !col.esFinanciero || puedeVerFinanzas,
  );
  const colNombre = detectarColumnaNombre(columnasVisibles);
  const colValor = detectarColumnaValor(columnasVisibles);

  if (filas.length === 0 || !colNombre || !colValor) {
    return (
      <EmptyState
        title="Sin registros para el ranking"
        description={
          resumenVacio ||
          'No se encontraron movimientos en el período o sucursal seleccionados.'
        }
        className="py-6"
      />
    );
  }

  const filasVisibles = filas.slice(0, MAX_FILAS_RANKING);
  const valores = filasVisibles.map((f) => Math.max(0, Number(f[colValor.key] ?? 0)));
  const maxValor = Math.max(...valores, 0);

  const ordenNorm = (orden ?? '').toLowerCase();
  const esRankingPeor = ordenNorm === 'peor' || ordenNorm.includes('menor');
  const esRankingMejor =
    !esRankingPeor &&
    (ordenNorm === 'mejor' ||
      ordenNorm.includes('mayor') ||
      ordenNorm.includes('mas_vendidos'));

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-[minmax(110px,160px)_1fr_auto] gap-x-3 gap-y-3 items-center">
        {filasVisibles.map((fila, idx) => {
          const posicion = Number(fila.posicion ?? idx + 1);
          const nombre = String(fila[colNombre.key] ?? '—');
          const valorNumerico = Math.max(0, Number(fila[colValor.key] ?? 0));
          const porcentaje = maxValor > 0 ? Math.round((valorNumerico / maxValor) * 100) : 0;

          const opacidadBarra =
            idx === 0 ? 'opacity-100' : idx === 1 ? 'opacity-80' : 'opacity-65';

          const mostrarBadgeMejor = idx === 0 && esRankingMejor && valorNumerico > 0;
          const mostrarBadgePeor = idx === 0 && esRankingPeor;

          return (
            <React.Fragment key={`${nombre}-${idx}`}>
              <div className="flex items-start gap-2 min-w-0">
                <span className="text-xs font-medium text-text-muted tabular-nums shrink-0 pt-0.5">
                  {posicion}.
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="text-[13px] font-normal text-text truncate" title={nombre}>
                    {nombre}
                  </p>
                  {mostrarBadgeMejor && (
                    <Insignia variante="success" tamano="sm">
                      Mejor ventas
                    </Insignia>
                  )}
                  {mostrarBadgePeor && (
                    <Insignia variante="danger" tamano="sm">
                      Menor ventas
                    </Insignia>
                  )}
                </div>
              </div>

              <div
                className="h-2 rounded-full bg-slate-900/10 dark:bg-white/10 overflow-hidden"
                aria-hidden="true"
              >
                <div
                  className={`h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-400 transition-[width] duration-500 ${opacidadBarra}`}
                  style={{ width: `${porcentaje}%` }}
                />
              </div>

              <span className="text-[13px] font-medium text-text tabular-nums text-right whitespace-nowrap">
                {formatearValorEstructurado(fila[colValor.key], colValor.format)}
              </span>
            </React.Fragment>
          );
        })}
      </div>

      {filas.length > MAX_FILAS_RANKING && onVerTodas && (
        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onVerTodas}
            className="superficie-control rounded-xl px-3 py-1.5 text-xs font-medium text-text hover:border-brand-500/45 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
          >
            Ver todas ({filas.length})
          </button>
        </div>
      )}
    </div>
  );
}
