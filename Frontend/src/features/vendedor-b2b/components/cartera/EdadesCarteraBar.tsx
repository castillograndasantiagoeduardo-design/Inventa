'use client';

/**
 * EdadesCarteraBar.tsx — Clasificación de la cartera por edades (Aging):
 * Al día · 1-30 · 31-60 · 61-90 · +90 días de mora.
 * La tasa de usura que se muestra sale de la configuración vigente del backend (1,5 × IBC).
 */

import React from 'react';
import { Tarjeta } from '@/components/Tarjeta';
import { Insignia } from '@/components/Insignia';
import { formatCOP } from '@/lib/format/moneda';
import type { EdadesCarteraResumenDto } from '../../types';
import { useConfiguracionFiscalB2B } from '../../hooks/useConfiguracionFiscalB2B';

export interface EdadesCarteraBarProps {
  edades?: EdadesCarteraResumenDto | null;
  interesesMoraTotales?: number;
}

export function EdadesCarteraBar({ edades, interesesMoraTotales = 0 }: EdadesCarteraBarProps) {
  const configuracion = useConfiguracionFiscalB2B();
  if (!edades) return null;

  const ibc = configuracion?.parametros.ibcEaPct;
  const textoUsura =
    ibc !== undefined
      ? `Tope de usura 1,5 × IBC (${(ibc * 1.5).toFixed(2)}% E.A. con IBC ${ibc}%)`
      : 'Tope de usura 1,5 × IBC vigente';

  const tramos = [
    { key: 'al_dia', label: 'Al día', valor: edades.alDia, color: 'text-green-500 border-green-500/30 bg-green-500/8' },
    { key: '1_30', label: '1 - 30 días de mora', valor: edades.de1a30, color: 'text-amber-500 border-amber-500/30 bg-amber-500/8' },
    { key: '31_60', label: '31 - 60 días de mora', valor: edades.de31a60, color: 'text-orange-500 border-orange-500/35 bg-orange-500/10' },
    { key: '61_90', label: '61 - 90 días de mora', valor: edades.de61a90, color: 'text-red-500 border-red-500/35 bg-red-500/10' },
    { key: 'mas_90', label: '+90 días (cobro jurídico)', valor: edades.mas90, color: 'text-rose-500 border-rose-500/40 bg-rose-500/12' },
  ];

  return (
    <Tarjeta
      titulo="Cartera por edades y liquidación de mora"
      subtitulo={`Interés de mora solo sobre el capital (sin IVA ni interés sobre interés, por política de la empresa) · ${textoUsura}`}
      accion={
        interesesMoraTotales > 0 ? (
          <Insignia variante="danger" conPunto>
            Interés de mora causado: {formatCOP(interesesMoraTotales)}
          </Insignia>
        ) : (
          <Insignia variante="success" conPunto>
            Sin intereses de mora
          </Insignia>
        )
      }
    >
      <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5 text-xs">
        {tramos.map((t) => (
          <div key={t.key} className={`p-3 rounded-xl border ${t.color}`}>
            <span className="text-[11px] font-medium block opacity-90">{t.label}</span>
            <strong className="mt-1 block text-sm sm:text-base font-titulos font-semibold tabular-nums">
              {formatCOP(t.valor)}
            </strong>
          </div>
        ))}
      </div>
    </Tarjeta>
  );
}
