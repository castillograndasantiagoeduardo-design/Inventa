'use client';

/**
 * PosClienteModal.tsx — Modal para búsqueda y registro ágil de clientes en el POS.
 */

import React, { useState } from 'react';
import {
  Users,
  UserPlus,
  ArrowLeft,
  Search,
  AlertTriangle,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import type { ClienteDto, CrearClienteInput } from '../types/pos.types';
import { MIN_CARACTERES_BUSQUEDA_CLIENTE } from '../lib/pos.constants';
import { extraerMensajeError } from '../lib/pos.errors';
import { PosModalShell } from './PosModalShell';
import { PosCampo } from './PosCampo';
import { PosEstadoVacio } from './PosEstadoVacio';

interface PosClienteModalProps {
  isOpen: boolean;
  onClose: () => void;
  clienteActual: ClienteDto | null;
  onSeleccionarCliente: (cliente: ClienteDto) => void;
  onCrearCliente: (input: CrearClienteInput) => Promise<ClienteDto>;
  clientesEncontrados: ClienteDto[];
  terminoBusqueda: string;
  onCambiarTerminoBusqueda: (termino: string) => void;
  terminoValido?: boolean;
  busquedaRealizada?: boolean;
  errorBusqueda?: string | null;
  isBuscando: boolean;
  isCreando: boolean;
}

export function PosClienteModal({
  isOpen,
  onClose,
  clienteActual,
  onSeleccionarCliente,
  onCrearCliente,
  clientesEncontrados,
  terminoBusqueda,
  onCambiarTerminoBusqueda,
  terminoValido,
  busquedaRealizada,
  errorBusqueda,
  isBuscando,
  isCreando,
}: PosClienteModalProps) {
  const [modoCrear, setModoCrear] = useState<boolean>(false);

  // Formulario nuevo cliente
  const [tipoDocumento, setTipoDocumento] = useState<'CC' | 'NIT' | 'RUT'>('CC');
  const [numeroDocumento, setNumeroDocumento] = useState<string>('');
  const [nombreRazonSocial, setNombreRazonSocial] = useState<string>('');
  const [tipoCliente, setTipoCliente] = useState<'B2C' | 'B2B'>('B2C');
  const [email, setEmail] = useState<string>('');
  const [telefono, setTelefono] = useState<string>('');
  const [direccion, setDireccion] = useState<string>('');
  const [errorCrear, setErrorCrear] = useState<string | null>(null);

  const esTerminoValido =
    typeof terminoValido === 'boolean'
      ? terminoValido
      : terminoBusqueda.trim().length >= MIN_CARACTERES_BUSQUEDA_CLIENTE;
  const yaBusco =
    typeof busquedaRealizada === 'boolean' ? busquedaRealizada : esTerminoValido && !isBuscando;

  const handleSubmitNuevoCliente = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorCrear(null);

    if (!numeroDocumento.trim() || !nombreRazonSocial.trim()) {
      setErrorCrear('Documento y Nombre son campos obligatorios.');
      return;
    }

    if (tipoCliente === 'B2B' && (!telefono.trim() || !direccion.trim())) {
      setErrorCrear(
        'Para clientes corporativos B2B, teléfono y dirección son obligatorios por ley fiscal.',
      );
      return;
    }

    try {
      await onCrearCliente({
        tipoDocumento,
        numeroDocumento: numeroDocumento.trim(),
        nombreRazonSocial: nombreRazonSocial.trim(),
        tipoCliente,
        email: email.trim() || undefined,
        telefono: telefono.trim() || undefined,
        direccion: direccion.trim() || undefined,
      });
      setModoCrear(false);
      onClose();
    } catch (err: unknown) {
      setErrorCrear(extraerMensajeError(err, 'Error al guardar el cliente.'));
    }
  };

  return (
    <PosModalShell
      isOpen={isOpen}
      onClose={onClose}
      bloqueado={isCreando}
      maxWidthClass="max-w-lg"
      titulo={modoCrear ? 'Nuevo Cliente' : 'Directorio de Clientes'}
      subtitulo={
        modoCrear
          ? 'Registra datos del cliente para asignarlo a la factura'
          : 'Busca por CC / NIT o nombre, o registra un cliente nuevo'
      }
      iconeSlot={modoCrear ? <UserPlus className="w-5 h-5" /> : <Users className="w-5 h-5" />}
      headerRight={
        <button
          type="button"
          onClick={() => {
            setErrorCrear(null);
            setModoCrear(!modoCrear);
          }}
          className="px-3 py-1.5 rounded-xl superficie-control hover:border-brand-500/35 text-xs font-semibold text-brand-600 dark:text-brand-300 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
        >
          {modoCrear ? (
            <>
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Buscar Existente</span>
            </>
          ) : (
            <>
              <UserPlus className="w-3.5 h-3.5" />
              <span>Registrar Nuevo</span>
            </>
          )}
        </button>
      }
      footer={
        modoCrear ? (
          <>
            <button
              type="button"
              onClick={() => setModoCrear(false)}
              disabled={isCreando}
              className="btn-3d btn-3d-neutro px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
            >
              Volver
            </button>
            <button
              type="submit"
              form="pos-crear-cliente-form"
              disabled={isCreando}
              className="btn-3d btn-3d-panel px-5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-40"
            >
              {isCreando ? 'Guardando...' : 'Guardar y Asignar'}
            </button>
          </>
        ) : undefined
      }
    >
      {!modoCrear ? (
        /* ========================================================
           BUSCAR CLIENTE
           ======================================================== */
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={terminoBusqueda}
              onChange={(e) => onCambiarTerminoBusqueda(e.target.value)}
              placeholder="Buscar por cédula, NIT, nombre o razón social..."
              autoFocus
              className="panel-input pl-10 pr-4 py-2.5 text-xs"
            />
          </div>

          {errorBusqueda && (
            <div className="p-3 rounded-xl bg-red-500/12 border border-red-500/30 text-red-600 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorBusqueda}</span>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
            {!esTerminoValido ? (
              <PosEstadoVacio
                icono={<Search className="w-5 h-5" />}
                titulo="Escribe al menos 2 caracteres para buscar"
                descripcion="Puedes consultar por número de cédula, NIT, razón social o correo electrónico."
              />
            ) : isBuscando ? (
              <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-text-muted">
                <Loader2 className="w-5 h-5 animate-spin text-brand-500" />
                <span>Buscando clientes en el directorio...</span>
              </div>
            ) : clientesEncontrados.length === 0 && yaBusco ? (
              <PosEstadoVacio
                icono={<Users className="w-5 h-5" />}
                titulo="No se encontraron clientes con ese criterio"
                descripcion="Verifica el documento o regístralo inmediatamente para continuar con la venta."
                accion={
                  <button
                    type="button"
                    onClick={() => {
                      const limpio = terminoBusqueda.trim();
                      if (/^\d+$/.test(limpio)) {
                        setNumeroDocumento(limpio);
                      } else if (limpio.length > 0) {
                        setNombreRazonSocial(limpio);
                      }
                      setModoCrear(true);
                    }}
                    className="btn-3d btn-3d-panel px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Registrar nuevo cliente</span>
                  </button>
                }
              />
            ) : (
              clientesEncontrados.map((cli) => {
                const seleccionado = clienteActual?.id === cli.id;
                return (
                  <div
                    key={cli.id}
                    onClick={() => {
                      onSeleccionarCliente(cli);
                      onClose();
                    }}
                    className={`p-3 rounded-xl flex items-center justify-between gap-3 cursor-pointer transition-all ${
                      seleccionado
                        ? 'bg-brand-500/15 border border-brand-500/35'
                        : 'vidrio hover:border-brand-500/30'
                    }`}
                  >
                    <div className="min-w-0">
                      <h5 className="text-xs font-semibold text-text truncate">
                        {cli.nombreRazonSocial}
                      </h5>
                      <p className="text-[11px] text-text-muted font-mono">
                        {cli.tipoDocumento}: {cli.numeroDocumento} ·{' '}
                        <span className="text-brand-600 dark:text-brand-300 font-semibold">
                          {cli.tipoCliente}
                        </span>
                      </p>
                    </div>
                    <span className="text-xs text-brand-600 dark:text-brand-300 font-semibold inline-flex items-center gap-1 shrink-0">
                      <span>Elegir</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      ) : (
        /* ========================================================
           CREAR CLIENTE NUEVO
           ======================================================== */
        <form id="pos-crear-cliente-form" onSubmit={handleSubmitNuevoCliente} className="space-y-3.5">
          {errorCrear && (
            <div className="p-3 rounded-xl bg-red-500/12 border border-red-500/30 text-red-600 dark:text-red-300 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorCrear}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PosCampo etiqueta="Tipo Documento" htmlFor="pos-cli-tipo-doc">
              <select
                id="pos-cli-tipo-doc"
                value={tipoDocumento}
                onChange={(e) => setTipoDocumento(e.target.value as 'CC' | 'NIT' | 'RUT')}
                className="panel-input text-xs"
              >
                <option value="CC">Cédula de Ciudadanía (CC)</option>
                <option value="NIT">NIT (Empresas)</option>
                <option value="RUT">RUT</option>
              </select>
            </PosCampo>

            <PosCampo etiqueta="Número Documento" htmlFor="pos-cli-num-doc" requerido>
              <input
                id="pos-cli-num-doc"
                type="text"
                value={numeroDocumento}
                onChange={(e) => setNumeroDocumento(e.target.value)}
                placeholder="1020304050"
                required
                className="panel-input text-xs"
              />
            </PosCampo>
          </div>

          <PosCampo
            etiqueta="Nombre Completo o Razón Social"
            htmlFor="pos-cli-nombre"
            requerido
          >
            <input
              id="pos-cli-nombre"
              type="text"
              value={nombreRazonSocial}
              onChange={(e) => setNombreRazonSocial(e.target.value)}
              placeholder="Ej. Juan Pérez o Distribuidora SAS"
              required
              className="panel-input text-xs"
            />
          </PosCampo>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PosCampo etiqueta="Tipo de Cliente" htmlFor="pos-cli-tipo">
              <select
                id="pos-cli-tipo"
                value={tipoCliente}
                onChange={(e) => setTipoCliente(e.target.value as 'B2C' | 'B2B')}
                className="panel-input text-xs"
              >
                <option value="B2C">B2C (Persona Natural)</option>
                <option value="B2B">B2B (Corporativo / Empresa)</option>
              </select>
            </PosCampo>

            <PosCampo
              etiqueta="Teléfono"
              htmlFor="pos-cli-tel"
              requerido={tipoCliente === 'B2B'}
            >
              <input
                id="pos-cli-tel"
                type="tel"
                value={telefono}
                onChange={(e) => setTelefono(e.target.value)}
                placeholder="3001234567"
                required={tipoCliente === 'B2B'}
                className="panel-input text-xs"
              />
            </PosCampo>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <PosCampo etiqueta="Correo Electrónico" htmlFor="pos-cli-email">
              <input
                id="pos-cli-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cliente@email.com"
                className="panel-input text-xs"
              />
            </PosCampo>

            <PosCampo
              etiqueta="Dirección"
              htmlFor="pos-cli-dir"
              requerido={tipoCliente === 'B2B'}
            >
              <input
                id="pos-cli-dir"
                type="text"
                value={direccion}
                onChange={(e) => setDireccion(e.target.value)}
                placeholder="Calle 100 # 15-20"
                required={tipoCliente === 'B2B'}
                className="panel-input text-xs"
              />
            </PosCampo>
          </div>
        </form>
      )}
    </PosModalShell>
  );
}
