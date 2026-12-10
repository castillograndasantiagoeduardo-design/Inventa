'use client';

/**
 * DataTableTarjetas.tsx — Presentación apilada (tarjetas) de DataTable para pantallas < sm.
 *
 * Cada fila se muestra como una tarjeta: la columna `movil: 'titulo'` (por defecto la primera)
 * encabeza la tarjeta, las columnas de datos se listan como pares etiqueta/valor y las de
 * `movil: 'acciones'` van al pie. Las columnas `movil: 'oculta'` no se muestran.
 * Si hay columnas ordenables, un selector permite ordenar igual que los encabezados de la tabla.
 */

import React, { useId } from 'react';
import { Skeleton } from './Skeleton';
import type { DataTableColumn, SortState } from './DataTable';

interface DataTableTarjetasProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  loading: boolean;
  sort?: SortState | null;
  onSortChange?: (sort: SortState) => void;
  caption?: string;
}

const celda = <T,>(col: DataTableColumn<T>, row: T) =>
  col.render ? col.render(row) : String((row as Record<string, unknown>)[col.key] ?? '—');

export function DataTableTarjetas<T>({ columns, rows, rowKey, loading, sort, onSortChange, caption }: DataTableTarjetasProps<T>) {
  const ordenId = useId();
  const visibles = columns.filter((c) => c.movil !== 'oculta');
  const titulo = visibles.find((c) => c.movil === 'titulo') ?? visibles.find((c) => c.movil !== 'acciones');
  const datos = visibles.filter((c) => c !== titulo && c.movil !== 'acciones');
  const acciones = visibles.filter((c) => c.movil === 'acciones');
  const ordenables = onSortChange ? columns.filter((c) => c.sortable) : [];

  return (
    <div>
      {ordenables.length > 0 && (
        <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
          <label htmlFor={ordenId} className="text-[11px] uppercase tracking-wider text-text-muted font-sans shrink-0">
            Ordenar por
          </label>
          <select
            id={ordenId}
            className="panel-input min-w-0 flex-1 cursor-pointer"
            value={sort ? `${sort.key}:${sort.direction}` : ''}
            onChange={(e) => {
              const [key, direction] = e.target.value.split(':');
              if (key) onSortChange!({ key, direction: direction === 'desc' ? 'desc' : 'asc' });
            }}
          >
            {!sort && <option value="">—</option>}
            {ordenables.map((c) => (
              <React.Fragment key={c.key}>
                <option value={`${c.key}:asc`}>{c.header} ▲</option>
                <option value={`${c.key}:desc`}>{c.header} ▼</option>
              </React.Fragment>
            ))}
          </select>
        </div>
      )}

      <ul aria-label={caption} className="divide-y divide-border">
        {loading &&
          Array.from({ length: 4 }, (_, i) => (
            <li key={`sk-${i}`} className="px-4 py-4 space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3 w-1/2" />
            </li>
          ))}
        {!loading &&
          rows.map((row) => (
            <li key={rowKey(row)} className="px-4 py-3.5 space-y-2.5 text-sm text-text">
              {titulo && <div className="min-w-0 font-medium">{celda(titulo, row)}</div>}
              {datos.length > 0 && (
                <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5">
                  {datos.map((col) => (
                    <React.Fragment key={col.key}>
                      <dt className="text-[11px] uppercase tracking-wider text-text-muted font-sans pt-0.5">{col.header}</dt>
                      <dd className="min-w-0 break-words text-right">{celda(col, row)}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              )}
              {acciones.map((col) => (
                <div key={col.key} className="flex flex-wrap justify-end gap-2 pt-1">
                  {celda(col, row)}
                </div>
              ))}
            </li>
          ))}
      </ul>
    </div>
  );
}
