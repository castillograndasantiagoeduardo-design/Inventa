'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import {
  RANGOS_SEGMENTADOS_PANEL,
  type RangoRapidoId,
} from '../data/chips.config';
import type { UseAsistenteFiltrosResult } from '../hooks/useAsistenteFiltros';

interface AsistenteQuickPanelFiltrosProps {
  filtros: UseAsistenteFiltrosResult;
}

const CLASE_RANGO_ACTIVO =
  'bg-brand-600/15 dark:bg-brand-500/18 border border-brand-600/30 dark:border-brand-400/40 text-brand-700 dark:text-slate-100 font-semibold';
const CLASE_RANGO_INACTIVO =
  'border border-transparent text-text-muted hover:text-text font-medium';

export function AsistenteQuickPanelFiltros({
  filtros,
}: AsistenteQuickPanelFiltrosProps) {
  const [popoverAbierto, setPopoverAbierto] = useState(false);
  const popoverContenedorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!popoverAbierto) return;

    const manejarClickFuera = (e: MouseEvent) => {
      if (
        popoverContenedorRef.current &&
        !popoverContenedorRef.current.contains(e.target as Node)
      ) {
        setPopoverAbierto(false);
      }
    };

    const manejarEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPopoverAbierto(false);
      }
    };

    document.addEventListener('mousedown', manejarClickFuera);
    document.addEventListener('keydown', manejarEscape);
    return () => {
      document.removeEventListener('mousedown', manejarClickFuera);
      document.removeEventListener('keydown', manejarEscape);
    };
  }, [popoverAbierto]);

  const seleccionarRango = (id: RangoRapidoId) => {
    filtros.setRangoId(id);
    setPopoverAbierto(false);
  };

  return (
    <div className="space-y-3 pb-3.5 border-b border-border">
      {filtros.puedeFiltrarSucursal && (
        <div className="space-y-1.5">
          <label
            htmlFor="asistente-filtro-sucursal"
            className="block text-[11px] uppercase tracking-wider font-medium text-text-muted"
          >
            Sucursal
          </label>
          <div className="relative">
            <select
              id="asistente-filtro-sucursal"
              value={filtros.sucursalId}
              onChange={(e) => filtros.setSucursalId(e.target.value)}
              disabled={filtros.cargandoSucursales}
              className="w-full appearance-none rounded-xl superficie-control px-3 py-2 pr-8 text-xs font-sans text-text focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 cursor-pointer"
            >
              <option value="">Todas las sedes</option>
              {filtros.sucursales.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.nombre}
                </option>
              ))}
            </select>
            <ChevronDown
              className="w-3.5 h-3.5 text-text-muted pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </div>
      )}

      <div className="space-y-1.5 relative" ref={popoverContenedorRef}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] uppercase tracking-wider font-medium text-text-muted">
            Rango
          </span>
          {filtros.rangoId === 'personalizado' && (
            <span className="text-[11px] font-medium text-brand-600 dark:text-brand-300 tabular-nums">
              {filtros.etiquetaRangoCorto}
            </span>
          )}
        </div>

        <div className="superficie-control rounded-xl p-1 flex items-center gap-1">
          {RANGOS_SEGMENTADOS_PANEL.map((r) => {
            const activo = filtros.rangoId === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => seleccionarRango(r.id)}
                className={`pointer-coarse:min-h-11 flex-1 min-h-[32px] px-2 py-1 rounded-lg text-xs tabular-nums transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                  activo ? CLASE_RANGO_ACTIVO : CLASE_RANGO_INACTIVO
                }`}
              >
                {r.label}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              filtros.setRangoId('personalizado');
              setPopoverAbierto((prev) => !prev);
            }}
            aria-expanded={popoverAbierto}
            aria-haspopup="dialog"
            title="Rango personalizado"
            aria-label="Rango personalizado"
            className={`pointer-coarse:min-h-11 min-h-[32px] px-2 py-1 rounded-lg text-xs inline-flex items-center justify-center gap-1 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
              filtros.rangoId === 'personalizado'
                ? CLASE_RANGO_ACTIVO
                : CLASE_RANGO_INACTIVO
            }`}
          >
            <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {popoverAbierto && (
          <div
            role="dialog"
            aria-label="Seleccionar rango personalizado"
            className="vidrio-popover absolute right-0 top-full mt-2 w-full z-40 p-3.5 space-y-3"
          >
            <p className="text-xs font-medium text-text">Rango personalizado</p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="asistente-rango-desde"
                  className="block text-[11px] font-medium text-text-muted"
                >
                  Desde
                </label>
                <input
                  id="asistente-rango-desde"
                  type="date"
                  value={filtros.fechaInicio}
                  max={filtros.fechaFin || undefined}
                  onChange={(e) => filtros.setFechaInicio(e.target.value)}
                  className="w-full rounded-lg superficie-control px-2 py-1.5 text-xs text-text tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="asistente-rango-hasta"
                  className="block text-[11px] font-medium text-text-muted"
                >
                  Hasta
                </label>
                <input
                  id="asistente-rango-hasta"
                  type="date"
                  value={filtros.fechaFin}
                  min={filtros.fechaInicio || undefined}
                  onChange={(e) => filtros.setFechaFin(e.target.value)}
                  className="w-full rounded-lg superficie-control px-2 py-1.5 text-xs text-text tabular-nums focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
                />
              </div>
            </div>
            {!filtros.rangoPersonalizadoValido && (
              <p className="text-[11px] text-red-700 dark:text-red-300">
                La fecha inicial no puede superar la final.
              </p>
            )}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setPopoverAbierto(false)}
                disabled={!filtros.rangoPersonalizadoValido}
                className="superficie-control rounded-lg px-3 py-1.5 text-xs font-medium text-text hover:border-brand-500/45 disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
              >
                Aplicar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
