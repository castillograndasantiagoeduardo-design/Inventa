import type { McpStructuredColumn } from '@inventa/contracts';
import { aFechaISO } from '@/lib/format/fecha';

export const UTF8_BOM = '\uFEFF';
export const CSV_SEPARADOR = ';';

const FORMATOS_NUMERICOS = new Set<McpStructuredColumn['format']>([
  'numero',
  'moneda',
  'porcentaje',
]);

function sanitizarCeldaCsv(texto: string): string {
  // Evita inyección de fórmulas en Excel cuando el texto inicia con =, +, -, @, tab o CR
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  if (/[;"\r\n]/.test(seguro)) {
    return `"${seguro.replace(/"/g, '""')}"`;
  }
  return seguro;
}

/**
 * Serializa un valor de celda CSV preservando números crudos (sin puntos de miles ni símbolos)
 * para que Excel en configuración regional es-CO los reconozca como numéricos.
 */
export function formatearCeldaCsv(
  valor: unknown,
  format?: McpStructuredColumn['format'],
): string {
  if (valor === null || valor === undefined || valor === '') {
    return '';
  }

  if (typeof valor === 'number') {
    return Number.isFinite(valor) ? String(valor) : '';
  }

  if (format && FORMATOS_NUMERICOS.has(format)) {
    const limpio = String(valor).trim();
    const num = Number(limpio);
    if (limpio !== '' && Number.isFinite(num)) {
      return String(num);
    }
  }

  const texto = typeof valor === 'object' ? JSON.stringify(valor) : String(valor);
  return sanitizarCeldaCsv(texto);
}

/**
 * Genera el contenido CSV en UTF-8 con BOM y separador `;`, ocultando columnas financieras
 * cuando el usuario no cuenta con permiso.
 */
export function construirCsvEstructurado(
  columnas: McpStructuredColumn[],
  filas: Array<Record<string, unknown>>,
  puedeVerFinanzas: boolean,
  incluirBom = true,
): string {
  const columnasVisibles = columnas.filter(
    (col) => !col.esFinanciero || puedeVerFinanzas,
  );

  if (columnasVisibles.length === 0) {
    return incluirBom ? UTF8_BOM : '';
  }

  const encabezado = columnasVisibles
    .map((col) => sanitizarCeldaCsv(col.label))
    .join(CSV_SEPARADOR);

  const lineas = filas.map((fila) =>
    columnasVisibles
      .map((col) => formatearCeldaCsv(fila[col.key], col.format))
      .join(CSV_SEPARADOR),
  );

  const cuerpo = [encabezado, ...lineas].join('\r\n');
  return incluirBom ? `${UTF8_BOM}${cuerpo}` : cuerpo;
}

/**
 * Copia al portapapeles el CSV generado (UTF-8 con BOM, separador `;`, números crudos).
 */
export async function copiarCsvPortapapeles(
  columnas: McpStructuredColumn[],
  filas: Array<Record<string, unknown>>,
  puedeVerFinanzas: boolean,
): Promise<void> {
  const csv = construirCsvEstructurado(columnas, filas, puedeVerFinanzas, true);
  if (typeof navigator === 'undefined' || !navigator.clipboard) {
    throw new Error('El portapapeles no está disponible en este navegador.');
  }
  await navigator.clipboard.writeText(csv);
}

/**
 * Descarga en el navegador el CSV generado (UTF-8 con BOM y separador `;`).
 */
export function descargarCsvEstructurado(
  columnas: McpStructuredColumn[],
  filas: Array<Record<string, unknown>>,
  puedeVerFinanzas: boolean,
  nombreBase = 'reporte-asistente',
): void {
  const cuerpoSinBom = construirCsvEstructurado(columnas, filas, puedeVerFinanzas, false);
  const blob = new Blob([UTF8_BOM, cuerpoSinBom], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const slug = nombreBase
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `${slug || 'reporte-asistente'}-${aFechaISO()}.csv`;
  enlace.click();
  URL.revokeObjectURL(url);
}
