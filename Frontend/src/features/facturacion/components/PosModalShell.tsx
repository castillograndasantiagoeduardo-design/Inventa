'use client';

/**
 * PosModalShell.tsx — Contenedor base accesible con Glassmorphism Ejecutivo (.vidrio-fuerte)
 * para todos los diálogos modales del Punto de Venta (POS).
 */

import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export interface PosModalShellProps {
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

export function PosModalShell({
  isOpen,
  onClose,
  titulo,
  subtitulo,
  iconeSlot,
  headerRight,
  maxWidthClass = 'max-w-lg',
  bloqueado = false,
  footer,
  children,
}: PosModalShellProps) {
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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200"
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
        className={`w-full ${maxWidthClass} vidrio-fuerte rounded-t-2xl rounded-b-none sm:rounded-2xl border border-border shadow-2xl text-text flex flex-col max-h-[92dvh] sm:max-h-[90dvh] overflow-hidden select-none`}
      >
        {/* Cabecera */}
        <header className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-x-3 gap-y-3 px-4 sm:px-5 py-4 border-b border-border shrink-0">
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
              aria-label="Cerrar ventana"
              className="w-8 h-8 pointer-coarse:w-11 pointer-coarse:h-11 shrink-0 rounded-lg superficie-control text-text-muted hover:text-text flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Cuerpo scrollable */}
        <div className="p-4 sm:p-5 overflow-y-auto overscroll-contain custom-scrollbar flex-1">{children}</div>

        {/* Pie opcional */}
        {footer && (
          <footer className="px-4 sm:px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-border flex items-center justify-end gap-2.5 shrink-0">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
