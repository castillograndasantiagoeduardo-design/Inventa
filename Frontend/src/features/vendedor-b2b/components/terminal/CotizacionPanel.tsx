'use client';

/**
 * CotizacionPanel.tsx — Panel de pedido / cotización B2B con perfil RUT,
 * alerta de bloqueo automático de cupo ($0) desde día +1 de mora y desglose tributario DIAN.
 */

import React from 'react';
import { Lock, RefreshCw, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { Tarjeta } from '@/components/Tarjeta';
import { Insignia } from '@/components/Insignia';
import type {
  ClienteDto,
  DesgloseTributarioColombiaDto,
  ItemCotizacionB2B,
  MedioPago,
} from '../../types';

interface CotizacionPanelProps {
  items: ItemCotizacionB2B[];
  clienteSeleccionado: ClienteDto | null;
  clientesDisponibles: ClienteDto[];
  onSeleccionarCliente: (cliente: ClienteDto | null) => void;
  onAbrirModalNuevoCliente: () => void;
  onAbrirUnderwriting?: (cliente: ClienteDto) => void;
  medioPago: MedioPago;
  setMedioPago: (medio: MedioPago) => void;
  referenciaPago: string;
  setReferenciaPago: (ref: string) => void;
  observaciones?: string;
  setObservaciones?: (obs: string) => void;
  subtotal: number;
  iva: number;
  total: number;
  desgloseTributario?: DesgloseTributarioColombiaDto;
  onActualizarCantidad: (productoId: string, cantidad: number) => void;
  onRemoverItem: (productoId: string) => void;
  onLimpiar: () => void;
  onEnviarCotizacion: () => void;
  isSubmitting: boolean;
  errorFactura: string | null;
  onRefrescarClientes?: () => void;
  isRefreshingClientes?: boolean;
}

export function CotizacionPanel({
  items,
  clienteSeleccionado,
  clientesDisponibles,
  onSeleccionarCliente,
  onAbrirModalNuevoCliente,
  onAbrirUnderwriting,
  medioPago,
  setMedioPago,
  referenciaPago,
  setReferenciaPago,
  observaciones = '',
  setObservaciones,
  subtotal,
  iva,
  total,
  desgloseTributario,
  onActualizarCantidad,
  onRemoverItem,
  onLimpiar,
  onEnviarCotizacion,
  isSubmitting,
  errorFactura,
  onRefrescarClientes,
  isRefreshingClientes = false,
}: CotizacionPanelProps) {
  const bloqueadoPorMora = Boolean(clienteSeleccionado?.bloqueadoPorMora);
  const puedeUsarCredito = Boolean(clienteSeleccionado?.creditoHabilitado) && !bloqueadoPorMora;

  const excedeCupoDisponible =
    medioPago === 'credito_corporativo' &&
    puedeUsarCredito &&
    (clienteSeleccionado?.cupoCreditoAprobado ?? 0) > 0 &&
    total > (clienteSeleccionado?.cupoCreditoDisponible ?? 0);

  return (
    <aside className="w-full flex flex-col gap-4">
      {/* Sección Selección de Cliente Corporativo */}
      <Tarjeta
        titulo="Cliente corporativo (B2B)"
        accion={
          <button
            type="button"
            onClick={onAbrirModalNuevoCliente}
            className="text-xs font-sans font-medium text-brand-500 hover:text-brand-400 transition-colors cursor-pointer flex items-center gap-1 pointer-coarse:min-h-11"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ Nuevo cliente</span>
          </button>
        }
        className="hover:translate-y-0"
      >
        <select
          value={clienteSeleccionado?.id || ''}
          onChange={(e) => {
            const found = clientesDisponibles.find((c) => c.id === e.target.value);
            onSeleccionarCliente(found || null);
          }}
          className="w-full superficie-control rounded-xl px-3 py-2 text-xs text-text focus:outline-none cursor-pointer mb-2.5"
        >
          <option value="" className="bg-bg text-text">-- Selecciona un cliente B2B --</option>
          {clientesDisponibles.map((cli) => (
            <option key={cli.id} value={cli.id} className="bg-bg text-text">
              {cli.nombreRazonSocial} ({cli.tipoDocumento}: {cli.numeroDocumento})
            </option>
          ))}
        </select>

        {clienteSeleccionado && (
          <div className="p-3 rounded-xl superficie-control text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-text font-medium truncate">{clienteSeleccionado.nombreRazonSocial}</p>
              <span className="font-mono text-[11px] text-text-muted shrink-0">
                {clienteSeleccionado.tipoDocumento}: {clienteSeleccionado.numeroDocumento}
              </span>
            </div>

            {/* Insignias de Perfil Fiscal RUT */}
            <div className="flex flex-wrap items-center gap-1">
              <Insignia variante="neutral" tamano="sm">
                Renta: {clienteSeleccionado.regimenTributario === 'simple' ? 'Régimen Simple' : 'Régimen Ordinario'}
              </Insignia>
              {clienteSeleccionado.granContribuyente && (
                <Insignia variante="brand" tamano="sm">Gran Contribuyente</Insignia>
              )}
              {clienteSeleccionado.autorretenedor && (
                <Insignia variante="info" tamano="sm">Autorretenedor</Insignia>
              )}
              {clienteSeleccionado.responsableIva === false && (
                <Insignia variante="neutral" tamano="sm">No responsable de IVA</Insignia>
              )}
              {clienteSeleccionado.agenteRetenedorIca && (
                <Insignia variante="info" tamano="sm">Retenedor ICA</Insignia>
              )}
            </div>

            {/* Alerta crítica si el cliente está bloqueado por mora activa (Día +1) */}
            {bloqueadoPorMora && (
              <div className="p-2.5 rounded-xl bg-red-500/15 border border-red-500/35 text-red-700 dark:text-red-300 text-[11px] flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                <div>
                  <strong className="font-semibold block">Cupo bloqueado automáticamente ($0 disp.)</strong>
                  <span>Presenta mora activa (&ge; 1 día). Solo compras de contado/transferencia hasta normalizar cartera.</span>
                </div>
              </div>
            )}

            <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-border">
              <Insignia
                variante={
                  bloqueadoPorMora
                    ? 'danger'
                    : clienteSeleccionado.creditoHabilitado
                    ? 'success'
                    : clienteSeleccionado.estadoCredito === 'pendiente_aprobacion'
                    ? 'info'
                    : clienteSeleccionado.estadoCredito === 'rechazado'
                    ? 'danger'
                    : 'warning'
                }
                conPunto
                tamano="sm"
              >
                {bloqueadoPorMora
                  ? 'Bloqueado por mora ($0 disp.)'
                  : clienteSeleccionado.creditoHabilitado
                  ? `Cupo disp: $${(clienteSeleccionado.cupoCreditoDisponible ?? 0).toLocaleString('es-CO')}`
                  : clienteSeleccionado.estadoCredito === 'pendiente_aprobacion'
                  ? 'En revisión de riesgo'
                  : clienteSeleccionado.estadoCredito === 'rechazado'
                  ? 'Crédito rechazado (Solo contado)'
                  : 'Sin cupo de crédito'}
              </Insignia>

              <div className="flex items-center gap-2">
                {onAbrirUnderwriting && (
                  <button
                    type="button"
                    onClick={() => onAbrirUnderwriting(clienteSeleccionado)}
                    className="text-[11px] text-brand-500 hover:text-brand-400 font-sans font-semibold hover:underline cursor-pointer flex items-center gap-1 pointer-coarse:min-h-11"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Underwriting / Cupo</span>
                  </button>
                )}
                {onRefrescarClientes && (
                  <button
                    type="button"
                    disabled={isRefreshingClientes}
                    onClick={onRefrescarClientes}
                    className="text-[11px] text-text-muted hover:text-text cursor-pointer disabled:opacity-50 pointer-coarse:min-h-11"
                    title="Actualizar estado del cliente"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingClientes ? 'animate-spin' : ''}`} />
                  </button>
                )}
              </div>
            </div>

            {clienteSeleccionado.estadoCredito === 'rechazado' &&
              clienteSeleccionado.motivoDecisionCredito && (
                <p className="text-[11px] text-red-600 dark:text-red-400 font-sans">
                  {clienteSeleccionado.motivoDecisionCredito}
                </p>
              )}
          </div>
        )}
      </Tarjeta>

      {/* Carrito / Lista de Ítems */}
      <Tarjeta
        titulo={`Orden comercial (${items.length})`}
        accion={
          items.length > 0 ? (
            <button
              type="button"
              onClick={onLimpiar}
              className="text-xs font-sans font-medium text-red-600 dark:text-red-400 hover:underline cursor-pointer transition-colors pointer-coarse:min-h-11"
            >
              Vaciar orden
            </button>
          ) : undefined
        }
        className="flex-1 flex flex-col justify-between hover:translate-y-0"
      >
        <div className="flex-1 flex flex-col justify-between">
          <div>
            {items.length === 0 ? (
              <div className="py-8 text-center text-xs font-sans text-text-muted">
                No hay productos en la orden comercial. Selecciona ítems del catálogo.
              </div>
            ) : (
              <div className="max-h-[240px] overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                {items.map((item) => (
                  <div
                    key={item.productoId}
                    className="p-2.5 rounded-xl superficie-control text-xs flex items-center justify-between gap-2"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-text truncate">{item.nombre}</p>
                      <p className="text-[11px] text-text-muted tabular-nums">
                        ${item.precioUnitario.toLocaleString('es-CO')} c/u · IVA {item.tarifaIva}%
                      </p>
                    </div>

                    <div className="flex items-center gap-1 bg-bg/50 rounded-lg border border-border px-1 py-0.5">
                      <button
                        type="button"
                        onClick={() => onActualizarCantidad(item.productoId, item.cantidad - 1)}
                        className="w-5 h-5 flex items-center justify-center text-text-muted hover:text-text rounded transition-colors cursor-pointer pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                        aria-label="Disminuir cantidad"
                      >
                        -
                      </button>
                      <span className="w-5 text-center font-mono text-text text-[11px] tabular-nums">
                        {item.cantidad}
                      </span>
                      <button
                        type="button"
                        onClick={() => onActualizarCantidad(item.productoId, item.cantidad + 1)}
                        className="w-5 h-5 flex items-center justify-center text-text-muted hover:text-text rounded transition-colors cursor-pointer pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                        aria-label="Aumentar cantidad"
                      >
                        +
                      </button>
                    </div>

                    <span className="font-mono text-xs font-semibold text-text tabular-nums">
                      ${item.subtotal.toLocaleString('es-CO')}
                    </span>

                    <button
                      type="button"
                      onClick={() => onRemoverItem(item.productoId)}
                      className="text-text-muted hover:text-red-500 text-xs p-1 rounded-lg transition-colors cursor-pointer pointer-coarse:min-h-11 pointer-coarse:min-w-11"
                      title="Eliminar producto"
                      aria-label="Eliminar producto"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Medio de Pago y Liquidación Tributaria */}
          <div className="pt-3 border-t border-border mt-3 space-y-3">
            <div>
              <label className="text-[11px] font-sans font-medium text-text-muted block mb-1.5">
                Condición / Medio de pago
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMedioPago('credito_corporativo')}
                  disabled={!puedeUsarCredito}
                  title={
                    bloqueadoPorMora
                      ? 'Cupo bloqueado a $0 por mora activa'
                      : puedeUsarCredito
                      ? undefined
                      : 'El cliente no tiene crédito corporativo activo'
                  }
                  className={`pointer-coarse:min-h-11 disabled:opacity-40 disabled:cursor-not-allowed py-2 px-2.5 rounded-xl text-xs font-sans font-medium border transition-colors cursor-pointer text-center ${
                    medioPago === 'credito_corporativo'
                      ? 'bg-brand-600/15 dark:bg-brand-500/18 border-brand-600/40 dark:border-brand-400/40 text-brand-600 dark:text-brand-300 font-semibold shadow-xs'
                      : 'superficie-control text-text-muted hover:text-text'
                  }`}
                >
                  Crédito corp. ({clienteSeleccionado?.plazoCreditoDias ?? 30}d)
                </button>

                <button
                  type="button"
                  onClick={() => setMedioPago('transferencia')}
                  className={`pointer-coarse:min-h-11 py-2 px-2.5 rounded-xl text-xs font-sans font-medium border transition-colors cursor-pointer text-center ${
                    medioPago === 'transferencia'
                      ? 'bg-brand-600/15 dark:bg-brand-500/18 border-brand-600/40 dark:border-brand-400/40 text-brand-600 dark:text-brand-300 font-semibold shadow-xs'
                      : 'superficie-control text-text-muted hover:text-text'
                  }`}
                >
                  Transferencia / Contado
                </button>
              </div>

              {medioPago === 'transferencia' && (
                <input
                  type="text"
                  placeholder="Número de comprobante o referencia bancaria..."
                  value={referenciaPago}
                  onChange={(e) => setReferenciaPago(e.target.value)}
                  className="w-full mt-2 superficie-control rounded-xl px-3 py-2 text-xs text-text placeholder-text-muted focus:outline-none"
                />
              )}
              {setObservaciones && (
                <input
                  type="text"
                  placeholder="Observaciones para el Admin de Sucursal (opcional)..."
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                  className="w-full mt-2 superficie-control rounded-xl px-3 py-2 text-xs text-text placeholder-text-muted focus:outline-none"
                />
              )}
            </div>

            {/* Desglose Tributario Colombiano (IVA + Retenciones RUT) */}
            <div className="space-y-1.5 text-xs pt-2 border-t border-border">
              <div className="flex justify-between text-text-muted">
                <span>Subtotal gravable / exento:</span>
                <span className="tabular-nums font-mono">${subtotal.toLocaleString('es-CO')}</span>
              </div>
              {desgloseTributario && desgloseTributario.iva5Valor > 0 && (
                <div className="flex justify-between text-[11px] text-text-muted">
                  <span>IVA 5% (base ${desgloseTributario.iva5Base.toLocaleString('es-CO')}):</span>
                  <span className="tabular-nums font-mono">${desgloseTributario.iva5Valor.toLocaleString('es-CO')}</span>
                </div>
              )}
              {desgloseTributario && desgloseTributario.iva19Valor > 0 && (
                <div className="flex justify-between text-[11px] text-text-muted">
                  <span>IVA 19% (base ${desgloseTributario.iva19Base.toLocaleString('es-CO')}):</span>
                  <span className="tabular-nums font-mono">${desgloseTributario.iva19Valor.toLocaleString('es-CO')}</span>
                </div>
              )}
              <div className="flex justify-between text-text-muted">
                <span>Total IVA generado:</span>
                <span className="tabular-nums font-mono">${iva.toLocaleString('es-CO')}</span>
              </div>

              <div className="flex justify-between text-sm font-semibold text-text pt-1.5 border-t border-border">
                <span className="font-titulos">Total factura bruto:</span>
                <span className="tabular-nums font-titulos font-semibold text-brand-600 dark:text-brand-400 text-base">
                  ${total.toLocaleString('es-CO')}
                </span>
              </div>

              {desgloseTributario && desgloseTributario.totalRetenciones > 0 && (
                <div className="mt-2 p-2.5 rounded-xl bg-bg/60 border border-border space-y-1 text-[11px]">
                  <p className="font-semibold text-text-muted uppercase tracking-wider text-[10px]">
                    Retenciones practicadas por adquirente (RUT)
                  </p>
                  {desgloseTributario.reteFuente > 0 && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-300">
                      <span>(-) ReteFuente compras (2.5%):</span>
                      <span className="font-mono tabular-nums">-${desgloseTributario.reteFuente.toLocaleString('es-CO')}</span>
                    </div>
                  )}
                  {desgloseTributario.reteIva > 0 && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-300">
                      <span>(-) ReteIVA Gran Contrib. (15%):</span>
                      <span className="font-mono tabular-nums">-${desgloseTributario.reteIva.toLocaleString('es-CO')}</span>
                    </div>
                  )}
                  {desgloseTributario.reteIca > 0 && (
                    <div className="flex justify-between text-amber-700 dark:text-amber-300">
                      <span>(-) ReteICA ({desgloseTributario.tarifaReteIcaPorMil}‰):</span>
                      <span className="font-mono tabular-nums">-${desgloseTributario.reteIca.toLocaleString('es-CO')}</span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold text-text pt-1 border-t border-border">
                    <span>Neto efectivo a recaudar:</span>
                    <span className="font-mono tabular-nums text-green-600 dark:text-green-400">
                      ${desgloseTributario.netoAPagar.toLocaleString('es-CO')}
                    </span>
                  </div>
                </div>
              )}
            </div>

            {excedeCupoDisponible && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200 text-[11px] font-sans">
                El total supera el cupo de crédito disponible ($
                {(clienteSeleccionado?.cupoCreditoDisponible ?? 0).toLocaleString('es-CO')} COP). Ajusta los productos o selecciona Transferencia.
              </div>
            )}

            {errorFactura && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-700 dark:text-red-300 text-[11px] font-sans">
                {errorFactura}
              </div>
            )}

            <button
              type="button"
              disabled={isSubmitting || items.length === 0 || !clienteSeleccionado || excedeCupoDisponible}
              onClick={onEnviarCotizacion}
              className={`pointer-coarse:min-h-11 w-full py-2.5 px-4 rounded-xl font-sans font-medium text-xs transition-all cursor-pointer shadow-sm shadow-brand-600/30 flex items-center justify-center gap-2 ${
                isSubmitting || items.length === 0 || !clienteSeleccionado || excedeCupoDisponible
                  ? 'superficie-control text-text-muted opacity-50 cursor-not-allowed shadow-none'
                  : 'bg-gradient-to-b from-brand-500 to-brand-600 hover:from-brand-600 hover:to-brand-700 text-btn-primario-texto'
              }`}
            >
              {isSubmitting ? 'Enviando cotización...' : 'Enviar cotización a aval'}
            </button>
          </div>
        </div>
      </Tarjeta>
    </aside>
  );
}
