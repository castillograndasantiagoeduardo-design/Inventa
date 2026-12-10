'use client';

/**
 * PosDrawerShell.tsx — Contenedor lateral derecho con Glassmorphism Ejecutivo (.vidrio-fuerte)
 * para paneles deslizables en la terminal POS.
 */

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export interface PosDrawerShellProps {
  isOpen: boolean;
  onClose: () => void;
  titulo: string;
  subtitulo?: string;
  iconeSlot?: React.ReactNode;
  headerRight?: React.ReactNode;
  maxWidthClass?: string;
  bloqueado?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function PosDrawerShell({
  isOpen,
  onClose,
  titulo,
  subtitulo,
  iconeSlot,
  headerRight,
  maxWidthClass = 'max-w-md',
  bloqueado = false,
  footer,
  children,
}: PosDrawerShellProps) {
  const titleId = useId();
  const subtitleId = useId();
  const onCloseRef = useRef(onClose);
  const bloqueadoRef = useRef(bloqueado);

  useEffect(() => {
    onCloseRef.current = onClose;
    bloqueadoRef.current = bloqueado;
  });

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !bloqueadoRef.current) {
        e.stopPropagation();
        onCloseRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
      onClick={() => {
        if (!bloqueado) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={subtitulo ? subtitleId : undefined}
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} h-full pt-[env(safe-area-inset-top)] vidrio-fuerte border-l border-border shadow-2xl text-text flex flex-col select-none`}
      >
        {/* Cabecera */}
        <header className="px-4 sm:px-5 py-4 border-b border-border flex items-start justify-between gap-x-3 gap-y-3 flex-wrap sm:flex-nowrap shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1 sm:flex-initial">
            {iconeSlot && (
              <div className="w-10 h-10 rounded-xl bg-brand-500/15 border border-brand-500/30 text-brand-600 dark:text-brand-300 flex items-center justify-center shrink-0">
                {iconeSlot}
              </div>
            )}
            <div className="min-w-0">
              <h3 id={titleId} className="font-titulos text-lg font-semibold text-text truncate">
                {titulo}
              </h3>
              {subtitulo && (
                <p id={subtitleId} className="text-xs text-text-muted mt-0.5 leading-snug">
                  {subtitulo}
                </p>
              )}
            </div>
          </div>

          <div className="contents sm:flex items-center gap-2 shrink-0">
            {headerRight && (
              <div className="order-last basis-full sm:order-none sm:basis-auto">{headerRight}</div>
            )}
            <button
              type="button"
              onClick={onClose}
              disabled={bloqueado}
              aria-label="Cerrar panel"
              className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 shrink-0 rounded-lg superficie-control text-text-muted hover:text-text flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Cuerpo scrollable */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 custom-scrollbar">{children}</div>

        {/* Pie opcional */}
        {footer && (
          <footer className="px-4 sm:px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-border flex items-center justify-between gap-2 shrink-0">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
