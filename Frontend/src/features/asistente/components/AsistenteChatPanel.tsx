'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { ConfirmacionPendienteToolDTO } from '@inventa/contracts';
import { AlertCircle, Bot, RotateCcw, SendHorizontal, Sparkles } from 'lucide-react';
import { Button3D, EmptyState, Spinner } from '@/components/ui';
import { Tarjeta } from '@/features/admin-sucursal/components/Tarjeta';
import type { MensajeAsistenteItem } from '../types/asistente.types';
import { AsistenteMessageBubble } from './AsistenteMessageBubble';
import type { CandidatoAmbiguedadItem } from './renderers/StructuredDataRenderer';

interface AsistenteChatPanelProps {
  mensajes: MensajeAsistenteItem[];
  cargando: boolean;
  error: string | null;
  puedeReintentar: boolean;
  onEnviarMensaje: (texto: string) => Promise<boolean>;
  onSeleccionarCandidato?: (candidato: CandidatoAmbiguedadItem) => Promise<void>;
  onAbrirConfirmacion?: (pendiente: ConfirmacionPendienteToolDTO) => void;
  onReintentar: () => Promise<void>;
  onAbrirConsultasRapidas?: () => void;
}

export function AsistenteChatPanel({
  mensajes,
  cargando,
  error,
  puedeReintentar,
  onEnviarMensaje,
  onSeleccionarCandidato,
  onAbrirConfirmacion,
  onReintentar,
  onAbrirConsultasRapidas,
}: AsistenteChatPanelProps) {
  const [entrada, setEntrada] = useState('');
  const listaMensajesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (mensajes.length === 0 && !cargando) return;
    const contenedor = listaMensajesRef.current;
    if (!contenedor) return;
    contenedor.scrollTo({ top: contenedor.scrollHeight, behavior: 'smooth' });
  }, [mensajes.length, cargando]);

  const manejarEnvio = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const textoLimpio = entrada.trim();
    if (!textoLimpio || cargando) return;

    const enviado = await onEnviarMensaje(textoLimpio);
    if (enviado) {
      setEntrada('');
    }
  };

  const manejarTecla = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void manejarEnvio();
    }
  };

  return (
    <Tarjeta
      estatico
      titulo="Conversación con el Asistente"
      subtitulo="Consulta inventario, ventas, sucursales, personal, activos y turnos en lenguaje natural"
      accion={
        onAbrirConsultasRapidas && (
          <button
            type="button"
            onClick={onAbrirConsultasRapidas}
            className="lg:hidden superficie-control rounded-xl px-3 py-1.5 text-xs font-medium text-text inline-flex items-center gap-1.5 hover:border-brand-500/45 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-brand-500" aria-hidden="true" />
            <span>Consultas rápidas</span>
          </button>
        )
      }
      sinRelleno
      className="h-[calc(100vh-13.5rem)] min-h-[480px]"
    >
      <div className="flex flex-col flex-1 min-h-0">
        <div
          ref={listaMensajesRef}
          className="flex-1 overflow-y-auto custom-scrollbar p-5 sm:p-6 space-y-4 min-h-0"
          aria-live="polite"
        >
          {mensajes.length === 0 ? (
            <EmptyState
              icon={<Bot className="w-10 h-10" />}
              title="Inicia una consulta operativa"
              description="Usa las consultas rápidas de arriba o escribe una pregunta sobre stock, ventas, turnos, personal, activos o comparativos."
            />
          ) : (
            mensajes.map((msg) => (
              <AsistenteMessageBubble
                key={msg.id}
                mensaje={msg}
                onSeleccionarCandidato={onSeleccionarCandidato}
                onAbrirConfirmacion={onAbrirConfirmacion}
              />
            ))
          )}

          {cargando && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-2xl superficie-control border border-border w-fit">
              <Spinner size={18} label="Consultando al asistente…" />
              <span className="text-xs font-medium text-text-muted">
                Analizando consulta y ejecutando herramientas…
              </span>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mx-5 sm:mx-6 mb-3 rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-red-700 dark:text-red-300"
          >
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span className="font-normal break-words">{error}</span>
            </div>
            {puedeReintentar && (
              <Button3D
                type="button"
                size="panel-sm"
                variant="navy"
                onClick={() => void onReintentar()}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reintentar</span>
              </Button3D>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => void manejarEnvio(e)}
          className="p-4 sm:p-5 border-t border-border flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
        >
          <label htmlFor="asistente-chat-input" className="sr-only">
            Escribe tu consulta para el Asistente IA
          </label>
          <textarea
            id="asistente-chat-input"
            rows={2}
            value={entrada}
            onChange={(e) => setEntrada(e.target.value)}
            onKeyDown={manejarTecla}
            disabled={cargando}
            placeholder="Ej. ¿Cuál es el stock bajo de la sucursal norte o cuánto se vendió hoy?"
            className="flex-1 resize-none rounded-xl superficie-control border border-border px-3.5 py-2.5 text-sm font-sans text-text placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-brand-500/50 disabled:opacity-60"
          />
          <Button3D
            type="submit"
            size="panel"
            variant="gold"
            disabled={cargando || entrada.trim().length === 0}
            className="shrink-0"
          >
            <SendHorizontal className="w-4 h-4" />
            <span>{cargando ? 'Enviando…' : 'Enviar'}</span>
          </Button3D>
        </form>
      </div>
    </Tarjeta>
  );
}
