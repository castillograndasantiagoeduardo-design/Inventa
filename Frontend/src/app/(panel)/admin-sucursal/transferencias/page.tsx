'use client';

/**
 * /admin-sucursal/transferencias — Traslado atómico de mercancía entre sucursales (RF-ADM-B18).
 *
 * Permite al Administrador de Sucursal transferir existencias desde su sede asignada
 * hacia cualquier otra sucursal activa, con actualización en vivo del inventario y
 * enlace directo al Kardex del producto transferido.
 */

import React from 'react';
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
} from '@/features/admin-sucursal/components';
import { useTransferenciaMercancia } from '@/features/admin-sucursal/hooks';

export default function AdminSucursalTransferenciasPage() {
  const { usuario, tienePermiso } = usePermissions();

  const sucursalOrigenId = usuario?.sucursalId ?? null;
  const sucursalOrigenNombre =
    usuario?.sucursalNombre || (sucursalOrigenId ? `Sucursal #${sucursalOrigenId}` : 'Sin sede');
  const puedeTransferir = tienePermiso(PERMISSIONS.INVENTARIO_REGISTRAR_MOVIMIENTO);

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
  } = useTransferenciaMercancia(puedeTransferir ? sucursalOrigenId : null);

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
        description="Envía stock desde tu sede hacia otra sucursal activa con registro atómico en el Kardex."
        badge={
          <Insignia variante="info" tamano="sm">
            {sucursalOrigenNombre}
          </Insignia>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/admin-sucursal/inventario/movimientos"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl superficie-control text-xs font-medium text-text hover:border-brand-500/40 transition-colors"
            >
              <History className="w-3.5 h-3.5 text-brand-500" />
              <span>Ver Kardex</span>
            </Link>

            <button
              type="button"
              onClick={() => void recargarDatos()}
              disabled={isLoading || isSubmitting}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl superficie-control text-xs font-medium text-text hover:border-brand-500/40 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-brand-500 ${isLoading ? 'animate-spin' : ''}`} />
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
          onRetry={() => void recargarDatos()}
        />
      ) : (
        <div className="space-y-5">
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
              onConfirmar={ejecutarTransferencia}
            />
          )}
        </div>
      )}
    </div>
  );
}
