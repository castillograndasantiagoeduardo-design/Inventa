import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type {
  McpStructuredColumn,
  McpStructuredData,
  McpStructuredMetricItem,
} from '@inventa/contracts';
import { StructuredRankingRenderer } from '../components/renderers/StructuredRankingRenderer.tsx';
import { StructuredMetricsRenderer } from '../components/renderers/StructuredMetricsRenderer.tsx';
import { StructuredTableRenderer } from '../components/renderers/StructuredTableRenderer.tsx';
import { StructuredListRenderer } from '../components/renderers/StructuredListRenderer.tsx';
import { StructuredComparisonRenderer } from '../components/renderers/StructuredComparisonRenderer.tsx';

describe('asistente — Renderizadores por data.tipo y control de esFinanciero', () => {
  it('ranking: renderiza barras proporcionales, insignia Mejor/Menor ventas y límite de 8 filas', () => {
    const columnas: McpStructuredColumn[] = [
      { key: 'posicion', label: '#', format: 'numero' },
      { key: 'nombreSucursal', label: 'Sucursal', format: 'texto' },
      { key: 'totalVentas', label: 'Ventas', format: 'moneda' },
    ];
    const filas = Array.from({ length: 10 }, (_, idx) => ({
      posicion: idx + 1,
      nombreSucursal: `Sede ${idx + 1}`,
      totalVentas: (10 - idx) * 100000,
    }));

    const htmlMejor = renderToStaticMarkup(
      React.createElement(StructuredRankingRenderer, {
        columnas,
        filas,
        puedeVerFinanzas: false,
        orden: 'mejor',
        onVerTodas: () => {},
      }),
    );

    assert.ok(htmlMejor.includes('Mejor ventas'));
    assert.ok(htmlMejor.includes('width:100%'));
    assert.ok(htmlMejor.includes('Sede 8'));
    assert.ok(!htmlMejor.includes('Sede 9'));
    assert.ok(htmlMejor.includes('Ver todas (10)'));

    const htmlPeor = renderToStaticMarkup(
      React.createElement(StructuredRankingRenderer, {
        columnas,
        filas: filas.slice(0, 2),
        puedeVerFinanzas: false,
        orden: 'peor',
      }),
    );
    assert.ok(htmlPeor.includes('Menor ventas'));
  });

  it('metricas: oculta métricas con esFinanciero cuando falta permiso y las muestra cuando está autorizado', () => {
    const metricas: McpStructuredMetricItem[] = [
      { key: 'ingresos', label: 'Ingresos totales', valor: 14150000, format: 'moneda' },
      {
        key: 'ganancia',
        label: 'Ganancia neta',
        valor: 3800000,
        format: 'moneda',
        esFinanciero: true,
      },
    ];

    const sinPermiso = renderToStaticMarkup(
      React.createElement(StructuredMetricsRenderer, {
        metricas,
        puedeVerFinanzas: false,
      }),
    );
    assert.ok(sinPermiso.includes('Ingresos totales'));
    assert.ok(!sinPermiso.includes('Ganancia neta'));
    assert.ok(!sinPermiso.includes('3.800.000'));

    const conPermiso = renderToStaticMarkup(
      React.createElement(StructuredMetricsRenderer, {
        metricas,
        puedeVerFinanzas: true,
      }),
    );
    assert.ok(conPermiso.includes('Ganancia neta'));
    assert.ok(conPermiso.includes('3.800.000'));
  });

  it('tabla: compacta >5 columnas plegando SKU, oculta esFinanciero, limita a 10 filas y muestra botones CSV/Ver filas', () => {
    const columnas: McpStructuredColumn[] = [
      { key: 'sku', label: 'SKU', format: 'codigo' },
      { key: 'nombre', label: 'Producto', format: 'texto' },
      { key: 'sucursal', label: 'Sucursal', format: 'texto' },
      { key: 'stock', label: 'Stock', format: 'numero', align: 'right' },
      { key: 'costo', label: 'Costo', format: 'moneda', align: 'right', esFinanciero: true },
      { key: 'precio', label: 'Precio', format: 'moneda', align: 'right' },
      { key: 'estado', label: 'Estado', format: 'estado', align: 'center' },
    ];
    const filas = Array.from({ length: 12 }, (_, idx) => ({
      sku: `SKU-${idx + 1}`,
      nombre: `Producto ${idx + 1}`,
      sucursal: 'Norte',
      stock: idx === 0 ? 0 : 5,
      costo: 5000,
      precio: 9000,
      estado: idx === 0 ? 'Agotado' : 'Stock bajo',
    }));

    const html = renderToStaticMarkup(
      React.createElement(StructuredTableRenderer, {
        columnas,
        filas,
        puedeVerFinanzas: false,
        onVerTodas: () => {},
      }),
    );

    assert.ok(html.includes('SKU-1'));
    assert.ok(html.includes('font-mono'));
    assert.ok(html.includes('Agotado'));
    assert.ok(html.includes('Stock bajo'));
    assert.ok(!html.includes('>Costo<'));
    assert.ok(html.includes('Producto 10'));
    assert.ok(!html.includes('Producto 11'));
    assert.ok(html.includes('Copiar CSV'));
    assert.ok(html.includes('Ver las 12 filas'));
  });

  it('lista: renderiza filas clave-valor con border-t y oculta campos financieros sin permiso', () => {
    const columnas: McpStructuredColumn[] = [
      { key: 'sede', label: 'Sede', format: 'texto' },
      { key: 'facturas', label: 'Facturas', format: 'numero' },
      { key: 'utilidad', label: 'Utilidad', format: 'moneda', esFinanciero: true },
    ];
    const filas = [{ sede: 'Sede Norte', facturas: 6, utilidad: 1850000 }];

    const htmlSin = renderToStaticMarkup(
      React.createElement(StructuredListRenderer, {
        columnas,
        filas,
        puedeVerFinanzas: false,
      }),
    );
    assert.ok(htmlSin.includes('Sede Norte'));
    assert.ok(htmlSin.includes('border-t border-border'));
    assert.ok(!htmlSin.includes('Utilidad'));

    const htmlCon = renderToStaticMarkup(
      React.createElement(StructuredListRenderer, {
        columnas,
        filas,
        puedeVerFinanzas: true,
      }),
    );
    assert.ok(htmlCon.includes('Utilidad'));
    assert.ok(htmlCon.includes('1.850.000'));
  });

  it('comparacion: renderiza 3 columnas con insignia Mejor en ganador y oculta esFinanciero', () => {
    const comparacion: NonNullable<McpStructuredData['comparacion']> = {
      izquierda: {
        titulo: 'Sede Principal',
        metricas: [
          { key: 'totalVentas', label: 'Ventas netas', valor: 5000000, format: 'moneda' },
          { key: 'gananciaNeta', label: 'Ganancia neta', valor: 1500000, format: 'moneda', esFinanciero: true },
          { key: 'alertasStockBajo', label: 'Alertas de stock', valor: 8, format: 'numero' },
        ],
      },
      derecha: {
        titulo: 'Sede Norte',
        metricas: [
          { key: 'totalVentas', label: 'Ventas netas', valor: 12000000, format: 'moneda' },
          { key: 'gananciaNeta', label: 'Ganancia neta', valor: 3500000, format: 'moneda', esFinanciero: true },
          { key: 'alertasStockBajo', label: 'Alertas de stock', valor: 2, format: 'numero' },
        ],
      },
    };

    const htmlSin = renderToStaticMarkup(
      React.createElement(StructuredComparisonRenderer, {
        comparacion,
        puedeVerFinanzas: false,
      }),
    );
    assert.ok(htmlSin.includes('Sede Principal'));
    assert.ok(htmlSin.includes('Sede Norte'));
    assert.ok(htmlSin.includes('Mejor'));
    assert.ok(!htmlSin.includes('Ganancia neta'));
  });
});
