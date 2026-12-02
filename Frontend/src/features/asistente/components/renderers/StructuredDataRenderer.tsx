'use client';

import React from 'react';
import { PERMISSIONS, type McpStructuredData } from '@inventa/contracts';
import { Badge, Button3D, EmptyState } from '@/components/ui';
import { usePermissions } from '@/features/autenticacion';
import { StructuredTableRenderer } from './StructuredTableRenderer';
import { StructuredMetricsRenderer } from './StructuredMetricsRenderer';
import { StructuredComparisonRenderer } from './StructuredComparisonRenderer';

export interface CandidatoAmbiguedadItem {
  id: string | number;
  nombre: string;
  codigo?: string;
}

interface StructuredDataRendererProps {
  data: McpStructuredData;
  onSeleccionarCandidato?: (candidato: CandidatoAmbiguedadItem) => void;
}

export function StructuredDataRenderer({
  data,
  onSeleccionarCandidato,
}: StructuredDataRendererProps) {
  const { tienePermiso } = usePermissions();
  const puedeVerFinanzas = tienePermiso(PERMISSIONS.MCP_HERRAMIENTAS_FINANCIERAS);

  const candidatos = data.metadatos?.candidatosAmbiguedad ?? [];
  const sucursal = data.metadatos?.sucursalResuelta;
  const rango = data.metadatos?.rango;
  const totalRegistros = data.metadatos?.totalRegistros;

  return (
    <div className="mt-3 rounded-xl border border-border bg-slate-900/3 dark:bg-white/3 p-3.5 space-y-3">
      {(data.titulo || sucursal || rango || totalRegistros !== undefined) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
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

          <div className="flex flex-wrap items-center gap-1.5">
            {sucursal && (
              <Badge tone="info">{sucursal.nombre}</Badge>
            )}
            {rango?.etiqueta && (
              <Badge tone="neutral">
                <span className="tabular-nums">{rango.etiqueta}</span>
              </Badge>
            )}
            {totalRegistros !== undefined && (
              <Badge tone="neutral">
                <span className="tabular-nums">{totalRegistros} reg.</span>
              </Badge>
            )}
          </div>
        </div>
      )}

      {/* Opciones clicables ante ambigüedad de sucursal o producto */}
      {candidatos.length > 0 && onSeleccionarCandidato && (
        <div className="flex flex-wrap gap-2 pt-1">
          {candidatos.map((cand) => (
            <Button3D
              key={`${cand.id}-${cand.nombre}`}
              type="button"
              size="panel-sm"
              variant="navy"
              onClick={() => onSeleccionarCandidato(cand)}
            >
              <span>{cand.nombre}</span>
              {cand.codigo && (
                <span className="font-mono text-[10px] opacity-80">
                  ({cand.codigo})
                </span>
              )}
            </Button3D>
          ))}
        </div>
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

      {(data.tipo === 'tabla' || data.tipo === 'ranking') && (
        <StructuredTableRenderer
          columnas={data.columnas ?? []}
          filas={data.filas ?? []}
          puedeVerFinanzas={puedeVerFinanzas}
          esRanking={data.tipo === 'ranking'}
        />
      )}

      {data.tipo === 'lista' &&
        candidatos.length === 0 &&
        ((data.filas?.length ?? 0) > 0 && (data.columnas?.length ?? 0) > 0 ? (
          <StructuredTableRenderer
            columnas={data.columnas ?? []}
            filas={data.filas ?? []}
            puedeVerFinanzas={puedeVerFinanzas}
          />
        ) : (data.filas?.length ?? 0) === 0 ? (
          <EmptyState
            title="Sin elementos"
            description="No se encontraron resultados para esta consulta."
            className="py-5"
          />
        ) : null)}
    </div>
  );
}
