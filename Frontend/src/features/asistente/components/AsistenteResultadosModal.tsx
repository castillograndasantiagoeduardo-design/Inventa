'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { PERMISSIONS, type McpStructuredData } from '@inventa/contracts';
import { Check, Copy } from 'lucide-react';
import { Modal } from '@/components/ui';
import { DataTable } from '@/components/ui/DataTable';
import { usePermissions } from '@/features/autenticacion';
import { copiarCsvPortapapeles } from '../utils/csv';
import { construirColumnasDataTable } from './renderers/table-columns.helper';

interface AsistenteResultadosModalProps {
  data: McpStructuredData | null;
  onCerrar: () => void;
}

const FILAS_POR_PAGINA = 15;

export function AsistenteResultadosModal({
  data,
  onCerrar,
}: AsistenteResultadosModalProps) {
  const { tienePermiso } = usePermissions();
  const puedeVerFinanzas = tienePermiso(PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS);

  const [pagina, setPagina] = useState(1);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    setPagina(1);
    setCopiado(false);
  }, [data]);

  const columnas = data?.columnas ?? [];
  const filas = data?.filas ?? [];

  const columnasVisibles = useMemo(
    () => columnas.filter((col) => !col.esFinanciero || puedeVerFinanzas),
    [columnas, puedeVerFinanzas],
  );

  const totalPaginas = Math.max(1, Math.ceil(filas.length / FILAS_POR_PAGINA));
  const paginaSegura = Math.min(pagina, totalPaginas);

  const filasPagina = useMemo(() => {
    const inicio = (paginaSegura - 1) * FILAS_POR_PAGINA;
    return filas.slice(inicio, inicio + FILAS_POR_PAGINA);
  }, [filas, paginaSegura]);

  const dataTableColumns = useMemo(
    () =>
      construirColumnasDataTable(
        columnasVisibles,
        new Map(),
        filasPagina,
        data?.tipo === 'ranking',
      ),
    [columnasVisibles, filasPagina, data?.tipo],
  );

  const manejarCopiarCsv = async () => {
    if (!data) return;
    try {
      await copiarCsvPortapapeles(columnas, filas, puedeVerFinanzas);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      // Silencioso si el portapapeles no está disponible
    }
  };

  return (
    <Modal
      open={Boolean(data)}
      onClose={onCerrar}
      size="xl"
      title={data?.titulo || 'Detalle completo de resultados'}
      description={data?.resumen}
      footer={
        <>
          <button
            type="button"
            onClick={() => void manejarCopiarCsv()}
            disabled={filas.length === 0}
            className="superficie-control rounded-xl px-3.5 py-2 text-xs font-medium text-text inline-flex items-center gap-1.5 hover:border-brand-500/45 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
          >
            {copiado ? (
              <Check className="w-3.5 h-3.5 text-green-700 dark:text-green-300" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{copiado ? 'CSV copiado' : 'Copiar CSV'}</span>
          </button>

          <button
            type="button"
            onClick={onCerrar}
            className="superficie-control rounded-xl px-4 py-2 text-xs font-medium text-text hover:border-brand-500/45 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
          >
            Cerrar
          </button>
        </>
      }
    >
      {data && (
        <DataTable
          compacta
          columns={dataTableColumns}
          rows={filasPagina}
          page={paginaSegura}
          totalPages={totalPaginas}
          total={filas.length}
          onPageChange={setPagina}
          rowKey={(row) => {
            const idx = filasPagina.indexOf(row);
            return String(
              row.id ??
                row.productoId ??
                row.sku ??
                row.documento ??
                `${row.sucursalId ?? 'fila'}-${(paginaSegura - 1) * FILAS_POR_PAGINA + idx}`,
            );
          }}
        />
      )}
    </Modal>
  );
}
