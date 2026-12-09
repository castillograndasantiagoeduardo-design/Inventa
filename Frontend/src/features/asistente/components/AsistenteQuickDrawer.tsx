'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { AsistenteChipConfig } from '../data/chips.config';
import type {
  ExtrasEjecucionChip,
  UseAsistenteFiltrosResult,
} from '../hooks/useAsistenteFiltros';
import { AsistenteQuickChipsBar } from './AsistenteQuickChipsBar';

interface AsistenteQuickDrawerProps {
  abierto: boolean;
  onCerrar: () => void;
  cargando: boolean;
  chipEjecutandoId?: string | null;
  modoSucursalUnica?: boolean;
  filtros: UseAsistenteFiltrosResult;
  onEjecutarChip: (
    chip: AsistenteChipConfig,
    extras?: ExtrasEjecucionChip,
  ) => Promise<void>;
}

export function AsistenteQuickDrawer({
  abierto,
  onCerrar,
  cargando,
  chipEjecutandoId,
  modoSucursalUnica,
  filtros,
  onEjecutarChip,
}: AsistenteQuickDrawerProps) {
  useEffect(() => {
    if (!abierto) return;
    const manejarEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    document.addEventListener('keydown', manejarEscape);
    return () => document.removeEventListener('keydown', manejarEscape);
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  const ejecutarYCerrar = async (
    chip: AsistenteChipConfig,
    extras?: ExtrasEjecucionChip,
  ) => {
    onCerrar();
    await onEjecutarChip(chip, extras);
  };

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden flex justify-end bg-black/50 backdrop-blur-[2px]"
      onClick={onCerrar}
      role="dialog"
      aria-modal="true"
      aria-label="Consultas rápidas"
    >
      <div
        className="vidrio-popover relative w-full max-w-sm h-full rounded-none rounded-l-2xl p-3 flex flex-col gap-2 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar panel de consultas rápidas"
            className="superficie-control rounded-xl p-2 text-text-muted hover:text-text cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AsistenteQuickChipsBar
          cargando={cargando}
          chipEjecutandoId={chipEjecutandoId}
          modoSucursalUnica={modoSucursalUnica}
          filtros={filtros}
          onEjecutarChip={ejecutarYCerrar}
          className="flex-1 min-h-0"
        />
      </div>
    </div>
  );
}
