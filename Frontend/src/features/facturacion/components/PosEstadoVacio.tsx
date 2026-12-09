'use client';

/**
 * PosEstadoVacio.tsx — Bloque de estado vacío o sin resultados con tokens del sistema para el POS.
 */

import React from 'react';

export interface PosEstadoVacioProps {
  icono: React.ReactNode;
  titulo: string;
  descripcion?: string;
  accion?: React.ReactNode;
  className?: string;
}

export function PosEstadoVacio({
  icono,
  titulo,
  descripcion,
  accion,
  className = '',
}: PosEstadoVacioProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-8 px-4 ${className}`}
    >
      <div className="w-11 h-11 rounded-2xl superficie-control flex items-center justify-center text-text-muted mb-3">
        {icono}
      </div>
      <p className="text-xs font-semibold text-text">{titulo}</p>
      {descripcion && (
        <p className="text-[11px] text-text-muted mt-1 max-w-xs leading-relaxed">{descripcion}</p>
      )}
      {accion && <div className="mt-3.5">{accion}</div>}
    </div>
  );
}
