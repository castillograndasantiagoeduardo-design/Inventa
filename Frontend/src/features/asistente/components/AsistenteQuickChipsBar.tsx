'use client';

import React, { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { Spinner } from '@/components/ui';
import { Tarjeta } from '@/features/admin-sucursal/components/Tarjeta';
import {
  CHIPS_ASISTENTE_CATALOGO,
  CHIPS_CATEGORIAS,
  type AsistenteChipConfig,
  type ChipCategoria,
} from '../data/chips.config';
import type {
  ExtrasEjecucionChip,
  UseAsistenteFiltrosResult,
} from '../hooks/useAsistenteFiltros';
import { AsistenteQuickPanelFiltros } from './AsistenteQuickPanelFiltros';
import { AsistenteChipPopover } from './AsistenteChipPopover';

interface AsistenteQuickChipsBarProps {
  cargando: boolean;
  chipEjecutandoId?: string | null;
  modoSucursalUnica?: boolean;
  filtros: UseAsistenteFiltrosResult;
  onEjecutarChip: (
    chip: AsistenteChipConfig,
    extras?: ExtrasEjecucionChip,
  ) => Promise<void>;
  className?: string;
}

function requierePopoverExtra(chip: AsistenteChipConfig): boolean {
  const params = chip.parametrosRequeridos ?? [];
  return (
    params.includes('producto') ||
    params.includes('dias_sin_movimiento') ||
    params.includes('sucursal_comparar')
  );
}

export function AsistenteQuickChipsBar({
  cargando,
  chipEjecutandoId = null,
  modoSucursalUnica = false,
  filtros,
  onEjecutarChip,
  className = '',
}: AsistenteQuickChipsBarProps) {
  const [gruposAbiertos, setGruposAbiertos] = useState<Set<ChipCategoria>>(
    () => new Set<ChipCategoria>(['Ventas']),
  );
  const [chipPopover, setChipPopover] = useState<AsistenteChipConfig | null>(null);

  const grupos = useMemo(() => {
    return CHIPS_CATEGORIAS.map((categoria) => ({
      categoria,
      chips: CHIPS_ASISTENTE_CATALOGO.filter(
        (c) => c.categoria === categoria && (!modoSucursalUnica || !c.esGlobal),
      ),
    })).filter((g) => g.chips.length > 0);
  }, [modoSucursalUnica]);

  const alternarGrupo = (cat: ChipCategoria) => {
    setGruposAbiertos((prev) => {
      const siguiente = new Set(prev);
      if (siguiente.has(cat)) {
        siguiente.delete(cat);
      } else {
        siguiente.add(cat);
      }
      return siguiente;
    });
  };

  const manejarClickChip = async (chip: AsistenteChipConfig) => {
    if (cargando) return;
    if (requierePopoverExtra(chip)) {
      setChipPopover((prev) => (prev?.id === chip.id ? null : chip));
      return;
    }
    setChipPopover(null);
    await onEjecutarChip(chip);
  };

  const manejarConfirmarPopover = async (
    chip: AsistenteChipConfig,
    extras: ExtrasEjecucionChip,
  ) => {
    setChipPopover(null);
    await onEjecutarChip(chip, extras);
  };

  return (
    <Tarjeta
      estatico
      titulo="Consultas rápidas"
      subtitulo="Directas, sin consumir tokens del modelo"
      sinRelleno
      className={className}
    >
      <div className="p-4 space-y-3.5 overflow-y-auto custom-scrollbar flex-1 min-h-0">
        <AsistenteQuickPanelFiltros filtros={filtros} />

        <div className="space-y-2.5">
          {grupos.map(({ categoria, chips }) => {
            const abierto = gruposAbiertos.has(categoria);
            const panelId = `asistente-grupo-${categoria.toLowerCase()}`;

            return (
              <div key={categoria} className="space-y-1.5">
                <button
                  type="button"
                  aria-expanded={abierto}
                  aria-controls={panelId}
                  onClick={() => alternarGrupo(categoria)}
                  className="w-full flex items-center justify-between gap-2 py-1 text-left cursor-pointer rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
                >
                  <span className="text-[11px] uppercase tracking-wider font-medium text-text-muted">
                    {categoria}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-text-muted transition-transform duration-200 ${
                      abierto ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>

                {abierto && (
                  <div id={panelId} className="space-y-1.5">
                    {chips.map((chip) => {
                      const ejecutandoEste = cargando && chipEjecutandoId === chip.id;
                      const esPopoverActivo = chipPopover?.id === chip.id;

                      return (
                        <div key={chip.id} className="space-y-2">
                          <button
                            type="button"
                            disabled={cargando}
                            onClick={() => void manejarClickChip(chip)}
                            className={`pointer-coarse:min-h-11 w-full min-h-[40px] text-left superficie-control rounded-xl px-3 py-2.5 text-[13px] font-sans font-normal text-text flex items-center justify-between gap-2 transition-colors hover:border-brand-500/50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 ${
                              esPopoverActivo ? 'border-brand-500/50' : ''
                            }`}
                          >
                            <span className="leading-snug">{chip.etiqueta}</span>
                            {ejecutandoEste && (
                              <Spinner
                                size={14}
                                label={`Consultando ${chip.etiqueta}`}
                                className="shrink-0"
                              />
                            )}
                          </button>

                          {esPopoverActivo && (
                            <AsistenteChipPopover
                              chip={chipPopover}
                              sucursales={filtros.sucursales}
                              sucursalPreseleccionada={filtros.sucursalId}
                              cargando={cargando}
                              onCerrar={() => setChipPopover(null)}
                              onConfirmar={manejarConfirmarPopover}
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Tarjeta>
  );
}
