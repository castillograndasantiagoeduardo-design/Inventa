import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { McpStructuredColumn } from '@inventa/contracts';
import {
  formatCOP,
  formatFechaCorta,
  formatPorcentaje,
  formatRangoCorto,
  formatearNumeroCO,
  formatearValorEstructurado,
  obtenerTonoEstado,
} from '../components/renderers/formatters.ts';
import { obtenerEtiquetaTool } from '../data/tools.labels.ts';
import {
  CSV_SEPARADOR,
  UTF8_BOM,
  construirCsvEstructurado,
  formatearCeldaCsv,
} from '../utils/csv.ts';

describe('asistente — Formateadores es-CO y etiquetas de tools', () => {
  it('formatea moneda, enteros, decimales y porcentajes en es-CO', () => {
    const moneda = formatCOP(8450000);
    assert.ok(moneda.includes('8.450.000'), `Esperaba 8.450.000 en "${moneda}"`);
    assert.equal(formatearNumeroCO(12345), '12.345');
    assert.equal(formatearNumeroCO(12.5), '12,5');
    assert.equal(formatPorcentaje(12.5), '12,5 %');
  });

  it('formatea fecha corta y rango corto en español', () => {
    const fecha = formatFechaCorta('2026-11-18');
    assert.match(fecha, /18.*nov/i);

    const rango = formatRangoCorto('2026-11-18', '2026-12-02');
    assert.match(rango, /18.*nov\s*–\s*2.*dic/i);

    const mismoDia = formatRangoCorto('2026-11-18', '2026-11-18');
    assert.match(mismoDia, /18.*nov/i);
    assert.ok(!mismoDia.includes('–'));
  });

  it('formatea valores estructurados y mapea tonos de estado', () => {
    assert.equal(formatearValorEstructurado(null, 'moneda'), '—');
    assert.equal(formatearValorEstructurado(15, 'numero'), '15');
    assert.equal(obtenerTonoEstado('Agotado'), 'danger');
    assert.equal(obtenerTonoEstado('Stock bajo'), 'warning');
    assert.equal(obtenerTonoEstado('Óptimo'), 'success');
    assert.equal(obtenerTonoEstado('Abierto'), 'info');
  });

  it('resuelve etiquetas legibles del diccionario único de tools (con guion o guion bajo)', () => {
    assert.equal(obtenerEtiquetaTool('ranking-sucursales'), 'Ranking de sucursales');
    assert.equal(obtenerEtiquetaTool('stock_bajo'), 'Stock bajo');
    assert.equal(obtenerEtiquetaTool('ventas_periodo'), 'Ventas del período');
  });
});

describe('asistente — Exportación CSV UTF-8 con BOM y números crudos', () => {
  const columnas: McpStructuredColumn[] = [
    { key: 'sku', label: 'SKU', format: 'codigo' },
    { key: 'nombre', label: 'Producto', format: 'texto' },
    { key: 'ventas', label: 'Ventas', format: 'moneda' },
    { key: 'ganancia', label: 'Ganancia', format: 'moneda', esFinanciero: true },
  ];

  const filas = [
    { sku: 'SKU-01', nombre: 'Cemento; Gris', ventas: 8450000, ganancia: 1200000 },
    { sku: 'SKU-02', nombre: '=FORMULA()', ventas: 1500.5, ganancia: 300 },
  ];

  it('incluye BOM UTF-8, separador ";" y números crudos sin puntos de miles', () => {
    const csv = construirCsvEstructurado(columnas, filas, true);
    assert.ok(csv.startsWith(UTF8_BOM));
    const lineas = csv.slice(1).split('\r\n');
    assert.equal(lineas.length, 3);
    assert.equal(lineas[0], `SKU${CSV_SEPARADOR}Producto${CSV_SEPARADOR}Ventas${CSV_SEPARADOR}Ganancia`);
    assert.equal(lineas[1], 'SKU-01;"Cemento; Gris";8450000;1200000');
    assert.equal(lineas[2], "SKU-02;'=FORMULA();1500.5;300");
  });

  it('oculta columnas con esFinanciero cuando puedeVerFinanzas es false', () => {
    const csv = construirCsvEstructurado(columnas, filas, false);
    const lineas = csv.slice(1).split('\r\n');
    assert.equal(lineas[0], 'SKU;Producto;Ventas');
    assert.equal(lineas[1], 'SKU-01;"Cemento; Gris";8450000');
    assert.ok(!csv.includes('Ganancia'));
    assert.ok(!csv.includes('1200000'));
  });

  it('serializa valores numéricos crudos y escapa comillas', () => {
    assert.equal(formatearCeldaCsv(8450000, 'moneda'), '8450000');
    assert.equal(formatearCeldaCsv('Tornillo "3/4"', 'texto'), '"Tornillo ""3/4"""');
    assert.equal(formatearCeldaCsv(null, 'texto'), '');
  });
});
