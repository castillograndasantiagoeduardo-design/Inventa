'use client';

import { useCallback, useRef, useState } from 'react';
import { chatMensajeSchema, type ChatMensajeDTO } from '@inventa/contracts';
import { ApiError } from '@/lib/api';
import { asistenteService, type IAsistenteApiService } from '../api/asistente.service';
import type { MensajeAsistenteItem } from '../types/asistente.types';

function crearIdMensaje(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function obtenerMensajeErrorLegible(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.isPermisoDenegado()) {
      return 'No cuentas con permisos suficientes para consultar al asistente.';
    }
    if (error.isTokenInvalido()) {
      return 'Tu sesión ha expirado. Inicia sesión nuevamente para continuar.';
    }
    return error.message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'Ocurrió un error inesperado al comunicarte con el asistente.';
}

function construirHistorial(mensajes: MensajeAsistenteItem[]): ChatMensajeDTO['historial'] {
  return mensajes
    .filter((m) => !m.error && m.texto.trim().length > 0)
    .map((m) => ({
      rol: m.rol,
      texto: m.texto,
    }));
}

export interface UseAsistenteChatResult {
  mensajes: MensajeAsistenteItem[];
  cargando: boolean;
  error: string | null;
  puedeReintentar: boolean;
  enviarMensaje: (texto: string) => Promise<boolean>;
  reintentarUltimoMensaje: () => Promise<void>;
  limpiarConversacion: () => void;
}

/**
 * Custom hook que gestiona la conversación con `POST /asistente/chat`,
 * validando entradas con `chatMensajeSchema` y manteniendo historial, carga y reintentos.
 */
export function useAsistenteChat(
  service: IAsistenteApiService = asistenteService,
): UseAsistenteChatResult {
  const [mensajes, setMensajes] = useState<MensajeAsistenteItem[]>([]);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ultimoIntento, setUltimoIntento] = useState<{
    mensaje: string;
    historial: ChatMensajeDTO['historial'];
  } | null>(null);

  const mensajesRef = useRef<MensajeAsistenteItem[]>(mensajes);
  mensajesRef.current = mensajes;

  const ejecutarEnvio = useCallback(
    async (
      mensajeLimpio: string,
      historialPrevio: ChatMensajeDTO['historial'],
    ): Promise<boolean> => {
      setCargando(true);
      setError(null);

      try {
        const respuesta = await service.enviarMensaje({
          mensaje: mensajeLimpio,
          historial: historialPrevio,
        });

        const msgAsistente: MensajeAsistenteItem = {
          id: crearIdMensaje(),
          rol: 'assistant',
          texto: respuesta.respuesta,
          fecha: respuesta.fecha,
          toolsEjecutadas: respuesta.toolsEjecutadas,
          resultados: respuesta.resultados,
          confirmacionPendiente: respuesta.confirmacionPendiente,
        };

        setMensajes((prev) => [...prev, msgAsistente]);
        setUltimoIntento(null);
        return true;
      } catch (err: unknown) {
        const msgError = obtenerMensajeErrorLegible(err);
        setError(msgError);
        setUltimoIntento({
          mensaje: mensajeLimpio,
          historial: historialPrevio,
        });
        return false;
      } finally {
        setCargando(false);
      }
    },
    [service],
  );

  const enviarMensaje = useCallback(
    async (texto: string): Promise<boolean> => {
      if (cargando) return false;

      const historialPrevio = construirHistorial(mensajesRef.current);
      const validacion = chatMensajeSchema.safeParse({
        mensaje: texto,
        historial: historialPrevio,
      });

      if (!validacion.success) {
        const primerError = validacion.error.errors[0]?.message ?? 'El mensaje no es válido.';
        setError(primerError);
        return false;
      }

      const msgUsuario: MensajeAsistenteItem = {
        id: crearIdMensaje(),
        rol: 'user',
        texto: validacion.data.mensaje,
        fecha: new Date().toISOString(),
      };

      setMensajes((prev) => [...prev, msgUsuario]);
      return await ejecutarEnvio(validacion.data.mensaje, validacion.data.historial);
    },
    [cargando, ejecutarEnvio],
  );

  const reintentarUltimoMensaje = useCallback(async () => {
    if (cargando || !ultimoIntento) return;
    await ejecutarEnvio(ultimoIntento.mensaje, ultimoIntento.historial);
  }, [cargando, ultimoIntento, ejecutarEnvio]);

  const limpiarConversacion = useCallback(() => {
    if (cargando) return;
    setMensajes([]);
    setError(null);
    setUltimoIntento(null);
  }, [cargando]);

  return {
    mensajes,
    cargando,
    error,
    puedeReintentar: Boolean(ultimoIntento) && !cargando,
    enviarMensaje,
    reintentarUltimoMensaje,
    limpiarConversacion,
  };
}
