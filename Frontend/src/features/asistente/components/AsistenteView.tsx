'use client';

import React, { useState } from 'react';
import type { McpStructuredData } from '@inventa/contracts';
import { RotateCcw } from 'lucide-react';
import { PageHeader } from '@/components/panel/PageHeader';
import type { AsistenteChipConfig } from '../data/chips.config';
import { useAsistenteChat } from '../hooks/useAsistenteChat';
import {
  useAsistenteFiltros,
  type ExtrasEjecucionChip,
} from '../hooks/useAsistenteFiltros';
import { AsistenteChatPanel } from './AsistenteChatPanel';
import { AsistenteQuickChipsBar } from './AsistenteQuickChipsBar';
import { AsistenteQuickDrawer } from './AsistenteQuickDrawer';
import { AsistenteConfirmModal } from './AsistenteConfirmModal';
import { AsistenteResultadosModal } from './AsistenteResultadosModal';

interface AsistenteViewProps {
  modoSucursalUnica?: boolean;
  subtitulo?: string;
}

export function AsistenteView({
  modoSucursalUnica = false,
  subtitulo = 'Consulta tu operación en lenguaje natural',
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

  const filtros = useAsistenteFiltros({ modoSucursalUnica });
  const [chipEjecutandoId, setChipEjecutandoId] = useState<string | null>(null);
  const [drawerAbierto, setDrawerAbierto] = useState(false);
  const [modalResultadosData, setModalResultadosData] =
    useState<McpStructuredData | null>(null);

  const manejarEjecutarChip = async (
    chip: AsistenteChipConfig,
    extras?: ExtrasEjecucionChip,
  ) => {
    const args = filtros.construirArgumentosChip(chip, extras);
    const etiqueta = filtros.construirEtiquetaMensajeChip(chip, extras);
    setChipEjecutandoId(chip.id);
    try {
      await ejecutarConsultaRapida(etiqueta, chip.tool, args);
    } finally {
      setChipEjecutandoId(null);
    }
  };

  const ocupado = cargando || confirmando;

  return (
    <div>
      <PageHeader
        title="Asistente IA"
        subtitle={subtitulo}
        actions={
          <button
            type="button"
            onClick={limpiarConversacion}
            disabled={ocupado || mensajes.length === 0}
            className="superficie-control rounded-xl px-3.5 py-2 text-xs font-medium text-text inline-flex items-center gap-2 hover:border-brand-500/45 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60 pointer-coarse:min-h-11"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Nueva conversación</span>
          </button>
        }
      />

      <div className="flex flex-col lg:flex-row gap-6 items-start">
        <div className="flex-1 min-w-0 w-full">
          <AsistenteChatPanel
            mensajes={mensajes}
            cargando={cargando}
            error={error}
            puedeReintentar={puedeReintentar}
            modoSucursalUnica={modoSucursalUnica}
            chipEjecutandoId={chipEjecutandoId}
            onEnviarMensaje={enviarMensaje}
            onEjecutarChipDestacado={manejarEjecutarChip}
            onSeleccionarCandidato={seleccionarCandidatoAmbiguedad}
            onAbrirConfirmacion={abrirConfirmacion}
            onVerTodasFilas={setModalResultadosData}
            onReintentar={reintentarUltimoMensaje}
            onAbrirConsultasRapidas={() => setDrawerAbierto(true)}
          />
        </div>

        <aside
          aria-label="Panel de consultas rápidas"
          className="hidden lg:flex w-80 shrink-0 sticky top-24"
        >
          <AsistenteQuickChipsBar
            cargando={ocupado}
            chipEjecutandoId={chipEjecutandoId}
            modoSucursalUnica={modoSucursalUnica}
            filtros={filtros}
            onEjecutarChip={manejarEjecutarChip}
            className="w-full max-h-[calc(100vh-13.5rem)]"
          />
        </aside>
      </div>

      <AsistenteQuickDrawer
        abierto={drawerAbierto}
        onCerrar={() => setDrawerAbierto(false)}
        cargando={ocupado}
        chipEjecutandoId={chipEjecutandoId}
        modoSucursalUnica={modoSucursalUnica}
        filtros={filtros}
        onEjecutarChip={manejarEjecutarChip}
      />

      <AsistenteResultadosModal
        data={modalResultadosData}
        onCerrar={() => setModalResultadosData(null)}
      />

      <AsistenteConfirmModal
        confirmacion={confirmacionActiva}
        confirmando={confirmando}
        onCancelar={cerrarConfirmacion}
        onConfirmar={confirmarOperacionPendiente}
      />
    </div>
  );
}
