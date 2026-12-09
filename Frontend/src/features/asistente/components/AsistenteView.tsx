'use client';

import React from 'react';
import { PageHeader } from '@/components/panel/PageHeader';
import { useAsistenteChat } from '../hooks/useAsistenteChat';
import { AsistenteChatPanel } from './AsistenteChatPanel';
import { AsistenteQuickChipsBar } from './AsistenteQuickChipsBar';
import { AsistenteConfirmModal } from './AsistenteConfirmModal';

interface AsistenteViewProps {
  modoSucursalUnica?: boolean;
  subtitulo?: string;
}

export function AsistenteView({
  modoSucursalUnica = false,
  subtitulo = 'Consultas operativas, análisis estructurado y acciones guiadas conectadas al servidor MCP de Inventa',
}: AsistenteViewProps) {
  const {
    mensajes,
    cargando,
    error,
    puedeReintentar,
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
  } = useAsistenteChat();

  return (
    <div>
      <PageHeader title="Asistente IA" subtitle={subtitulo} />

      <div className="flex flex-col gap-6">
        <AsistenteQuickChipsBar
          cargando={cargando || confirmando}
          modoSucursalUnica={modoSucursalUnica}
          onEjecutarChip={ejecutarConsultaRapida}
        />

        <AsistenteChatPanel
          mensajes={mensajes}
          cargando={cargando}
          error={error}
          puedeReintentar={puedeReintentar}
          onEnviarMensaje={enviarMensaje}
          onSeleccionarCandidato={seleccionarCandidatoAmbiguedad}
          onAbrirConfirmacion={abrirConfirmacion}
          onReintentar={reintentarUltimoMensaje}
          onLimpiar={limpiarConversacion}
        />
      </div>

      <AsistenteConfirmModal
        confirmacion={confirmacionActiva}
        confirmando={confirmando}
        onCancelar={cerrarConfirmacion}
        onConfirmar={confirmarOperacionPendiente}
      />
    </div>
  );
}
