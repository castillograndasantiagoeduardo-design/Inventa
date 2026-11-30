'use client';

/**
 * usePosClientes.ts — Hook de selección, búsqueda y creación de clientes en la terminal POS.
 *
 * Contrato del hook:
 * - Recibe `service: IPosService = posService` por inyección de dependencias (DIP).
 * - Filtra por `MIN_CARACTERES_BUSQUEDA_CLIENTE` y aplica debounce con `DEBOUNCE_BUSQUEDA_CLIENTE_MS`.
 * - Descarta respuestas fuera de orden mediante `requestIdRef`.
 * - Expone `error`, `busquedaRealizada`, `terminoValido` y `limpiarError()` para diferenciar estados en UI.
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import { posService } from '../api/pos.service';
import type { IPosService } from '../api/pos.interface';
import type { ClienteDto, CrearClienteInput } from '../types/pos.types';
import {
  MIN_CARACTERES_BUSQUEDA_CLIENTE,
  DEBOUNCE_BUSQUEDA_CLIENTE_MS,
} from '../lib/pos.constants';
import { extraerMensajeError } from '../lib/pos.errors';

export function usePosClientes(service: IPosService = posService) {
  const [clienteSeleccionado, setClienteSeleccionado] = useState<ClienteDto | null>(null);
  const [clientesEncontrados, setClientesEncontrados] = useState<ClienteDto[]>([]);
  const [terminoBusqueda, setTerminoBusqueda] = useState<string>('');
  const [isBuscando, setIsBuscando] = useState<boolean>(false);
  const [isCreando, setIsCreando] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [busquedaRealizada, setBusquedaRealizada] = useState<boolean>(false);

  const requestIdRef = useRef<number>(0);

  const terminoLimpio = terminoBusqueda.trim();
  const terminoValido = terminoLimpio.length >= MIN_CARACTERES_BUSQUEDA_CLIENTE;

  const limpiarError = useCallback(() => {
    setError(null);
  }, []);

  /**
   * Busca clientes en el directorio de la empresa cuando hay un término válido.
   */
  const buscarClientes = useCallback(
    async (texto?: string) => {
      const consulta = (texto ?? '').trim();
      if (consulta.length < MIN_CARACTERES_BUSQUEDA_CLIENTE) {
        requestIdRef.current += 1;
        setClientesEncontrados([]);
        setIsBuscando(false);
        setBusquedaRealizada(false);
        return;
      }

      const currentRequestId = ++requestIdRef.current;
      setIsBuscando(true);
      setError(null);

      try {
        const resultados = await service.buscarClientes(consulta);
        if (currentRequestId !== requestIdRef.current) return;
        setClientesEncontrados(resultados);
        setBusquedaRealizada(true);
      } catch (err: unknown) {
        if (currentRequestId !== requestIdRef.current) return;
        const msg = extraerMensajeError(err, 'No fue posible consultar el directorio de clientes.');
        setError(msg);
        setClientesEncontrados([]);
        setBusquedaRealizada(true);
      } finally {
        if (currentRequestId === requestIdRef.current) {
          setIsBuscando(false);
        }
      }
    },
    [service],
  );

  // Búsqueda con debounce y protección contra respuestas obsoletas
  useEffect(() => {
    if (!terminoValido) {
      requestIdRef.current += 1;
      setClientesEncontrados([]);
      setIsBuscando(false);
      setBusquedaRealizada(false);
      return;
    }

    const timer = setTimeout(() => {
      void buscarClientes(terminoLimpio);
    }, DEBOUNCE_BUSQUEDA_CLIENTE_MS);

    return () => clearTimeout(timer);
  }, [terminoLimpio, terminoValido, buscarClientes]);

  /**
   * Registra un nuevo cliente de mostrador (siempre B2C en la terminal POS)
   * y lo asigna inmediatamente a la venta en curso.
   */
  const crearYSeleccionarCliente = useCallback(
    async (input: CrearClienteInput): Promise<ClienteDto> => {
      setIsCreando(true);
      setError(null);
      try {
        const payloadMostrador: CrearClienteInput = {
          ...input,
          tipoCliente: 'B2C',
        };
        const { cliente } = await service.crearCliente(payloadMostrador);
        setClienteSeleccionado(cliente);
        return cliente;
      } catch (err: unknown) {
        const msg = extraerMensajeError(err, 'Error al registrar el cliente de mostrador.');
        setError(msg);
        throw new Error(msg);
      } finally {
        setIsCreando(false);
      }
    },
    [service],
  );

  const seleccionarCliente = useCallback((cliente: ClienteDto) => {
    setClienteSeleccionado(cliente);
  }, []);

  const limpiarCliente = useCallback(() => {
    setClienteSeleccionado(null);
  }, []);

  return {
    clienteSeleccionado,
    clientesEncontrados,
    terminoBusqueda,
    setTerminoBusqueda,
    terminoValido,
    busquedaRealizada,
    isBuscando,
    isCreando,
    error,
    limpiarError,
    seleccionarCliente,
    limpiarCliente,
    buscarClientes,
    crearYSeleccionarCliente,
  };
}
