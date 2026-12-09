import React from 'react';
import type { McpStructuredColumn } from '@inventa/contracts';
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  XCircle,
} from 'lucide-react';
import type { DataTableColumn } from '@/components/ui/DataTable';
import { Insignia } from '@/features/admin-sucursal/components/Insignia';
import { formatearValorEstructurado, obtenerTonoEstado } from './formatters';

export const MAX_COLUMNAS_TABLA = 5;

function iconoParaEstado(tono: ReturnType<typeof obtenerTonoEstado>) {
  if (tono === 'danger') return <XCircle className="w-3 h-3" aria-hidden="true" />;
  if (tono === 'warning') return <AlertTriangle className="w-3 h-3" aria-hidden="true" />;
  if (tono === 'success') return <CheckCircle2 className="w-3 h-3" aria-hidden="true" />;
  if (tono === 'info') return <Info className="w-3 h-3" aria-hidden="true" />;
  return undefined;
}

export function compactarColumnasTabla(
  visibles: McpStructuredColumn[],
  maxColumnas = MAX_COLUMNAS_TABLA,
): {
  columnasFinales: McpStructuredColumn[];
  secundariasPorColumna: Map<string, McpStructuredColumn[]>;
} {
  const secundariasPorColumna = new Map<string, McpStructuredColumn[]>();
  if (visibles.length <= maxColumnas) {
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

  const idxCodigo = restante.findIndex(
    (c) => c.key !== colPrincipal.key && c.format === 'codigo',
  );
  if (idxCodigo !== -1 && restante.length > maxColumnas) {
    const [colCodigo] = restante.splice(idxCodigo, 1);
    agregarSecundaria(colCodigo);
  }

  while (restante.length > maxColumnas) {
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
    columnasFinales: restante.slice(0, maxColumnas),
    secundariasPorColumna,
  };
}

export function construirColumnasDataTable(
  columnasFinales: McpStructuredColumn[],
  secundariasPorColumna: Map<string, McpStructuredColumn[]>,
  filasVisibles: Array<Record<string, unknown>>,
  esRanking = false,
): DataTableColumn<Record<string, unknown>>[] {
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

  return cols;
}
