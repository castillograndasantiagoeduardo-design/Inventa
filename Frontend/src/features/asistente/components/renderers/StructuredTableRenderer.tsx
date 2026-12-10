'use client';

import React, { useMemo, useState } from 'react';
import type { McpStructuredColumn } from '@inventa/contracts';
import { Check, Copy } from 'lucide-react';
import { Button3D, EmptyState } from '@/components/ui';
import { DataTable } from '@/components/ui/DataTable';
import { copiarCsvPortapapeles } from '../../utils/csv';
import {
  MAX_COLUMNAS_TABLA,
  compactarColumnasTabla,
  construirColumnasDataTable,
} from './table-columns.helper';

interface StructuredTableRendererProps {
  columnas: McpStructuredColumn[];
  filas: Array<Record<string, unknown>>;
  puedeVerFinanzas: boolean;
  esRanking?: boolean;
  resumenVacio?: string;
  filtrosPie?: React.ReactNode;
  onVerTodas?: () => void;
}

const MAX_FILAS_TABLA = 10;

export function StructuredTableRenderer({
  columnas,
  filas,
  puedeVerFinanzas,
  esRanking = false,
  resumenVacio,
  filtrosPie,
  onVerTodas,
}: StructuredTableRendererProps) {
  const [copiado, setCopiado] = useState(false);

  const columnasVisibles = useMemo(
    () => columnas.filter((col) => !col.esFinanciero || puedeVerFinanzas),
    [columnas, puedeVerFinanzas],
  );

  const { columnasFinales, secundariasPorColumna } = useMemo(
    () => compactarColumnasTabla(columnasVisibles, MAX_COLUMNAS_TABLA),
    [columnasVisibles],
  );

  const filasVisibles = useMemo(() => filas.slice(0, MAX_FILAS_TABLA), [filas]);

  const dataTableColumns = useMemo(
    () =>
      construirColumnasDataTable(
        columnasFinales,
        secundariasPorColumna,
        filasVisibles,
        esRanking,
      ).slice(0, MAX_COLUMNAS_TABLA),
    [columnasFinales, secundariasPorColumna, filasVisibles, esRanking],
  );

  if (filas.length === 0 || columnasVisibles.length === 0) {
    return (
      <div className="space-y-3">
        <EmptyState
          title="Sin registros para mostrar"
          description={
            resumenVacio ||
            'La consulta se completó correctamente pero no arrojó filas con los filtros aplicados.'
          }
          className="py-6"
        />
        {filtrosPie && (
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border">
            {filtrosPie}
          </div>
        )}
      </div>
    );
  }

  const manejarCopiarCsv = async () => {
    try {
      await copiarCsvPortapapeles(columnas, filas, puedeVerFinanzas);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Silencioso si el navegador bloquea el portapapeles
    }
  };

  return (
    <div className="space-y-3">
      <DataTable
        compacta
        columns={dataTableColumns}
        rows={filasVisibles}
        rowKey={(row) => {
          const idx = filasVisibles.indexOf(row);
          return String(
            row.id ??
              row.productoId ??
              row.sku ??
              row.documento ??
              `${row.sucursalId ?? 'fila'}-${idx}`,
          );
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">{filtrosPie}</div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() => void manejarCopiarCsv()}
            className="superficie-control rounded-xl px-3 py-1.5 text-xs font-medium text-text inline-flex items-center gap-1.5 hover:border-brand-500/45 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
          >
            {copiado ? (
              <Check className="w-3.5 h-3.5 text-green-700 dark:text-green-300" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{copiado ? 'CSV copiado' : 'Copiar CSV'}</span>
          </button>

          {filas.length > MAX_FILAS_TABLA && onVerTodas && (
            <Button3D type="button" size="panel-sm" onClick={onVerTodas}>
              Ver las {filas.length} filas
            </Button3D>
          )}
        </div>
      </div>
    </div>
  );
}
