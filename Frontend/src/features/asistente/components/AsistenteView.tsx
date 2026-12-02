'use client';

import React from 'react';
import { PageHeader } from '@/components/panel/PageHeader';
import { useAsistenteChat } from '../hooks/useAsistenteChat';
import { AsistenteChatPanel } from './AsistenteChatPanel';

export function AsistenteView() {
  const {
    mensajes,
    cargando,
    error,
    puedeReintentar,
    enviarMensaje,
    reintentarUltimoMensaje,
    limpiarConversacion,
  } = useAsistenteChat();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Asistente IA"
        subtitle="Consultas operativas y analíticas en tiempo real conectadas al servidor MCP de Inventa"
      />

      <AsistenteChatPanel
        mensajes={mensajes}
        cargando={cargando}
        error={error}
        puedeReintentar={puedeReintentar}
        onEnviarMensaje={enviarMensaje}
        onReintentar={reintentarUltimoMensaje}
        onLimpiar={limpiarConversacion}
      />
    </div>
  );
}
