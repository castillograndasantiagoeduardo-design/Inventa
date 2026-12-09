'use client';

/**
 * PosCampo.tsx — Envoltorio de etiqueta, ayuda y mensaje de error para campos de formulario POS.
 */

import React from 'react';

export interface PosCampoProps {
  etiqueta: string;
  htmlFor?: string;
  requerido?: boolean;
  ayuda?: string;
  error?: string | null;
  accionDerecha?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export function PosCampo({
  etiqueta,
  htmlFor,
  requerido = false,
  ayuda,
  error,
  accionDerecha,
  children,
  className = '',
}: PosCampoProps) {
  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={htmlFor}
          className="block text-[11px] font-semibold uppercase tracking-wider text-text-muted"
        >
          {etiqueta}
          {requerido && (
            <span className="ml-1 text-brand-600 dark:text-brand-300" aria-hidden="true">
              *
            </span>
          )}
        </label>
        {accionDerecha}
      </div>

      {children}

      {error ? (
        <p className="text-[11px] text-red-600 dark:text-red-300 font-medium">{error}</p>
      ) : ayuda ? (
        <p className="text-[11px] text-text-muted">{ayuda}</p>
      ) : null}
    </div>
  );
}
