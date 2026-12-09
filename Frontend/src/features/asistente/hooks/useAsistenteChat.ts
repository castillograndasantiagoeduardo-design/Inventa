'use client';

import { useCallback, useRef, useState } from 'react';
import {
  chatMensajeSchema,
  type ChatMensajeDTO,
  type ConfirmacionPendienteToolDTO,
} from '@inventa/contracts';
import { ApiError } from '@/lib/api';
import { asistenteService, type IAsistenteApiService } from '../api/asistente.service';
import type { MensajeAsistenteItem } from '../types/asistente.types';
import type { CandidatoAmbiguedadItem } from '../components/renderers/StructuredDataRenderer';

function crearIdMensaje(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function obtenerMensajeErrorLegible(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.isPermisoDenegado()) {
      return 'No cuentas con permisos suficientes para ejecutar esta acción en el asistente.';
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
  confirmacionActiva: ConfirmacionPendienteToolDTO | null;
  confirmando: boolean;
  enviarMensaje: (texto: string) => Promise<boolean>;
  ejecutarConsultaRapida: (
    etiqueta: string,
    tool: string,
    argumentos: Record<string, unknown>,
  ) => Promise<void>;
  seleccionarCandidatoAmbiguedad: (candidato: CandidatoAmbiguedadItem) => Promise<void>;
  abrirConfirmacion: (pendiente: ConfirmacionPendienteToolDTO) => void;
  cerrarConfirmacion: () => void;
  confirmarOperacionPendiente: () => Promise<void>;
  reintentarUltimoMensaje: () => Promise<void>;
  limpiarConversacion: () => void;
}

/**
 * Custom hook que gestiona conversación libre (`POST /asistente/chat`),
 * consultas rápidas (`POST /asistente/consulta-rapida`), desambiguación y confirmación (`POST /asistente/confirmar`).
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

  const [confirmacionActiva, setConfirmacionActiva] =
    useState<ConfirmacionPendienteToolDTO | null>(null);
  const [confirmando, setConfirmando] = useState(false);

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
        if (respuesta.confirmacionPendiente) {
          setConfirmacionActiva(respuesta.confirmacionPendiente);
        }
        setUltimoIntento(null);
        return true;
      } catch (err: unknown) {
        setError(obtenerMensajeErrorLegible(err));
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

  const ejecutarConsultaRapida = useCallback(
    async (
      etiqueta: string,
      tool: string,
      argumentos: Record<string, unknown>,
    ): Promise<void> => {
      if (cargando) return;
      setCargando(true);
      setError(null);
      setUltimoIntento(null);

      const msgUsuario: MensajeAsistenteItem = {
        id: crearIdMensaje(),
        rol: 'user',
        texto: etiqueta,
        fecha: new Date().toISOString(),
      };
      setMensajes((prev) => [...prev, msgUsuario]);

      try {
        const res = await service.ejecutarConsultaRapida({ tool, argumentos });
        const msgAsistente: MensajeAsistenteItem = {
          id: crearIdMensaje(),
          rol: 'assistant',
          texto: res.respuesta,
          fecha: res.fecha,
          toolsEjecutadas: [res.tool],
          esConsultaDirecta: true,
          ...(res.data ? { resultados: [{ tool: res.tool, data: res.data }] } : {}),
        };
        setMensajes((prev) => [...prev, msgAsistente]);
      } catch (err: unknown) {
        setError(obtenerMensajeErrorLegible(err));
      } finally {
        setCargando(false);
      }
    },
    [cargando, service],
  );

  const seleccionarCandidatoAmbiguedad = useCallback(
    async (candidato: CandidatoAmbiguedadItem) => {
      const ref = candidato.codigo
        ? `"${candidato.nombre}" (${candidato.codigo})`
        : `"${candidato.nombre}" (ID: ${candidato.id})`;
      await enviarMensaje(`Me refiero a ${ref}. Por favor continúa con la consulta.`);
    },
    [enviarMensaje],
  );

  const abrirConfirmacion = useCallback((pendiente: ConfirmacionPendienteToolDTO) => {
    setConfirmacionActiva(pendiente);
  }, []);

  const cerrarConfirmacion = useCallback(() => {
    if (!confirmando) {
      setConfirmacionActiva(null);
    }
  }, [confirmando]);

  const confirmarOperacionPendiente = useCallback(async () => {
    if (!confirmacionActiva || confirmando) return;
    setConfirmando(true);
    setError(null);

    try {
      const res = await service.confirmarOperacion({
        tool: confirmacionActiva.tool,
        argumentos: confirmacionActiva.argumentos,
      });

      const msgConfirmado: MensajeAsistenteItem = {
        id: crearIdMensaje(),
        rol: 'assistant',
        texto: res.respuesta,
        fecha: res.fecha,
        toolsEjecutadas: [res.tool],
        ...(res.data ? { resultados: [{ tool: res.tool, data: res.data }] } : {}),
      };
      setMensajes((prev) => [...prev, msgConfirmado]);
      setConfirmacionActiva(null);
    } catch (err: unknown) {
      setError(obtenerMensajeErrorLegible(err));
      setConfirmacionActiva(null);
    } finally {
      setConfirmando(false);
    }
  }, [confirmacionActiva, confirmando, service]);

  const reintentarUltimoMensaje = useCallback(async () => {
    if (cargando || !ultimoIntento) return;
    await ejecutarEnvio(ultimoIntento.mensaje, ultimoIntento.historial);
  }, [cargando, ultimoIntento, ejecutarEnvio]);

  const limpiarConversacion = useCallback(() => {
    if (cargando || confirmando) return;
    setMensajes([]);
    setError(null);
    setUltimoIntento(null);
    setConfirmacionActiva(null);
  }, [cargando, confirmando]);

  return {
    mensajes,
    cargando,
    error,
    puedeReintentar: Boolean(ultimoIntento) && !cargando,
    confirmacionActiva,
    confirmando,
    enviarMensaje,
    ejecutarConsultaRapida,
    seleccionarCandidatoAmbiguedad,
    abrirConfirmacion,
    cerrarConfirmacion,
    confirmarOperacionPendiente,
    reintentarUltimoMensaje,
    limpiarConversacion,
  };
}
