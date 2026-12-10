'use client';

/**
 * PosShortcutsBar.tsx — Barra inferior de atajos de teclado para operación rápida de cajero.
 */

import React from 'react';

interface ShortcutItem {
  tecla: string;
  accion: string;
  onClick?: () => void;
}

interface PosShortcutsBarProps {
  onFocusBusqueda: () => void;
  onAbrirCobro: () => void;
  onAbrirHistorial: () => void;
  onAbrirAlerta: () => void;
  onLimpiarOrden: () => void;
}

export function PosShortcutsBar({
  onFocusBusqueda,
  onAbrirCobro,
  onAbrirHistorial,
  onAbrirAlerta,
  onLimpiarOrden,
}: PosShortcutsBarProps) {
  const atajos: ShortcutItem[] = [
    { tecla: 'F2', accion: 'Buscar / Escanear', onClick: onFocusBusqueda },
    { tecla: 'F4', accion: 'Cobrar Orden', onClick: onAbrirCobro },
    { tecla: 'F8', accion: 'Facturas Emitidas', onClick: onAbrirHistorial },
    { tecla: 'F9', accion: 'Alertar Admin', onClick: onAbrirAlerta },
    { tecla: 'ESC', accion: 'Limpiar / Cerrar', onClick: onLimpiarOrden },
  ];

  return (
    <footer className="hidden md:flex pointer-coarse:hidden w-full px-4 py-1.5 vidrio-fuerte border-t border-border flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted select-none">
      <div className="flex flex-wrap items-center gap-3">
        {atajos.map((item) => (
          <button
            key={item.tecla}
            type="button"
            onClick={item.onClick}
            className="flex items-center gap-1.5 hover:text-text transition-colors cursor-pointer"
          >
            <kbd className="px-1.5 py-0.5 rounded superficie-control text-brand-600 dark:text-brand-300 font-mono text-[10px] font-bold">
              {item.tecla}
            </kbd>
            <span>{item.accion}</span>
          </button>
        ))}
      </div>

      <div className="hidden sm:flex items-center gap-2 text-[10px] text-text-muted font-mono">
        <span>INVENTA POS v1.0</span>
        <span>·</span>
        <span className="text-emerald-600 dark:text-emerald-400">● Transaccional Activo</span>
      </div>
    </footer>
  );
}
