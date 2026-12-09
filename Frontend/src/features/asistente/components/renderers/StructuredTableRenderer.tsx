'use client';

import React, { useMemo, useState } from 'react';
import type { McpStructuredColumn } from '@inventa/contracts';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Info,
  XCircle,
} from 'lucide-react';
import { Button3D, EmptyState } from '@/components/ui';
import { DataTable, type DataTableColumn } from '@/components/ui/DataTable';
import { Insignia } from '@/features/admin-sucursal/components/Insignia';
import { copiarCsvPortapapeles } from '../../utils/csv';
import { formatearValorEstructurado, obtenerTonoEstado } from './formatters';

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
const MAX_COLUMNAS_TABLA = 5;

function iconoParaEstado(tono: ReturnType<typeof obtenerTonoEstado>) {
  if (tono === 'danger') return <XCircle className="w-3 h-3" aria-hidden="true" />;
  if (tono === 'warning') return <AlertTriangle className="w-3 h-3" aria-hidden="true" />;
  if (tono === 'success') return <CheckCircle2 className="w-3 h-3" aria-hidden="true" />;
  if (tono === 'info') return <Info className="w-3 h-3" aria-hidden="true" />;
  return undefined;
}

function compactarColumnas(
  visibles: McpStructuredColumn[],
): {
  columnasFinales: McpStructuredColumn[];
  secundariasPorColumna: Map<string, McpStructuredColumn[]>;
} {
  const secundariasPorColumna = new Map<string, McpStructuredColumn[]>();
  if (visibles.length <= MAX_COLUMNAS_TABLA) {
    return { columnasFinales: visibles, secundariasPorColumna };
  }

  const restante = [...visibles];
  const colPrincipal =
    restante.find((c) =>
      ['nombre', 'nombreProducto', 'nombreSucursal', 'productoNombre', 'empleado'].includes(
        c.key,
      ),
    ) ??
    restante.find((c) => c.format === 'texto' || !c.format) ??
    restante[0];

  const agregarSecundaria = (col: McpStructuredColumn) => {
    const lista = secundariasPorColumna.get(colPrincipal.key) ?? [];
    lista.push(col);
    secundariasPorColumna.set(colPrincipal.key, lista);
  };

  // 1. Plegar columna de código/SKU debajo del nombre principal
  const idxCodigo = restante.findIndex(
    (c) => c.key !== colPrincipal.key && c.format === 'codigo',
  );
  if (idxCodigo !== -1 && restante.length > MAX_COLUMNAS_TABLA) {
    const [colCodigo] = restante.splice(idxCodigo, 1);
    agregarSecundaria(colCodigo);
  }

  // 2. Si aún excede 5 columnas, plegar columnas textuales adicionales como segunda línea
  while (restante.length > MAX_COLUMNAS_TABLA) {
    let idxExtra = -1;
    for (let i = restante.length - 1; i >= 0; i--) {
      const c = restante[i];
      if (c.key !== colPrincipal.key && (c.format === 'texto' || !c.format)) {
        idxExtra = i;
        break;
      }
    }
    if (idxExtra === -1) break;
    const [colExtra] = restante.splice(idxExtra, 1);
    agregarSecundaria(colExtra);
  }

  return {
    columnasFinales: restante.slice(0, MAX_COLUMNAS_TABLA),
    secundariasPorColumna,
  };
}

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
    () => compactarColumnas(columnasVisibles),
    [columnasVisibles],
  );

  const filasVisibles = useMemo(() => filas.slice(0, MAX_FILAS_TABLA), [filas]);

  const dataTableColumns = useMemo<DataTableColumn<Record<string, unknown>>[]>(() => {
    const cols: DataTableColumn<Record<string, unknown>>[] = [];

    if (esRanking && !columnasFinales.some((c) => c.key === 'posicion')) {
      cols.push({
        key: '__posicion',
        header: '#',
        align: 'center',
        className: 'w-10 tabular-nums text-text-muted',
        render: (row) => {
          const idx = filasVisibles.indexOf(row);
          return idx >= 0 ? idx + 1 : '—';
        },
      });
    }

    for (const col of columnasFinales) {
      const esNumerica =
        col.format === 'numero' ||
        col.format === 'moneda' ||
        col.format === 'porcentaje' ||
        col.format === 'fecha';
      const secundarias = secundariasPorColumna.get(col.key) ?? [];

      cols.push({
        key: col.key,
        header: col.label,
        align: col.align ?? (esNumerica ? 'right' : 'left'),
        className: esNumerica ? 'tabular-nums font-medium whitespace-nowrap' : '',
        render: (fila) => {
          const rawVal = fila[col.key];
          if (col.format === 'estado') {
            const tono = obtenerTonoEstado(rawVal);
            return (
              <Insignia
                variante={tono}
                icono={iconoParaEstado(tono)}
                tamano="sm"
              >
                {formatearValorEstructurado(rawVal)}
              </Insignia>
            );
          }

          const textoPrincipal = formatearValorEstructurado(rawVal, col.format);
          if (secundarias.length === 0) {
            return (
              <span className={col.format === 'codigo' ? 'font-mono text-xs' : undefined}>
                {textoPrincipal}
              </span>
            );
          }

          return (
            <div className="min-w-0">
              <div className="text-text font-medium truncate">{textoPrincipal}</div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                {secundarias.map((sec) => {
                  const valSec = formatearValorEstructurado(fila[sec.key], sec.format);
                  if (valSec === '—') return null;
                  return (
                    <span
                      key={sec.key}
                      className={
                        sec.format === 'codigo'
                          ? 'font-mono text-xs text-text-muted'
                          : 'text-xs text-text-muted'
                      }
                    >
                      {valSec}
                    </span>
                  );
                })}
              </div>
            </div>
          );
        },
      });
    }

    return cols.slice(0, MAX_COLUMNAS_TABLA);
  }, [columnasFinales, esRanking, filasVisibles, secundariasPorColumna]);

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
            row.id ?? row.productoId ?? row.sku ?? row.documento ?? `${row.sucursalId ?? 'fila'}-${idx}`,
          );
        }}
      />

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">{filtrosPie}</div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            type="button"
            onClick={() => void manejarCopiarCsv()}
            className="superficie-control rounded-xl px-3 py-1.5 text-xs font-medium text-text inline-flex items-center gap-1.5 hover:border-brand-500/45 cursor-pointer"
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
