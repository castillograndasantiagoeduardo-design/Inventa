'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  chatMensajeSchema,
  type ConfirmacionPendienteToolDTO,
  type McpStructuredData,
} from '@inventa/contracts';
import { AlertCircle, RotateCcw, Send, Sparkles } from 'lucide-react';
import { Button3D, Spinner } from '@/components/ui';
import { Insignia } from '@/features/admin-sucursal/components/Insignia';
import { Tarjeta } from '@/features/admin-sucursal/components/Tarjeta';
import {
  CHIPS_ASISTENTE_CATALOGO,
  type AsistenteChipConfig,
} from '../data/chips.config';
import type { MensajeAsistenteItem } from '../types/asistente.types';
import { AsistenteEmptyState } from './AsistenteEmptyState';
import { AsistenteMessageBubble } from './AsistenteMessageBubble';
import type { CandidatoAmbiguedadItem } from './renderers/StructuredDataRenderer';

const MAX_CARACTERES_MENSAJE = chatMensajeSchema.shape.mensaje.maxLength ?? 2000;
const ALTURA_MAX_TEXTAREA_PX = 108; // ~4 líneas en text-sm

interface AsistenteChatPanelProps {
  mensajes: MensajeAsistenteItem[];
  cargando: boolean;
  error: string | null;
  puedeReintentar: boolean;
  modoSucursalUnica?: boolean;
  chipEjecutandoId?: string | null;
  onEnviarMensaje: (texto: string) => Promise<boolean>;
  onEjecutarChipDestacado?: (chip: AsistenteChipConfig) => Promise<void>;
  onSeleccionarCandidato?: (candidato: CandidatoAmbiguedadItem) => Promise<void>;
  onAbrirConfirmacion?: (pendiente: ConfirmacionPendienteToolDTO) => void;
  onVerTodasFilas?: (data: McpStructuredData) => void;
  onReintentar: () => Promise<void>;
  onAbrirConsultasRapidas?: () => void;
}

export function AsistenteChatPanel({
  mensajes,
  cargando,
  error,
  puedeReintentar,
  modoSucursalUnica = false,
  chipEjecutandoId = null,
  onEnviarMensaje,
  onEjecutarChipDestacado,
  onSeleccionarCandidato,
  onAbrirConfirmacion,
  onVerTodasFilas,
  onReintentar,
  onAbrirConsultasRapidas,
}: AsistenteChatPanelProps) {
  const [entrada, setEntrada] = useState('');
  const listaMensajesRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const chipsDestacados = useMemo(
    () =>
      CHIPS_ASISTENTE_CATALOGO.filter(
        (c) => c.destacado && (!modoSucursalUnica || !c.esGlobal),
      ).slice(0, 6),
    [modoSucursalUnica],
  );

  useEffect(() => {
    if (mensajes.length === 0 && !cargando) return;
    const contenedor = listaMensajesRef.current;
    if (!contenedor) return;
    contenedor.scrollTo({ top: contenedor.scrollHeight, behavior: 'smooth' });
  }, [mensajes.length, cargando]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, ALTURA_MAX_TEXTAREA_PX)}px`;
  }, [entrada]);

  const manejarEnvio = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const textoLimpio = entrada.trim();
    if (!textoLimpio || cargando || entrada.length > MAX_CARACTERES_MENSAJE) return;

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

  const excesoCaracteres = entrada.length > MAX_CARACTERES_MENSAJE;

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
            className="lg:hidden superficie-control rounded-xl px-3 py-1.5 text-xs font-medium text-text inline-flex items-center gap-1.5 hover:border-brand-500/45 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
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
          role="log"
          aria-live="polite"
          className="flex-1 overflow-y-auto custom-scrollbar px-6 py-6 space-y-6 min-h-0"
        >
          {mensajes.length === 0 ? (
            <AsistenteEmptyState
              chipsDestacados={chipsDestacados}
              cargando={cargando}
              chipEjecutandoId={chipEjecutandoId}
              onEjecutarChip={onEjecutarChipDestacado}
            />
          ) : (
            mensajes.map((msg) => (
              <AsistenteMessageBubble
                key={msg.id}
                mensaje={msg}
                onSeleccionarCandidato={onSeleccionarCandidato}
                onAbrirConfirmacion={onAbrirConfirmacion}
                onVerTodasFilas={onVerTodasFilas}
              />
            ))
          )}

          {cargando && (
            <div className="flex items-center gap-3 justify-start">
              <div
                className="w-8 h-8 rounded-lg bg-brand-100 border border-brand-200 text-brand-700 dark:bg-brand-500/15 dark:border-brand-400/20 dark:text-brand-300 flex items-center justify-center shrink-0"
                aria-hidden="true"
              >
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl superficie-control">
                <Spinner size={16} label="Consultando información…" />
                <span className="text-xs font-medium text-text-muted">
                  Consultando información…
                </span>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="mx-6 mb-3 rounded-xl superficie-control px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Insignia
                variante="danger"
                icono={<AlertCircle className="w-3.5 h-3.5" />}
              >
                Error
              </Insignia>
              <span className="font-normal text-text break-words">{error}</span>
            </div>
            {puedeReintentar && (
              <button
                type="button"
                onClick={() => void onReintentar()}
                className="superficie-control rounded-xl px-3 py-1.5 text-xs font-medium text-text inline-flex items-center gap-1.5 hover:border-brand-500/45 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reintentar</span>
              </button>
            )}
          </div>
        )}

        <form
          onSubmit={(e) => void manejarEnvio(e)}
          className="border-t border-border p-4 space-y-2"
        >
          <div className="flex items-end gap-3">
            <label htmlFor="asistente-chat-input" className="sr-only">
              Escribe tu consulta para el Asistente IA
            </label>
            <textarea
              ref={textareaRef}
              id="asistente-chat-input"
              rows={1}
              value={entrada}
              onChange={(e) => setEntrada(e.target.value)}
              onKeyDown={manejarTecla}
              disabled={cargando}
              maxLength={MAX_CARACTERES_MENSAJE}
              placeholder="Pregunta algo, por ejemplo: ¿cuántas sucursales activas tengo?"
              className="flex-1 resize-none overflow-y-auto superficie-control rounded-xl px-4 py-3 text-sm font-sans text-text placeholder:text-text-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 disabled:opacity-60"
            />
            <Button3D
              type="submit"
              size="panel"
              disabled={cargando || entrada.trim().length === 0 || excesoCaracteres}
              className="shrink-0"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>Enviar</span>
            </Button3D>
          </div>
          <div className="flex items-center justify-between text-[11px] text-text-muted px-1">
            <span>Enter para enviar · Shift+Enter para salto de línea</span>
            <span
              className={`tabular-nums ${
                excesoCaracteres ? 'text-red-700 dark:text-red-300 font-medium' : ''
              }`}
            >
              {entrada.length}/{MAX_CARACTERES_MENSAJE}
            </span>
          </div>
        </form>
      </div>
    </Tarjeta>
  );
}
