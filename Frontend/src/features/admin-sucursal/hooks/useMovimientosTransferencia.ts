'use client';

/**
 * useMovimientosTransferencia.ts — Hook reactivo para consultar y filtrar el historial
 * de movimientos de transferencia (enviados y recibidos) de la sucursal activa.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { branchInventoryService } from '../api/branch-inventory.service';
import type { IBranchInventoryService } from '../api/branch-inventory.interface';
import type {
  DireccionMovimientoTransferencia,
  MovimientoTransferenciaItem,
} from '../types/branch-inventory.types';
import { traducirErrorTransferencia } from './useTransferenciaMercancia';

export type RangoFechaTransferencia = 'todos' | 'hoy' | '7d' | '30d';

const LIMITE_POR_PAGINA = 10;
const DEBOUNCE_BUSQUEDA_MS = 280;

function calcularFechasRango(rango: RangoFechaTransferencia): {
  desde?: string;
  hasta?: string;
} {
  if (rango === 'todos') return {};
  const hoy = new Date();
  const formatear = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const hasta = formatear(hoy);
  if (rango === 'hoy') {
    return { desde: hasta, hasta };
  }

  const inicio = new Date(hoy);
  inicio.setDate(inicio.getDate() - (rango === '7d' ? 7 : 30));
  return { desde: formatear(inicio), hasta };
}

export function useMovimientosTransferencia(
  sucursalId: number | null,
  service: IBranchInventoryService = branchInventoryService,
) {
  const [direccion, setDireccionState] = useState<DireccionMovimientoTransferencia>('todas');
  const [busqueda, setBusquedaState] = useState<string>('');
  const [busquedaDebounced, setBusquedaDebounced] = useState<string>('');
  const [rangoFecha, setRangoFechaState] = useState<RangoFechaTransferencia>('todos');
  const [page, setPage] = useState<number>(1);

  const [movimientos, setMovimientos] = useState<MovimientoTransferenciaItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const requestIdRef = useRef<number>(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setBusquedaDebounced(busqueda.trim());
      setPage(1);
    }, DEBOUNCE_BUSQUEDA_MS);
    return () => clearTimeout(timer);
  }, [busqueda]);

  const setDireccion = useCallback((nueva: DireccionMovimientoTransferencia) => {
    setDireccionState(nueva);
    setPage(1);
  }, []);

  const setRangoFecha = useCallback((nuevo: RangoFechaTransferencia) => {
    setRangoFechaState(nuevo);
    setPage(1);
  }, []);

  const setBusqueda = useCallback((valor: string) => {
    setBusquedaState(valor);
  }, []);

  const cargarMovimientos = useCallback(async () => {
    if (!sucursalId) {
      setMovimientos([]);
      setTotal(0);
      setIsLoading(false);
      return;
    }

    const currentRequestId = ++requestIdRef.current;
    setIsLoading(true);
    setError(null);

    try {
      const { desde, hasta } = calcularFechasRango(rangoFecha);
      const res = await service.listarMovimientosTransferencia({
        sucursalId,
        direccion,
        texto: busquedaDebounced || undefined,
        desde,
        hasta,
        limit: LIMITE_POR_PAGINA,
        offset: (page - 1) * LIMITE_POR_PAGINA,
      });

      if (currentRequestId !== requestIdRef.current) return;
      setMovimientos(res.items);
      setTotal(res.total);
    } catch (err: unknown) {
      if (currentRequestId !== requestIdRef.current) return;
      setError(traducirErrorTransferencia(err));
      setMovimientos([]);
      setTotal(0);
    } finally {
      if (currentRequestId === requestIdRef.current) {
        setIsLoading(false);
      }
    }
  }, [sucursalId, service, direccion, busquedaDebounced, rangoFecha, page]);

  useEffect(() => {
    void cargarMovimientos();
  }, [cargarMovimientos]);

  const totalPages = Math.max(1, Math.ceil(total / LIMITE_POR_PAGINA));

  return {
    movimientos,
    total,
    page,
    totalPages,
    limit: LIMITE_POR_PAGINA,
    direccion,
    setDireccion,
    busqueda,
    setBusqueda,
    rangoFecha,
    setRangoFecha,
    setPage,
    isLoading,
    error,
    recargarMovimientos: cargarMovimientos,
  };
}
