'use client';

/**
 * usePosVenta.ts — Hook de gestión del Carrito de Venta y Totales en la terminal POS.
 *
 * Contrato del hook:
 * - Administra los ítems del carrito de venta con validación de stock disponible en sede.
 * - Todas las acciones están memorizadas con `useCallback` y son funciones puras sin efectos secundarios
 *   dentro de updaters de estado.
 * - Deriva `resumen` (`subtotal`, `descuentos`, `iva`, `total`, `totalItems`, `tieneItems`) en un único `useMemo`.
 */

import { useState, useMemo, useCallback } from 'react';
import type { ItemCarritoPos, ProductoPos } from '../types/pos.types';

export function usePosVenta() {
  const [items, setItems] = useState<ItemCarritoPos[]>([]);
  const [errorStock, setErrorStock] = useState<string | null>(null);

  const limpiarErrorStock = useCallback(() => {
    setErrorStock(null);
  }, []);

  /**
   * Agrega un producto al carrito o incrementa su cantidad si ya existe,
   * validando el límite de stock físico en la sucursal.
   */
  const agregarProducto = useCallback((producto: ProductoPos): boolean => {
    setErrorStock(null);

    if (producto.stockActual <= 0) {
      setErrorStock(`Sin stock disponible para "${producto.nombre}" en esta sucursal.`);
      return false;
    }

    let excedioStock = false;

    setItems((prev) => {
      const idx = prev.findIndex((i) => i.productoId === producto.id);
      if (idx >= 0) {
        const existente = prev[idx];
        const nuevaCantidad = existente.cantidad + 1;

        if (nuevaCantidad > producto.stockActual) {
          excedioStock = true;
          return prev;
        }

        const actualizado: ItemCarritoPos = {
          ...existente,
          cantidad: nuevaCantidad,
          stockDisponible: producto.stockActual,
          subtotal: Math.max(0, existente.precioUnitario * nuevaCantidad - existente.descuento),
        };
        const copia = [...prev];
        copia[idx] = actualizado;
        return copia;
      }

      const nuevoItem: ItemCarritoPos = {
        productoId: producto.id,
        sku: producto.sku,
        nombre: producto.nombre,
        precioUnitario: producto.precioVenta,
        cantidad: 1,
        stockDisponible: producto.stockActual,
        descuento: 0,
        subtotal: producto.precioVenta,
      };
      return [...prev, nuevoItem];
    });

    if (excedioStock) {
      setErrorStock(
        `Stock máximo alcanzado (${producto.stockActual} uds) para "${producto.nombre}".`,
      );
      return false;
    }

    return true;
  }, []);

  /**
   * Modifica la cantidad de un ítem existente en el carrito.
   */
  const actualizarCantidad = useCallback((productoId: string, nuevaCantidad: number) => {
    setErrorStock(null);

    if (nuevaCantidad <= 0) {
      setItems((prev) => prev.filter((item) => item.productoId !== productoId));
      return;
    }

    let itemExcedido: ItemCarritoPos | null = null;

    setItems((prev) =>
      prev.map((item) => {
        if (item.productoId !== productoId) return item;

        if (nuevaCantidad > item.stockDisponible) {
          itemExcedido = item;
          return item;
        }

        return {
          ...item,
          cantidad: nuevaCantidad,
          subtotal: Math.max(0, item.precioUnitario * nuevaCantidad - item.descuento),
        };
      }),
    );

    if (itemExcedido) {
      const refItem = itemExcedido as ItemCarritoPos;
      setErrorStock(
        `Solo hay ${refItem.stockDisponible} unidades disponibles de "${refItem.nombre}".`,
      );
    }
  }, []);

  /**
   * Aplica un descuento monetario (COP) a una línea del carrito.
   */
  const aplicarDescuentoItem = useCallback((productoId: string, descuento: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.productoId !== productoId) return item;
        const bruto = item.precioUnitario * item.cantidad;
        const descValido = Math.min(Math.max(0, descuento), bruto);
        return {
          ...item,
          descuento: descValido,
          subtotal: bruto - descValido,
        };
      }),
    );
  }, []);

  /**
   * Elimina un ítem del carrito.
   */
  const eliminarItem = useCallback((productoId: string) => {
    setItems((prev) => prev.filter((item) => item.productoId !== productoId));
  }, []);

  /**
   * Vacía completamente el carrito tras finalizar o cancelar una venta.
   */
  const limpiarCarrito = useCallback(() => {
    setItems([]);
    setErrorStock(null);
  }, []);

  /**
   * Cálculo derivado de totales de la orden actual en un solo useMemo.
   * Nota: El backend actualmente calcula IVA = 0 y total = suma de subtotales.
   */
  const resumen = useMemo(() => {
    const subtotalBruto = items.reduce((acc, it) => acc + it.precioUnitario * it.cantidad, 0);
    const totalDescuentos = items.reduce((acc, it) => acc + it.descuento, 0);
    const subtotalNeto = items.reduce((acc, it) => acc + it.subtotal, 0);
    const iva = 0;
    const total = subtotalNeto + iva;
    const cantidadArticulos = items.reduce((acc, it) => acc + it.cantidad, 0);

    return {
      subtotalBruto,
      totalDescuentos,
      subtotal: subtotalNeto,
      iva,
      total,
      cantidadArticulos,
      totalItems: items.length,
      tieneItems: items.length > 0,
    };
  }, [items]);

  return {
    items,
    errorStock,
    limpiarErrorStock,
    setErrorStock,
    resumen,
    totales: resumen,
    totalItems: resumen.totalItems,
    tieneItems: resumen.tieneItems,
    agregarProducto,
    actualizarCantidad,
    aplicarDescuentoItem,
    eliminarItem,
    limpiarCarrito,
  };
}
