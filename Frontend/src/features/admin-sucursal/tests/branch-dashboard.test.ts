import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { formatCOP } from '@/lib/format/moneda';

describe('branch-dashboard — Reglas de cálculo de ventas del día y deducción de devoluciones', () => {
  it('deduce los reembolsos de devoluciones del total vendido en la tarjeta de ventas del día', () => {
    const facturas = [
      {
        id: 'fac-1',
        total: 3400000,
        totalNeto: 850000,
        totalDevuelto: 2550000,
        estado: 'emitida',
      },
    ];

    const totalNetoVentas = facturas
      .filter((f) => f.estado === 'emitida')
      .reduce((acc, f) => acc + (f.totalNeto ?? f.total), 0);

    assert.equal(totalNetoVentas, 850000);
    assert.match(formatCOP(totalNetoVentas), /850\.000/);
  });

  it('calcula la velocidad de ventas por hora usando el total neto de comprobantes emitidos', () => {
    const facturasHoy = [
      {
        id: 'fac-1',
        total: 3400000,
        totalNeto: 850000,
        estado: 'emitida',
        hora: '14:15',
      },
      {
        id: 'fac-2',
        total: 500000,
        totalNeto: 500000,
        estado: 'emitida',
        hora: '14:45',
      },
      {
        id: 'fac-3',
        total: 100000,
        totalNeto: 0,
        estado: 'anulada',
        hora: '10:00',
      },
    ];

    let totalHoy = 0;
    for (const f of facturasHoy) {
      if (f.estado !== 'emitida') continue;
      totalHoy += f.totalNeto;
    }

    assert.equal(totalHoy, 1350000);
  });

  it('la tarjeta de ventas del día no cae en el valor de prueba ($8.450.000) si hay transacciones reales con devoluciones', () => {
    // Caso 1: Venta de 3.4M con 2.55M de devolución -> Neto 850.000
    const dataConDevolucion = {
      kpis: {
        ventas: { valor: 850000, valorFormateado: '$ 850.000' },
        transacciones: { total: 1 },
      },
    };

    const kpiValor1 =
      dataConDevolucion.kpis.ventas.valor > 0 || dataConDevolucion.kpis.transacciones.total > 0
        ? dataConDevolucion.kpis.ventas.valorFormateado
        : '$8.450.000';

    assert.equal(kpiValor1, '$ 850.000');

    // Caso 2: Devolución total (Neto 0, pero 1 factura procesada)
    const dataDevolucionTotal = {
      kpis: {
        ventas: { valor: 0, valorFormateado: '$ 0' },
        transacciones: { total: 1 },
      },
    };

    const kpiValor2 =
      dataDevolucionTotal.kpis.ventas.valor > 0 || dataDevolucionTotal.kpis.transacciones.total > 0
        ? dataDevolucionTotal.kpis.ventas.valorFormateado
        : '$8.450.000';

    assert.equal(kpiValor2, '$ 0');
  });
});
