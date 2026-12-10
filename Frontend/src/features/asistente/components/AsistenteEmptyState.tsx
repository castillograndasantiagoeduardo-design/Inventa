'use client';

import React from 'react';
import { Bot } from 'lucide-react';
import { EmptyState, Spinner } from '@/components/ui';
import type { AsistenteChipConfig } from '../data/chips.config';

interface AsistenteEmptyStateProps {
  chipsDestacados: AsistenteChipConfig[];
  cargando: boolean;
  chipEjecutandoId: string | null;
  onEjecutarChip?: (chip: AsistenteChipConfig) => Promise<void>;
}

export function AsistenteEmptyState({
  chipsDestacados,
  cargando,
  chipEjecutandoId,
  onEjecutarChip,
}: AsistenteEmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center min-h-full gap-5">
      <EmptyState
        icon={<Bot className="w-10 h-10" />}
        title="Inicia una consulta operativa"
        description="Usa las consultas rápidas de la derecha o escribe una pregunta"
        className="py-4"
      />

      {chipsDestacados.length > 0 && onEjecutarChip && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 w-full max-w-2xl">
          {chipsDestacados.map((chip) => {
            const ejecutandoEste = cargando && chipEjecutandoId === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                disabled={cargando}
                onClick={() => void onEjecutarChip(chip)}
                className="superficie-control rounded-xl px-3.5 py-2.5 min-h-[40px] text-left text-[13px] font-normal text-text flex items-center justify-between gap-2 hover:border-brand-500/50 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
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
            );
          })}
        </div>
      )}
    </div>
  );
}
