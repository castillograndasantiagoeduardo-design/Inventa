'use client';

import React from 'react';
import type { ConfirmacionPendienteToolDTO } from '@inventa/contracts';
import { Bot, ShieldAlert, User } from 'lucide-react';
import { Badge, Button3D } from '@/components/ui';
import type { MensajeAsistenteItem } from '../types/asistente.types';
import {
  StructuredDataRenderer,
  type CandidatoAmbiguedadItem,
} from './renderers/StructuredDataRenderer';

interface AsistenteMessageBubbleProps {
  mensaje: MensajeAsistenteItem;
  onSeleccionarCandidato?: (candidato: CandidatoAmbiguedadItem) => void;
  onAbrirConfirmacion?: (pendiente: ConfirmacionPendienteToolDTO) => void;
}

function formatearHora(isoFecha: string): string {
  const fecha = new Date(isoFecha);
  if (Number.isNaN(fecha.getTime())) return '';
  return fecha.toLocaleTimeString('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AsistenteMessageBubble({
  mensaje,
  onSeleccionarCandidato,
  onAbrirConfirmacion,
}: AsistenteMessageBubbleProps) {
  const esUsuario = mensaje.rol === 'user';
  const hora = formatearHora(mensaje.fecha);

  return (
    <div className={`flex gap-3 ${esUsuario ? 'justify-end' : 'justify-start'}`}>
      {!esUsuario && (
        <div
          className="w-8 h-8 rounded-xl bg-brand-600/15 dark:bg-brand-500/20 border border-brand-500/30 flex items-center justify-center text-brand-600 dark:text-brand-300 shrink-0 mt-0.5"
          aria-hidden="true"
        >
          <Bot className="w-4 h-4" />
        </div>
      )}

      <div
        className={`rounded-2xl px-4 py-3 text-sm font-sans leading-relaxed ${
          esUsuario
            ? 'max-w-[85%] sm:max-w-[75%] superficie-control border border-brand-500/30 text-text'
            : 'w-full max-w-[92%] superficie-control border border-border text-text'
        }`}
      >
        <div className="flex items-center justify-between gap-4 mb-1.5">
          <span className="text-xs font-medium text-text-muted">
            {esUsuario ? 'Tú' : 'Asistente IA'}
          </span>
          {hora && (
            <time
              dateTime={mensaje.fecha}
              className="text-[11px] text-text-muted tabular-nums"
            >
              {hora}
            </time>
          )}
        </div>

        <p className="whitespace-pre-wrap break-words font-normal text-text">
          {mensaje.texto}
        </p>

        {!esUsuario &&
          mensaje.resultados &&
          mensaje.resultados.length > 0 &&
          mensaje.resultados.map((resultado, idx) => (
            <StructuredDataRenderer
              key={`${resultado.tool}-${idx}`}
              data={resultado.data}
              onSeleccionarCandidato={onSeleccionarCandidato}
            />
          ))}

        {mensaje.toolsEjecutadas && mensaje.toolsEjecutadas.length > 0 && (
          <div className="mt-3 pt-2.5 border-t border-border flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-text-muted mr-1">
              Herramientas:
            </span>
            {mensaje.toolsEjecutadas.map((tool, index) => (
              <Badge key={`${tool}-${index}`} tone="gold">
                <span className="font-mono lowercase">{tool}</span>
              </Badge>
            ))}
          </div>
        )}

        {mensaje.confirmacionPendiente && (
          <div className="mt-3 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-700 dark:text-amber-300 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2 min-w-0">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Confirmación requerida</p>
                <p className="mt-0.5 font-normal">{mensaje.confirmacionPendiente.resumen}</p>
              </div>
            </div>
            {onAbrirConfirmacion && (
              <Button3D
                type="button"
                size="panel-sm"
                variant="gold"
                onClick={() => onAbrirConfirmacion(mensaje.confirmacionPendiente!)}
              >
                Revisar y confirmar
              </Button3D>
            )}
          </div>
        )}
      </div>

      {esUsuario && (
        <div
          className="w-8 h-8 rounded-xl superficie-control border border-border flex items-center justify-center text-text-muted shrink-0 mt-0.5"
          aria-hidden="true"
        >
          <User className="w-4 h-4" />
        </div>
      )}
    </div>
  );
}
