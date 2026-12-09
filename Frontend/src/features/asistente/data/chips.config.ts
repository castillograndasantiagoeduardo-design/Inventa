import { TOOL_NAMES } from '@inventa/contracts';

export const CHIPS_CATEGORIAS = [
  'Ventas',
  'Inventario',
  'Personal',
  'Activos',
  'Turnos',
  'Comparativos',
] as const;

export type ChipCategoria = (typeof CHIPS_CATEGORIAS)[number];

export type ChipParametroRequerido =
  | 'sucursal_opcional'
  | 'sucursal_requerida'
  | 'sucursal_comparar'
  | 'rango'
  | 'producto'
  | 'dias_sin_movimiento';

export interface AsistenteChipConfig {
  id: string;
  codigoPregunta: string;
  etiqueta: string;
  categoria: ChipCategoria;
  tool: string;
  argumentosBase?: Record<string, unknown>;
  parametrosRequeridos?: ChipParametroRequerido[];
  /** Si es true, se oculta en vistas acotadas a una sola sede (Admin de Sucursal). */
  esGlobal?: boolean;
  /** Si es true, aparece en la cuadrícula inicial de consultas destacadas. */
  destacado?: boolean;
}

export const RANGOS_RAPIDOS_ASISTENTE = [
  { id: 'hoy', label: 'Hoy', payload: { periodo: 'hoy' } },
  { id: 'ayer', label: 'Ayer', payload: { periodo: 'ayer' } },
  { id: '7d', label: '7D', payload: { ultimosDias: 7 } },
  { id: '15d', label: '15D', payload: { ultimosDias: 15 } },
  { id: '30d', label: '30D', payload: { ultimosDias: 30 } },
  { id: 'personalizado', label: 'Personalizado', payload: { periodo: 'personalizado' } },
] as const;

export const RANGOS_SEGMENTADOS_PANEL: ReadonlyArray<(typeof RANGOS_RAPIDOS_ASISTENTE)[number]> = [
  RANGOS_RAPIDOS_ASISTENTE[0], // hoy
  RANGOS_RAPIDOS_ASISTENTE[2], // 7d
  RANGOS_RAPIDOS_ASISTENTE[3], // 15d
  RANGOS_RAPIDOS_ASISTENTE[4], // 30d
];

export type RangoRapidoId = (typeof RANGOS_RAPIDOS_ASISTENTE)[number]['id'];

export const CHIPS_ASISTENTE_CATALOGO: AsistenteChipConfig[] = [
  // ─── Ventas ──────────────────────────────────────────────────────
  {
    id: 'e1-ventas-sucursal',
    codigoPregunta: 'E1',
    etiqueta: 'Ventas por sucursal',
    categoria: 'Ventas',
    tool: TOOL_NAMES.VENTAS_PERIODO,
    argumentosBase: { desglose: 'sucursal' },
    parametrosRequeridos: ['rango', 'sucursal_opcional'],
    destacado: true,
  },
  {
    id: 'b4-mejores-ventas',
    codigoPregunta: 'B4',
    etiqueta: 'Mejor sucursal en ventas',
    categoria: 'Ventas',
    tool: TOOL_NAMES.RANKING_SUCURSALES,
    argumentosBase: { orden: 'mejor' },
    parametrosRequeridos: ['rango'],
    esGlobal: true,
    destacado: true,
  },
  {
    id: 'b4-peores-ventas',
    codigoPregunta: 'B4',
    etiqueta: 'Peor sucursal en ventas',
    categoria: 'Ventas',
    tool: TOOL_NAMES.RANKING_SUCURSALES,
    argumentosBase: { orden: 'peor' },
    parametrosRequeridos: ['rango'],
    esGlobal: true,
  },
  {
    id: 'e9-metodo-pago',
    codigoPregunta: 'E9',
    etiqueta: 'Ventas por método de pago',
    categoria: 'Ventas',
    tool: TOOL_NAMES.VENTAS_PERIODO,
    argumentosBase: { desglose: 'metodo-pago' },
    parametrosRequeridos: ['sucursal_opcional', 'rango'],
  },
  {
    id: 'e11-ticket-promedio',
    codigoPregunta: 'E11',
    etiqueta: 'Ticket promedio por sucursal',
    categoria: 'Ventas',
    tool: TOOL_NAMES.RANKING_SUCURSALES,
    argumentosBase: { orden: 'mejor' },
    parametrosRequeridos: ['rango'],
    esGlobal: true,
  },
  {
    id: 'e7-mejor-vendedor',
    codigoPregunta: 'E7',
    etiqueta: 'Mejores vendedores / cajeros',
    categoria: 'Ventas',
    tool: TOOL_NAMES.RANKING_VENDEDORES,
    parametrosRequeridos: ['sucursal_opcional', 'rango'],
  },
  {
    id: 'e10-devoluciones',
    codigoPregunta: 'E10',
    etiqueta: 'Devoluciones y anulaciones',
    categoria: 'Ventas',
    tool: TOOL_NAMES.DEVOLUCIONES_ANULACIONES,
    parametrosRequeridos: ['sucursal_opcional', 'rango'],
  },

  // ─── Inventario ──────────────────────────────────────────────────
  {
    id: 'b2-inventario-sucursal',
    codigoPregunta: 'B2',
    etiqueta: 'Inventario de una sucursal',
    categoria: 'Inventario',
    tool: TOOL_NAMES.CONSULTA_STOCK,
    parametrosRequeridos: ['sucursal_opcional'],
  },
  {
    id: 'b3-stock-bajo',
    codigoPregunta: 'B3',
    etiqueta: 'Stock bajo',
    categoria: 'Inventario',
    tool: TOOL_NAMES.STOCK_BAJO,
    argumentosBase: { nivel: 'bajo' },
    parametrosRequeridos: ['sucursal_opcional'],
    destacado: true,
  },
  {
    id: 'e2-productos-agotados',
    codigoPregunta: 'E2',
    etiqueta: 'Productos agotados',
    categoria: 'Inventario',
    tool: TOOL_NAMES.STOCK_BAJO,
    argumentosBase: { nivel: 'agotado' },
    parametrosRequeridos: ['sucursal_opcional'],
  },
  {
    id: 'b10-mas-vendidos',
    codigoPregunta: 'B10',
    etiqueta: 'Producto más vendido',
    categoria: 'Inventario',
    tool: TOOL_NAMES.PRODUCTOS_RANKING,
    argumentosBase: { orden: 'mas_vendidos' },
    parametrosRequeridos: ['sucursal_opcional', 'rango'],
  },
  {
    id: 'e3-sin-movimiento',
    codigoPregunta: 'E3',
    etiqueta: 'Productos sin movimiento',
    categoria: 'Inventario',
    tool: TOOL_NAMES.PRODUCTOS_RANKING,
    argumentosBase: { orden: 'sin_movimiento' },
    parametrosRequeridos: ['dias_sin_movimiento', 'sucursal_opcional'],
  },
  {
    id: 'b11-stock-producto',
    codigoPregunta: 'B11',
    etiqueta: 'Unidades de un producto',
    categoria: 'Inventario',
    tool: TOOL_NAMES.CONSULTA_STOCK,
    parametrosRequeridos: ['producto', 'sucursal_opcional'],
  },

  // ─── Personal ────────────────────────────────────────────────────
  {
    id: 'b5-personal-sucursal',
    codigoPregunta: 'B5',
    etiqueta: 'Personal por sucursal',
    categoria: 'Personal',
    tool: TOOL_NAMES.PERSONAL_SUCURSAL,
    argumentosBase: { incluirListado: true },
    parametrosRequeridos: ['sucursal_opcional'],
  },
  {
    id: 'e12-personal-activo',
    codigoPregunta: 'E12',
    etiqueta: 'Personal activo vs. inactivo',
    categoria: 'Personal',
    tool: TOOL_NAMES.PERSONAL_SUCURSAL,
    argumentosBase: { incluirListado: false },
    parametrosRequeridos: ['sucursal_opcional'],
  },

  // ─── Activos ─────────────────────────────────────────────────────
  {
    id: 'b6-total-activos',
    codigoPregunta: 'B6',
    etiqueta: 'Total de activos',
    categoria: 'Activos',
    tool: TOOL_NAMES.ACTIVOS,
    argumentosBase: { estado: 'todos' },
    parametrosRequeridos: ['sucursal_opcional'],
  },
  {
    id: 'b7-activos-asignados',
    codigoPregunta: 'B7',
    etiqueta: 'Activos asignados',
    categoria: 'Activos',
    tool: TOOL_NAMES.ACTIVOS,
    argumentosBase: { estado: 'asignado' },
    parametrosRequeridos: ['sucursal_opcional'],
  },
  {
    id: 'b8-activos-mantenimiento',
    codigoPregunta: 'B8',
    etiqueta: 'Activos en mantenimiento',
    categoria: 'Activos',
    tool: TOOL_NAMES.ACTIVOS,
    argumentosBase: { estado: 'mantenimiento' },
    parametrosRequeridos: ['sucursal_opcional'],
    destacado: true,
  },
  {
    id: 'e6-activos-disponibles',
    codigoPregunta: 'E6',
    etiqueta: 'Disponibles / sin asignar',
    categoria: 'Activos',
    tool: TOOL_NAMES.ACTIVOS,
    argumentosBase: { estado: 'disponible' },
    parametrosRequeridos: ['sucursal_opcional'],
  },

  // ─── Turnos ──────────────────────────────────────────────────────
  {
    id: 'e4-turnos-abiertos',
    codigoPregunta: 'E4',
    etiqueta: 'Turnos abiertos ahora',
    categoria: 'Turnos',
    tool: TOOL_NAMES.TURNOS,
    argumentosBase: { tipo: 'abiertos' },
    parametrosRequeridos: ['sucursal_opcional'],
    destacado: true,
  },
  {
    id: 'b9-duracion-turnos',
    codigoPregunta: 'B9',
    etiqueta: 'Duración de turnos por día',
    categoria: 'Turnos',
    tool: TOOL_NAMES.TURNOS,
    argumentosBase: { tipo: 'cerrados' },
    parametrosRequeridos: ['rango', 'sucursal_opcional'],
  },
  {
    id: 'e5-diferencias-caja',
    codigoPregunta: 'E5',
    etiqueta: 'Diferencias de caja en cierres',
    categoria: 'Turnos',
    tool: TOOL_NAMES.TURNOS,
    argumentosBase: { tipo: 'cerrados', soloConDiferencia: true },
    parametrosRequeridos: ['rango', 'sucursal_opcional'],
  },

  // ─── Comparativos ────────────────────────────────────────────────
  {
    id: 'b1-sucursales-activas',
    codigoPregunta: 'B1',
    etiqueta: 'Sucursales activas',
    categoria: 'Comparativos',
    tool: TOOL_NAMES.SUCURSALES_ACTIVAS,
    esGlobal: true,
    destacado: true,
  },
  {
    id: 'e8-comparar-sucursales',
    codigoPregunta: 'E8',
    etiqueta: 'Comparar dos sucursales',
    categoria: 'Comparativos',
    tool: TOOL_NAMES.COMPARAR_SUCURSALES,
    parametrosRequeridos: ['sucursal_comparar', 'rango'],
    esGlobal: true,
  },
];
