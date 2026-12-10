'use client';

/**
 * CajonNavegacion — Cajón móvil (< md) compartido por las barras laterales del panel
 * (Super Admin, Admin de sucursal y Vendedor B2B).
 *
 * Superposición oscura + contenedor `role="dialog"` con foco atrapado, cierre con Escape,
 * bloqueo de scroll del fondo, safe-areas de iOS y cierre automático al pasar a ≥ 768px.
 */

import React from 'react';
import { useCajonAccesible } from '@/hooks/useCajonAccesible';

interface CajonNavegacionProps {
  abierto: boolean;
  onCerrar: () => void;
  etiqueta?: string;
  children: React.ReactNode;
}

export function CajonNavegacion({
  abierto,
  onCerrar,
  etiqueta = 'Menú de navegación',
  children,
}: CajonNavegacionProps) {
  const ref = useCajonAccesible<HTMLDivElement>(abierto, onCerrar, {
    cerrarSiCoincide: '(min-width: 768px)',
  });

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-50 md:hidden flex px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        aria-hidden="true"
        onClick={onCerrar}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={etiqueta}
        tabIndex={-1}
        className="relative z-10 h-full max-w-[calc(100vw-2rem)] outline-none"
      >
        {children}
      </div>
    </div>
  );
}
