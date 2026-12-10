'use client';

import React, { useMemo } from 'react';
import { PERMISSIONS, type McpStructuredData } from '@inventa/contracts';
import { EmptyState } from '@/components/ui';
import { Insignia } from '@/features/admin-sucursal/components/Insignia';
import { usePermissions } from '@/features/autenticacion';
import { formatNumero, formatRangoCorto } from './formatters';
import { StructuredComparisonRenderer } from './StructuredComparisonRenderer';
import { StructuredListRenderer } from './StructuredListRenderer';
import { StructuredMetricsRenderer } from './StructuredMetricsRenderer';
import { StructuredRankingRenderer } from './StructuredRankingRenderer';
import { StructuredTableRenderer } from './StructuredTableRenderer';

export interface CandidatoAmbiguedadItem {
  id: string | number;
  nombre: string;
  codigo?: string;
}

interface StructuredDataRendererProps {
  data: McpStructuredData;
  onSeleccionarCandidato?: (candidato: CandidatoAmbiguedadItem) => void;
  onVerTodasFilas?: (data: McpStructuredData) => void;
}

function formatearOrdenLegible(orden?: string): string | null {
  if (!orden) return null;
  const mapa: Record<string, string> = {
    mejor: 'Mejor rendimiento',
    peor: 'Menor rendimiento',
    mayor_venta: 'Mayor venta',
    mas_vendidos: 'Más vendidos',
    menos_vendidos: 'Menos vendidos',
    sin_movimiento: 'Sin movimiento',
  };
  return mapa[orden] ?? orden.replace(/_/g, ' ');
}

export function StructuredDataRenderer({
  data,
  onSeleccionarCandidato,
  onVerTodasFilas,
}: StructuredDataRendererProps) {
  const { tienePermiso } = usePermissions();
  const puedeVerFinanzas = tienePermiso(PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS);

  const candidatos = data.metadatos?.candidatosAmbiguedad ?? [];
  const sucursal = data.metadatos?.sucursalResuelta;
  const rango = data.metadatos?.rango;
  const totalRegistros = data.metadatos?.totalRegistros;
  const ordenLegible = formatearOrdenLegible(data.metadatos?.orden);

  const rangoCorto = useMemo(() => {
    if (!rango) return '';
    return formatRangoCorto(rango.desde, rango.hasta) || rango.etiqueta || '';
  }, [rango]);

  const insigniasPie = (
    <>
      {sucursal && (
        <Insignia variante="info" tamano="sm">
          {sucursal.nombre}
        </Insignia>
      )}
      {rangoCorto && (
        <Insignia variante="info" tamano="sm">
          {rangoCorto}
        </Insignia>
      )}
      {ordenLegible && (
        <Insignia variante="info" tamano="sm">
          {ordenLegible}
        </Insignia>
      )}
      {totalRegistros !== undefined && (
        <Insignia variante="neutral" tamano="sm">
          {formatNumero(totalRegistros)} reg.
        </Insignia>
      )}
    </>
  );

  const tienePie = Boolean(
    sucursal || rangoCorto || ordenLegible || totalRegistros !== undefined,
  );
  const pieGestionadoPorTabla =
    data.tipo === 'tabla' && candidatos.length === 0;

  const abrirModalCompleto = onVerTodasFilas
    ? () => onVerTodasFilas(data)
    : undefined;

  return (
    <div className="superficie-control rounded-xl p-4 space-y-3.5">
      {(data.titulo || data.resumen) && (
        <div>
          {data.titulo && (
            <h4 className="font-titulos font-semibold text-sm text-text tracking-normal">
              {data.titulo}
            </h4>
          )}
          {data.resumen && (
            <p className="text-xs font-normal text-text-muted mt-0.5">
              {data.resumen}
            </p>
          )}
        </div>
      )}

      {candidatos.length > 0 && onSeleccionarCandidato && (
        <div className="space-y-2.5">
          <p className="text-xs font-medium text-text-muted">
            Encontré varias coincidencias
          </p>
          <div className="flex flex-wrap gap-2">
            {candidatos.map((cand) => (
              <button
                key={`${cand.id}-${cand.nombre}`}
                type="button"
                onClick={() => onSeleccionarCandidato(cand)}
                className="superficie-control rounded-xl px-3 py-2 text-xs font-medium text-text inline-flex items-center gap-1.5 hover:border-brand-500/50 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
              >
                <span>{cand.nombre}</span>
                {cand.codigo && (
                  <span className="font-mono text-xs text-text-muted">
                    {cand.codigo}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}

      {data.tipo !== 'metricas' &&
        data.tipo !== 'comparacion' &&
        data.metricas &&
        data.metricas.length > 0 && (
          <StructuredMetricsRenderer
            metricas={data.metricas}
            puedeVerFinanzas={puedeVerFinanzas}
          />
        )}

      {data.tipo === 'metricas' && (
        <StructuredMetricsRenderer
          metricas={data.metricas ?? []}
          puedeVerFinanzas={puedeVerFinanzas}
        />
      )}

      {data.tipo === 'comparacion' && data.comparacion && (
        <StructuredComparisonRenderer
          comparacion={data.comparacion}
          puedeVerFinanzas={puedeVerFinanzas}
        />
      )}

      {data.tipo === 'ranking' && (
        <StructuredRankingRenderer
          columnas={data.columnas ?? []}
          filas={data.filas ?? []}
          puedeVerFinanzas={puedeVerFinanzas}
          orden={data.metadatos?.orden}
          resumenVacio={data.resumen}
          onVerTodas={abrirModalCompleto}
        />
      )}

      {data.tipo === 'tabla' && candidatos.length === 0 && (
        <StructuredTableRenderer
          columnas={data.columnas ?? []}
          filas={data.filas ?? []}
          puedeVerFinanzas={puedeVerFinanzas}
          resumenVacio={data.resumen}
          filtrosPie={tienePie ? insigniasPie : undefined}
          onVerTodas={abrirModalCompleto}
        />
      )}

      {data.tipo === 'lista' && candidatos.length === 0 && (
        <StructuredListRenderer
          columnas={data.columnas}
          filas={data.filas}
          metricas={data.metricas}
          puedeVerFinanzas={puedeVerFinanzas}
          resumenVacio={data.resumen}
        />
      )}

      {!['metricas', 'comparacion', 'ranking', 'tabla', 'lista'].includes(
        data.tipo,
      ) && (
        <EmptyState
          title="Resultado disponible"
          description={data.resumen || 'Consulta completada.'}
          className="py-5"
        />
      )}

      {tienePie && !pieGestionadoPorTabla && (
        <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border">
          {insigniasPie}
        </div>
      )}
    </div>
  );
}
