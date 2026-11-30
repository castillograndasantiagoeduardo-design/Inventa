'use client';

/**
 * usePosCobro.ts — Hook de liquidación de pagos y emisión transaccional de facturas en POS.
 *
 * Contrato del hook:
 * - Recibe `service: IPosService = posService` por inyección de dependencias (DIP).
 * - Calcula cambio (`calcularCambio`), faltante (`calcularFaltante`) y validez (`esPagoValido`).
 * - Expone `limpiarError()` y validación previa al envío de `confirmarYEmitirFactura`.
 */

import { useState, useCallback } from 'react';
import { posService } from '../api/pos.service';
import type { IPosService } from '../api/pos.interface';
import type {
  ItemCarritoPos,
  MedioPago,
  PagoFacturaInput,
  FacturaDto,
  ClienteDto,
} from '../types/pos.types';
import { extraerMensajeError } from '../lib/pos.errors';

export function usePosCobro(service: IPosService = posService) {
  const [medioPagoSeleccionado, setMedioPagoSeleccionado] = useState<MedioPago>('efectivo');
  const [montoEfectivoRecibido, setMontoEfectivoRecibido] = useState<number>(0);
  const [referenciaTarjeta, setReferenciaTarjeta] = useState<string>('');
  const [referenciaTransferencia, setReferenciaTransferencia] = useState<string>('');
  const [isEmitiendo, setIsEmitiendo] = useState<boolean>(false);
  const [errorEmision, setErrorEmision] = useState<string | null>(null);
  const [ultimaFacturaEmitida, setUltimaFacturaEmitida] = useState<FacturaDto | null>(null);
  const [ultimoCambioEntregado, setUltimoCambioEntregado] = useState<number>(0);

  const limpiarError = useCallback(() => {
    setErrorEmision(null);
  }, []);

  /**
   * Calcula el cambio/devuelta que debe entregarse al cliente.
   */
  const calcularCambio = useCallback(
    (totalVenta: number): number => {
      if (medioPagoSeleccionado !== 'efectivo') return 0;
      return Math.max(0, montoEfectivoRecibido - totalVenta);
    },
    [medioPagoSeleccionado, montoEfectivoRecibido],
  );

  /**
   * Calcula el monto faltante para cubrir el total de la venta en efectivo.
   */
  const calcularFaltante = useCallback(
    (totalVenta: number): number => {
      if (medioPagoSeleccionado !== 'efectivo') return 0;
      return Math.max(0, totalVenta - montoEfectivoRecibido);
    },
    [medioPagoSeleccionado, montoEfectivoRecibido],
  );

  /**
   * Verifica si el pago configurado cubre el total de la factura.
   */
  const esPagoValido = useCallback(
    (totalVenta: number): boolean => {
      if (totalVenta <= 0) return false;
      if (medioPagoSeleccionado === 'efectivo') {
        return montoEfectivoRecibido >= totalVenta;
      }
      return true;
    },
    [medioPagoSeleccionado, montoEfectivoRecibido],
  );

  /**
   * Suma un billete o denominación rápida al monto de efectivo recibido.
   */
  const agregarDenominacionEfectivo = useCallback((denominacion: number) => {
    setMontoEfectivoRecibido((prev) => prev + denominacion);
  }, []);

  /**
   * Reinicia el formulario de pago para una nueva venta.
   */
  const reiniciarFormularioCobro = useCallback((totalPorDefecto = 0) => {
    setMedioPagoSeleccionado('efectivo');
    setMontoEfectivoRecibido(totalPorDefecto);
    setReferenciaTarjeta('');
    setReferenciaTransferencia('');
    setErrorEmision(null);
  }, []);

  /**
   * Emite la factura en el backend con validación transaccional de stock y pagos.
   */
  const confirmarYEmitirFactura = useCallback(
    async (params: {
      cliente: ClienteDto;
      items: ItemCarritoPos[];
      totalVenta: number;
    }): Promise<{ factura: FacturaDto; montoEfectivo: number; montoOtros: number; cambio: number }> => {
      const { cliente, items, totalVenta } = params;

      if (!cliente?.id) {
        const msg = 'Selecciona un cliente antes de emitir la factura.';
        setErrorEmision(msg);
        throw new Error(msg);
      }

      if (items.length === 0) {
        const msg = 'El carrito de venta está vacío.';
        setErrorEmision(msg);
        throw new Error(msg);
      }

      if (!esPagoValido(totalVenta)) {
        const msg = 'El monto recibido en efectivo es insuficiente para cubrir el total de la venta.';
        setErrorEmision(msg);
        throw new Error(msg);
      }

      setIsEmitiendo(true);
      setErrorEmision(null);

      try {
        // El backend exige que la suma de pagos sea exactamente igual al total de la factura
        const pagoInput: PagoFacturaInput = {
          medioPago: medioPagoSeleccionado,
          monto: totalVenta,
          referenciaTransaccion:
            medioPagoSeleccionado === 'tarjeta'
              ? referenciaTarjeta.trim() || null
              : medioPagoSeleccionado === 'transferencia'
                ? referenciaTransferencia.trim() || null
                : null,
        };

        const facturaEmitida = await service.emitirFactura({
          clienteId: cliente.id,
          esB2B: false,
          items: items.map((it) => ({
            productoId: it.productoId,
            cantidad: it.cantidad,
            precioUnitario: it.precioUnitario,
            descuento: it.descuento,
          })),
          pagos: [pagoInput],
        });

        const cambio = calcularCambio(totalVenta);
        setUltimaFacturaEmitida(facturaEmitida);
        setUltimoCambioEntregado(cambio);

        const montoEfectivo = medioPagoSeleccionado === 'efectivo' ? totalVenta : 0;
        const montoOtros = medioPagoSeleccionado !== 'efectivo' ? totalVenta : 0;

        return {
          factura: facturaEmitida,
          montoEfectivo,
          montoOtros,
          cambio,
        };
      } catch (err: unknown) {
        const msg = extraerMensajeError(err, 'Error al procesar y emitir la factura.');
        setErrorEmision(msg);
        throw new Error(msg);
      } finally {
        setIsEmitiendo(false);
      }
    },
    [
      service,
      medioPagoSeleccionado,
      referenciaTarjeta,
      referenciaTransferencia,
      esPagoValido,
      calcularCambio,
    ],
  );

  return {
    medioPagoSeleccionado,
    setMedioPagoSeleccionado,
    montoEfectivoRecibido,
    setMontoEfectivoRecibido,
    referenciaTarjeta,
    setReferenciaTarjeta,
    referenciaTransferencia,
    setReferenciaTransferencia,
    isEmitiendo,
    errorEmision,
    limpiarError,
    ultimaFacturaEmitida,
    setUltimaFacturaEmitida,
    ultimoCambioEntregado,
    calcularCambio,
    calcularFaltante,
    esPagoValido,
    agregarDenominacionEfectivo,
    reiniciarFormularioCobro,
    confirmarYEmitirFactura,
  };
}
