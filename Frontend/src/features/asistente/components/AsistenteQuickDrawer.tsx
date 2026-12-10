'use client';

import React, { useEffect, useRef } from 'react';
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
  const cerrarBtnRef = useRef<HTMLButtonElement | null>(null);
  const onCerrarRef = useRef(onCerrar);
  onCerrarRef.current = onCerrar;

  useEffect(() => {
    if (!abierto) return;
    const previoFoco = document.activeElement as HTMLElement | null;
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cerrarBtnRef.current?.focus();

    const manejarEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrarRef.current();
    };
    document.addEventListener('keydown', manejarEscape);
    return () => {
      document.removeEventListener('keydown', manejarEscape);
      document.body.style.overflow = overflowPrevio;
      previoFoco?.focus();
    };
  }, [abierto]);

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
            ref={cerrarBtnRef}
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar panel de consultas rápidas"
            className="superficie-control rounded-xl p-2 text-text-muted hover:text-text cursor-pointer inline-flex items-center justify-center pointer-coarse:min-h-11 pointer-coarse:min-w-11 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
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
