'use client';

/**
 * /admin-sucursal/transferencias — Traslado atómico de mercancía entre sucursales (RF-ADM-B18)
 * e historial dedicado de movimientos enviados y recibidos por la sede.
 */

import React, { useCallback } from 'react';
import Link from 'next/link';
import { RefreshCw, History, ShieldAlert } from 'lucide-react';
import { PERMISSIONS } from '@inventa/contracts';
import { usePermissions } from '@/features/autenticacion';
import {
  PageHeader,
  LoadingState,
  ErrorState,
  EmptyState,
  Insignia,
  TransferForm,
  TransferResultCard,
  TransferMovementsSection,
} from '@/features/admin-sucursal/components';
import {
  useTransferenciaMercancia,
  useMovimientosTransferencia,
  type EjecutarTransferenciaInput,
} from '@/features/admin-sucursal/hooks';

export default function AdminSucursalTransferenciasPage() {
  const { usuario, tienePermiso } = usePermissions();

  const sucursalOrigenId = usuario?.sucursalId ?? null;
  const sucursalOrigenNombre =
    usuario?.sucursalNombre || (sucursalOrigenId ? `Sucursal #${sucursalOrigenId}` : 'Sin sede');
  const puedeTransferir = tienePermiso(PERMISSIONS.INVENTARIO_REGISTRAR_MOVIMIENTO);
  const sedeActivaId = puedeTransferir ? sucursalOrigenId : null;

  const {
    destinos,
    productosDisponibles,
    isLoading,
    errorCarga,
    isSubmitting,
    errorTransferencia,
    ultimoResultado,
    recargarDatos,
    ejecutarTransferencia,
    limpiarResultado,
    limpiarError,
  } = useTransferenciaMercancia(sedeActivaId);

  const {
    movimientos,
    total: totalMovimientos,
    page: paginaMovimientos,
    totalPages: totalPaginasMovimientos,
    direccion,
    setDireccion,
    busqueda: busquedaMovimientos,
    setBusqueda: setBusquedaMovimientos,
    rangoFecha,
    setRangoFecha,
    setPage: setPaginaMovimientos,
    isLoading: isLoadingMovimientos,
    error: errorMovimientos,
    recargarMovimientos,
  } = useMovimientosTransferencia(sedeActivaId);

  const handleConfirmarTransferencia = useCallback(
    async (input: EjecutarTransferenciaInput) => {
      const res = await ejecutarTransferencia(input);
      if (res.ok) {
        setPaginaMovimientos(1);
        await recargarMovimientos();
      }
      return res;
    },
    [ejecutarTransferencia, recargarMovimientos, setPaginaMovimientos],
  );

  const handleRecargarTodo = useCallback(() => {
    void recargarDatos();
    void recargarMovimientos();
  }, [recargarDatos, recargarMovimientos]);

  if (!puedeTransferir) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Transferencias de mercancía"
          description="Traslado de existencias entre sucursales activas."
        />
        <EmptyState
          icon={<ShieldAlert className="w-5 h-5" />}
          title="Acceso restringido"
          description="Tu rol o plan actual no incluye el permiso para registrar movimientos y transferencias de inventario."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Transferencias de mercancía"
        description="Envía stock desde tu sede hacia otra sucursal activa y lleva control de todos los traslados enviados y recibidos."
        badge={
          <Insignia variante="info" tamano="sm">
            {sucursalOrigenNombre}
          </Insignia>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/admin-sucursal/inventario/movimientos"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl superficie-control text-xs font-medium text-text hover:border-brand-500/40 transition-colors pointer-coarse:min-h-11"
            >
              <History className="w-3.5 h-3.5 text-brand-500" />
              <span>Kardex general</span>
            </Link>

            <button
              type="button"
              onClick={handleRecargarTodo}
              disabled={isLoading || isSubmitting || isLoadingMovimientos}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl superficie-control text-xs font-medium text-text hover:border-brand-500/40 transition-colors cursor-pointer disabled:opacity-50 pointer-coarse:min-h-11"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-brand-500 ${
                  isLoading || isLoadingMovimientos ? 'animate-spin' : ''
                }`}
              />
              <span>Actualizar</span>
            </button>
          </div>
        }
      />

      {isLoading ? (
        <LoadingState rows={5} title="Cargando sucursales destino y stock disponible..." />
      ) : errorCarga ? (
        <ErrorState
          title="No fue posible cargar los datos de transferencia"
          message={errorCarga}
          onRetry={handleRecargarTodo}
        />
      ) : (
        <div className="space-y-6">
          {ultimoResultado && (
            <TransferResultCard
              resultado={ultimoResultado}
              sucursalOrigenNombre={sucursalOrigenNombre}
              onDismiss={limpiarResultado}
            />
          )}

          {sucursalOrigenId !== null && (
            <TransferForm
              sucursalOrigenId={sucursalOrigenId}
              sucursalOrigenNombre={sucursalOrigenNombre}
              destinos={destinos}
              productosDisponibles={productosDisponibles}
              isSubmitting={isSubmitting}
              errorExterno={errorTransferencia}
              onLimpiarErrorExterno={limpiarError}
              onConfirmar={handleConfirmarTransferencia}
            />
          )}

          {/* Apartado de movimientos de transferencia (enviados y recibidos) */}
          <TransferMovementsSection
            movimientos={movimientos}
            total={totalMovimientos}
            page={paginaMovimientos}
            totalPages={totalPaginasMovimientos}
            direccion={direccion}
            onCambiarDireccion={setDireccion}
            busqueda={busquedaMovimientos}
            onCambiarBusqueda={setBusquedaMovimientos}
            rangoFecha={rangoFecha}
            onCambiarRangoFecha={setRangoFecha}
            onPageChange={setPaginaMovimientos}
            isLoading={isLoadingMovimientos}
            error={errorMovimientos}
            onRecargar={() => void recargarMovimientos()}
          />
        </div>
      )}
    </div>
  );
}
