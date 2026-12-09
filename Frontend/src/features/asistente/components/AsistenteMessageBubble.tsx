'use client';

import React from 'react';
import type {
  ConfirmacionPendienteToolDTO,
  McpStructuredData,
} from '@inventa/contracts';
import { ShieldAlert, Sparkles } from 'lucide-react';
import { Insignia } from '@/features/admin-sucursal/components/Insignia';
import { Button3D } from '@/components/ui';
import { obtenerEtiquetaTool } from '../data/tools.labels';
import type { MensajeAsistenteItem } from '../types/asistente.types';
import { MarkdownBasico } from './MarkdownBasico';
import {
  StructuredDataRenderer,
  type CandidatoAmbiguedadItem,
} from './renderers/StructuredDataRenderer';

interface AsistenteMessageBubbleProps {
  mensaje: MensajeAsistenteItem;
  onSeleccionarCandidato?: (candidato: CandidatoAmbiguedadItem) => void;
  onAbrirConfirmacion?: (pendiente: ConfirmacionPendienteToolDTO) => void;
  onVerTodasFilas?: (data: McpStructuredData) => void;
}

export function AsistenteMessageBubble({
  mensaje,
  onSeleccionarCandidato,
  onAbrirConfirmacion,
  onVerTodasFilas,
}: AsistenteMessageBubbleProps) {
  const esUsuario = mensaje.rol === 'user';

  if (esUsuario) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[70%] rounded-2xl bg-brand-600/15 border border-brand-600/30 dark:border-brand-400/40 text-sm text-text px-4 py-2.5 leading-relaxed whitespace-pre-wrap break-words font-normal">
          {mensaje.texto}
        </div>
      </div>
    );
  }

  const etiquetasTools = Array.from(
    new Set((mensaje.toolsEjecutadas ?? []).map(obtenerEtiquetaTool)),
  );

  return (
    <div className="flex items-start gap-3 justify-start">
      <div
        className="w-8 h-8 rounded-lg bg-brand-100 border border-brand-200 text-brand-700 dark:bg-brand-500/15 dark:border-brand-400/20 dark:text-brand-300 flex items-center justify-center shrink-0 mt-0.5"
        aria-hidden="true"
      >
        <Sparkles className="w-4 h-4" />
      </div>

      <div className="flex-1 min-w-0 space-y-3">
        {mensaje.texto.trim().length > 0 && (
          <div className="text-sm text-text leading-relaxed">
            <MarkdownBasico texto={mensaje.texto} />
          </div>
        )}

        {mensaje.resultados &&
          mensaje.resultados.length > 0 &&
          mensaje.resultados.map((resultado, idx) => (
            <StructuredDataRenderer
              key={`${resultado.tool}-${idx}`}
              data={resultado.data}
              onSeleccionarCandidato={onSeleccionarCandidato}
              onVerTodasFilas={onVerTodasFilas}
            />
          ))}

        {mensaje.confirmacionPendiente && (
          <div className="superficie-control rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Insignia
                variante="warning"
                icono={<ShieldAlert className="w-3.5 h-3.5" />}
              >
                Confirmación requerida
              </Insignia>
              <p className="text-xs font-normal text-text leading-relaxed">
                {mensaje.confirmacionPendiente.resumen}
              </p>
            </div>
            {onAbrirConfirmacion && (
              <Button3D
                type="button"
                size="panel-sm"
                onClick={() => onAbrirConfirmacion(mensaje.confirmacionPendiente!)}
              >
                Revisar y confirmar
              </Button3D>
            )}
          </div>
        )}

        {(etiquetasTools.length > 0 || mensaje.esConsultaDirecta) && (
          <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
            {mensaje.esConsultaDirecta && (
              <Insignia variante="info">Consulta directa</Insignia>
            )}
            {etiquetasTools.length > 0 && (
              <span>Herramientas usadas: {etiquetasTools.join(', ')}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
