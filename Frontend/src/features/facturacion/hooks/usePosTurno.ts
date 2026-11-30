'use client';

/**
 * usePosTurno.ts — Hook de gestión del ciclo de vida del Turno de Caja (Apertura, Arqueo, Cierre).
 *
 * Contrato del hook:
 * - Recibe `service: IPosService = posService` por inyección de dependencias (DIP).
 * - Expone estado reactivo de turno activo, banderas de operación (`isLoading`, `isSubmitting`),
 *   mensajes de error normalizados (`extraerMensajeError`) y `limpiarError()`.
 */

import { useState, useEffect, useCallback } from 'react';
import { posService } from '../api/pos.service';
import type { IPosService } from '../api/pos.interface';
import type { TurnoCajaDto } from '../types/pos.types';
import { extraerMensajeError } from '../lib/pos.errors';

export function usePosTurno(service: IPosService = posService) {
  const [turnoActivo, setTurnoActivo] = useState<TurnoCajaDto | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Acumuladores operativos en memoria de la sesión activa del turno
  const [ventasEfectivoTurno, setVentasEfectivoTurno] = useState<number>(0);
  const [ventasOtrosMediosTurno, setVentasOtrosMediosTurno] = useState<number>(0);
  const [cantidadFacturasTurno, setCantidadFacturasTurno] = useState<number>(0);

  const limpiarError = useCallback(() => {
    setError(null);
  }, []);

  /**
   * Consulta al backend si el cajero autenticado tiene un turno abierto.
   */
  const cargarTurnoActual = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const turno = await service.obtenerTurnoActual();
      setTurnoActivo(turno);
    } catch (err: unknown) {
      const msg = extraerMensajeError(err, 'Error al verificar el estado del turno de caja.');
      setError(msg);
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  useEffect(() => {
    void cargarTurnoActual();
  }, [cargarTurnoActual]);

  /**
   * Abre un nuevo turno con el fondo inicial declarado.
   */
  const abrirTurno = useCallback(
    async (fondoInicial: number): Promise<TurnoCajaDto> => {
      if (!Number.isFinite(fondoInicial) || fondoInicial < 0) {
        const msg = 'El fondo inicial no puede ser un valor negativo.';
        setError(msg);
        throw new Error(msg);
      }

      setIsSubmitting(true);
      setError(null);
      try {
        const nuevoTurno = await service.abrirTurno(fondoInicial);
        setTurnoActivo(nuevoTurno);
        setVentasEfectivoTurno(0);
        setVentasOtrosMediosTurno(0);
        setCantidadFacturasTurno(0);
        return nuevoTurno;
      } catch (err: unknown) {
        const msg = extraerMensajeError(err, 'No se pudo abrir el turno de caja.');
        setError(msg);
        throw new Error(msg);
      } finally {
        setIsSubmitting(false);
      }
    },
    [service],
  );

  /**
   * Cierra el turno activo con el arqueo de fondo final en efectivo.
   */
  const cerrarTurno = useCallback(
    async (fondoFinalDeclarado: number): Promise<TurnoCajaDto> => {
      if (!turnoActivo) {
        const msg = 'No hay ningún turno abierto para cerrar.';
        setError(msg);
        throw new Error(msg);
      }

      if (!Number.isFinite(fondoFinalDeclarado) || fondoFinalDeclarado < 0) {
        const msg = 'El monto contado en caja no puede ser negativo.';
        setError(msg);
        throw new Error(msg);
      }

      setIsSubmitting(true);
      setError(null);
      try {
        const turnoCerrado = await service.cerrarTurno(turnoActivo.id, fondoFinalDeclarado);
        setTurnoActivo(null);
        return turnoCerrado;
      } catch (err: unknown) {
        const msg = extraerMensajeError(err, 'No se pudo cerrar el turno de caja.');
        setError(msg);
        throw new Error(msg);
      } finally {
        setIsSubmitting(false);
      }
    },
    [service, turnoActivo],
  );

  /**
   * Registra contablemente en el estado local del turno una venta recién emitida.
   */
  const registrarVentaEnTurno = useCallback((montoEfectivo: number, montoOtros: number) => {
    setVentasEfectivoTurno((prev) => prev + montoEfectivo);
    setVentasOtrosMediosTurno((prev) => prev + montoOtros);
    setCantidadFacturasTurno((prev) => prev + 1);
  }, []);

  const efectivoEsperadoEnCaja = (turnoActivo?.fondoInicial ?? 0) + ventasEfectivoTurno;

  return {
    turnoActivo,
    tieneTurnoAbierto: Boolean(turnoActivo && turnoActivo.estado === 'abierto'),
    isLoading,
    isSubmitting,
    error,
    limpiarError,
    ventasEfectivoTurno,
    ventasOtrosMediosTurno,
    cantidadFacturasTurno,
    efectivoEsperadoEnCaja,
    cargarTurnoActual,
    abrirTurno,
    cerrarTurno,
    registrarVentaEnTurno,
  };
}
