'use client';

/**
 * TransferMovementsSection.tsx — Apartado de trazabilidad y control de movimientos
 * de transferencia entre sucursales (enviados y recibidos) para Admin de Sucursal.
 */

import React from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRight,
  Search,
  X,
  RefreshCw,
  ExternalLink,
  ArrowLeftRight,
} from 'lucide-react';
import { Tarjeta } from '../Tarjeta';
import { Insignia } from '../Insignia';
import { Pagination } from '../shared/Pagination';
import { LoadingState, EmptyState, ErrorState } from '../shared/States';
import type {
  DireccionMovimientoTransferencia,
  MovimientoTransferenciaItem,
} from '../../types/branch-inventory.types';
import type { RangoFechaTransferencia } from '../../hooks/useMovimientosTransferencia';
import { TablaDesplazable } from '@/components/ui/TablaDesplazable';

export interface TransferMovementsSectionProps {
  movimientos: MovimientoTransferenciaItem[];
  total: number;
  page: number;
  totalPages: number;
  direccion: DireccionMovimientoTransferencia;
  onCambiarDireccion: (dir: DireccionMovimientoTransferencia) => void;
  busqueda: string;
  onCambiarBusqueda: (valor: string) => void;
  rangoFecha: RangoFechaTransferencia;
  onCambiarRangoFecha: (rango: RangoFechaTransferencia) => void;
  onPageChange: (page: number) => void;
  isLoading: boolean;
  error: string | null;
  onRecargar: () => void;
}

const formateadorCantidad = new Intl.NumberFormat('es-CO');

const OPCIONES_DIRECCION: ReadonlyArray<{
  id: DireccionMovimientoTransferencia;
  etiqueta: string;
}> = [
  { id: 'todas', etiqueta: 'Todos' },
  { id: 'enviadas', etiqueta: 'Enviados' },
  { id: 'recibidas', etiqueta: 'Recibidos' },
];

const OPCIONES_RANGO: ReadonlyArray<{
  id: RangoFechaTransferencia;
  etiqueta: string;
}> = [
  { id: 'todos', etiqueta: 'Todo' },
  { id: 'hoy', etiqueta: 'Hoy' },
  { id: '7d', etiqueta: '7 días' },
  { id: '30d', etiqueta: '30 días' },
];

function formatearFechaHora(fecha: string | Date): { dia: string; hora: string } {
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  if (Number.isNaN(d.getTime())) {
    return { dia: '—', hora: '' };
  }
  return {
    dia: d.toLocaleDateString('es-CO', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }),
    hora: d.toLocaleTimeString('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}

export function TransferMovementsSection({
  movimientos,
  total,
  page,
  totalPages,
  direccion,
  onCambiarDireccion,
  busqueda,
  onCambiarBusqueda,
  rangoFecha,
  onCambiarRangoFecha,
  onPageChange,
  isLoading,
  error,
  onRecargar,
}: TransferMovementsSectionProps) {
  return (
    <section
      id="movimientos-transferencias"
      aria-labelledby="titulo-movimientos-transferencias"
      className="space-y-4"
    >
      <Tarjeta className="p-0 overflow-hidden">
        {/* Cabecera del apartado y barra de filtros */}
        <div className="p-5 sm:p-6 border-b border-border space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-brand-500/15 border border-brand-500/30 text-brand-600 dark:text-brand-300 flex items-center justify-center shrink-0">
                <ArrowLeftRight className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="titulo-movimientos-transferencias"
                    className="text-base font-titulos font-semibold text-text"
                  >
                    Movimientos de transferencias
                  </h2>
                  <Insignia variante="neutral" tamano="sm">
                    <span className="tabular-nums">
                      {formateadorCantidad.format(total)} registro(s)
                    </span>
                  </Insignia>
                </div>
                <p className="text-xs font-sans text-text-muted mt-0.5">
                  Control histórico de mercancía enviada a otras sedes y recibida en esta bodega.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onRecargar}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl superficie-control text-xs font-medium text-text hover:border-brand-500/40 transition-colors cursor-pointer disabled:opacity-50 pointer-coarse:min-h-11"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-brand-500 ${isLoading ? 'animate-spin' : ''}`}
              />
              <span>Refrescar historial</span>
            </button>
          </div>

          {/* Controles de filtro: Dirección, Rango de fechas y Búsqueda */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              {/* Selector segmentado de dirección */}
              <div
                role="group"
                aria-label="Filtrar por dirección de transferencia"
                className="inline-flex items-center p-1 rounded-xl superficie-control"
              >
                {OPCIONES_DIRECCION.map((op) => {
                  const activo = direccion === op.id;
                  return (
                    <button
                      key={op.id}
                      type="button"
                      onClick={() => onCambiarDireccion(op.id)}
                      className={`pointer-coarse:min-h-11 px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        activo
                          ? 'bg-brand-600 text-btn-primario-texto shadow-sm'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      {op.etiqueta}
                    </button>
                  );
                })}
              </div>

              {/* Selector rápido de período */}
              <div
                role="group"
                aria-label="Filtrar por período"
                className="inline-flex items-center p-1 rounded-xl superficie-control"
              >
                {OPCIONES_RANGO.map((r) => {
                  const activo = rangoFecha === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onCambiarRangoFecha(r.id)}
                      className={`pointer-coarse:min-h-11 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                        activo
                          ? 'bg-brand-500/15 text-brand-600 dark:text-brand-300'
                          : 'text-text-muted hover:text-text'
                      }`}
                    >
                      {r.etiqueta}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Buscador por producto o SKU */}
            <div className="relative w-full lg:w-72">
              <Search className="w-4 h-4 text-text-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => onCambiarBusqueda(e.target.value)}
                placeholder="Filtrar por producto o SKU..."
                aria-label="Filtrar movimientos por producto o SKU"
                className="panel-input pl-10 pr-9 text-xs"
              />
              {busqueda && (
                <button
                  type="button"
                  onClick={() => onCambiarBusqueda('')}
                  aria-label="Limpiar filtro de búsqueda"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-text cursor-pointer pointer-coarse:min-h-11"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Contenido: Carga / Error / Vacío / Tabla */}
        {isLoading ? (
          <div className="p-6">
            <LoadingState rows={4} title="Cargando movimientos de transferencia..." />
          </div>
        ) : error ? (
          <div className="p-6">
            <ErrorState
              title="No se pudo cargar el historial de transferencias"
              message={error}
              onRetry={onRecargar}
            />
          </div>
        ) : movimientos.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={<ArrowLeftRight className="w-5 h-5" />}
              title="Sin movimientos de transferencia"
              description={
                busqueda || direccion !== 'todas' || rangoFecha !== 'todos'
                  ? 'No se encontraron traslados con los filtros seleccionados.'
                  : 'Cuando envíes o recibas mercancía entre sucursales, cada movimiento aparecerá registrado aquí.'
              }
            />
          </div>
        ) : (
          <>
            <TablaDesplazable etiqueta="Movimientos de transferencia">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-border text-[11px] font-medium uppercase tracking-wider text-text-muted bg-brand-500/[0.03]">
                    <th className="py-3 px-4">Fecha</th>
                    <th className="py-3 px-4">Movimiento</th>
                    <th className="py-3 px-4">Producto</th>
                    <th className="py-3 px-4">Ruta entre sedes</th>
                    <th className="py-3 px-4 text-right">Cantidad</th>
                    <th className="py-3 px-4">Responsable / Motivo</th>
                    <th className="py-3 px-4 text-right">Kardex</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {movimientos.map((mov) => {
                    const esEnviada = mov.direccion === 'enviada';
                    const { dia, hora } = formatearFechaHora(mov.fecha);
                    const kardexUrl = `/admin-sucursal/inventario/movimientos?productoId=${encodeURIComponent(
                      mov.productoId,
                    )}`;

                    return (
                      <tr
                        key={mov.id}
                        className="hover:bg-brand-500/[0.04] transition-colors"
                      >
                        {/* Fecha */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-medium text-text block tabular-nums">{dia}</span>
                          <span className="text-[11px] font-mono text-text-muted tabular-nums">
                            {hora}
                          </span>
                        </td>

                        {/* Tipo / Dirección */}
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <Insignia
                            variante={esEnviada ? 'warning' : 'success'}
                            tamano="sm"
                          >
                            <span className="inline-flex items-center gap-1">
                              {esEnviada ? (
                                <ArrowUpRight className="w-3.5 h-3.5" />
                              ) : (
                                <ArrowDownLeft className="w-3.5 h-3.5" />
                              )}
                              <span>{esEnviada ? 'Enviada' : 'Recibida'}</span>
                            </span>
                          </Insignia>
                        </td>

                        {/* Producto */}
                        <td className="py-3.5 px-4 max-w-[220px]">
                          <p className="font-medium text-text truncate" title={mov.productoNombre}>
                            {mov.productoNombre}
                          </p>
                          {mov.productoSku && (
                            <span className="text-[11px] font-mono text-text-muted block truncate">
                              {mov.productoSku}
                            </span>
                          )}
                        </td>

                        {/* Ruta Origen -> Destino */}
                        <td className="py-3.5 px-4">
                          <div className="inline-flex items-center gap-1.5 text-xs">
                            <span
                              className={`truncate max-w-[125px] ${
                                esEnviada ? 'font-semibold text-text' : 'text-text-muted'
                              }`}
                              title={mov.sucursalOrigenNombre}
                            >
                              {mov.sucursalOrigenNombre}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5 text-brand-500 shrink-0" />
                            <span
                              className={`truncate max-w-[125px] ${
                                !esEnviada ? 'font-semibold text-text' : 'text-text-muted'
                              }`}
                              title={mov.sucursalDestinoNombre}
                            >
                              {mov.sucursalDestinoNombre}
                            </span>
                          </div>
                        </td>

                        {/* Cantidad */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <span
                            className={`font-mono font-semibold text-sm tabular-nums ${
                              esEnviada
                                ? 'text-text'
                                : 'text-emerald-600 dark:text-emerald-400'
                            }`}
                          >
                            {esEnviada ? '-' : '+'}
                            {formateadorCantidad.format(mov.cantidad)} uds
                          </span>
                        </td>

                        {/* Responsable y Motivo */}
                        <td className="py-3.5 px-4 max-w-[230px]">
                          <span className="text-text font-medium block truncate">
                            {mov.usuarioNombre || 'Operador del sistema'}
                          </span>
                          <span
                            className="text-[11px] text-text-muted block truncate"
                            title={mov.observacion || 'Sin observación adicional'}
                          >
                            {mov.observacion || 'Sin observación adicional'}
                          </span>
                        </td>

                        {/* Enlace al Kardex del producto */}
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <Link
                            href={kardexUrl}
                            title="Ver producto en Kardex general"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg superficie-control hover:border-brand-500/40 text-[11px] font-medium text-brand-600 dark:text-brand-300 transition-colors pointer-coarse:min-h-11"
                          >
                            <span>Kardex</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </TablaDesplazable>

            {totalPages > 1 && (
              <Pagination
                page={page}
                totalPages={totalPages}
                total={total}
                onPageChange={onPageChange}
              />
            )}
          </>
        )}
      </Tarjeta>
    </section>
  );
}
