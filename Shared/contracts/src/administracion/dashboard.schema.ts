import { z } from 'zod';

export const metricasGananciasQuerySchema = z.object({
  sucursalId: z.coerce.number().int().positive().optional(),
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional(),
});
export type MetricasGananciasQuery = z.infer<typeof metricasGananciasQuerySchema>;

export const tendenciasVentasQuerySchema = z.object({
  agrupacion: z.enum(['dia', 'semana', 'mes']).default('dia'),
  sucursalId: z.coerce.number().int().positive().optional(),
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional(),
});
export type TendenciasVentasQuery = z.infer<typeof tendenciasVentasQuerySchema>;

export const rendimientoSucursalesQuerySchema = z.object({
  sucursalIds: z.preprocess((val) => {
    if (typeof val === 'string') {
      return val.split(',').map((v) => Number(v.trim())).filter((n) => !isNaN(n));
    }
    if (Array.isArray(val)) {
      return val.map((v) => Number(v)).filter((n) => !isNaN(n));
    }
    return undefined;
  }, z.array(z.number().int().positive()).optional()),
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional(),
});
export type RendimientoSucursalesQuery = z.infer<typeof rendimientoSucursalesQuerySchema>;

export const rankingProductosQuerySchema = z.object({
  orden: z.enum(['mas_vendidos', 'menos_vendidos', 'sin_movimiento']).default('mas_vendidos'),
  limite: z.coerce.number().int().min(1).max(100).default(10),
  sucursalId: z.coerce.number().int().positive().optional(),
  desde: z.coerce.date().optional(),
  hasta: z.coerce.date().optional(),
});
export type RankingProductosQuery = z.infer<typeof rankingProductosQuerySchema>;

export const comparativoInventarioQuerySchema = z.object({
  productoId: z.string().uuid().optional(),
  categoriaId: z.coerce.number().int().positive().optional(),
  sucursalIds: z.preprocess((val) => {
    if (typeof val === 'string') {
      return val.split(',').map((v) => Number(v.trim())).filter((n) => !isNaN(n));
    }
    if (Array.isArray(val)) {
      return val.map((v) => Number(v)).filter((n) => !isNaN(n));
    }
    return undefined;
  }, z.array(z.number().int().positive()).optional()),
  soloConStockBajo: z.preprocess((val) => val === 'true' || val === true, z.boolean().optional()),
});
export type ComparativoInventarioQuery = z.infer<typeof comparativoInventarioQuerySchema>;

// RF-ADM-A1 / RF-SA-I3: resumen global del Super Admin (GET /administracion/dashboard/resumen)
export const resumenDashboardQuerySchema = z
  .object({
    desde: z.coerce.date().optional(),
    hasta: z.coerce.date().optional(),
  })
  .refine((d) => !d.desde || !d.hasta || d.desde <= d.hasta, {
    message: 'La fecha final no puede ser anterior a la inicial',
    path: ['hasta'],
  });
export type ResumenDashboardQuery = z.infer<typeof resumenDashboardQuerySchema>;

export const resumenDashboardResponseSchema = z.object({
  totalSucursales: z.number().int().nonnegative(),
  sucursalesActivas: z.number().int().nonnegative(),
  usuariosTotales: z.number().int().nonnegative(),
  usuariosActivos: z.number().int().nonnegative(),
  ventasConsolidadas: z.number(),
  gananciaNeta: z.number(),
  totalFacturas: z.number().int().nonnegative(),
  ticketPromedio: z.number(),
});
export type ResumenDashboardResponse = z.infer<typeof resumenDashboardResponseSchema>;

// ─── Contratos adicionales de analítica administrativa y MCP (E7, E8, E9, E10) ─

export interface ItemRankingVendedorDto {
  usuarioId: string;
  nombre: string;
  email: string;
  sucursalId: number;
  sucursalNombre?: string | null;
  totalFacturas: number;
  totalVentas: number;
  ticketPromedio: number;
}

export interface ItemVentaMetodoPagoDto {
  medioPago: string;
  monto: number;
  cantidadTransacciones: number;
  porcentaje: number;
}

export interface ItemDevolucionRangoDto {
  id: string;
  facturaId: string;
  consecutivoFactura: number;
  sucursalId: number;
  sucursalNombre?: string | null;
  productoId?: string;
  productoNombre?: string | null;
  cantidad: number;
  montoReembolso: number;
  motivo: string;
  reingresaStock: boolean;
  fecha: string;
}

export interface ItemFacturaAnuladaRangoDto {
  id: string;
  consecutivo: number;
  sucursalId: number;
  sucursalNombre?: string | null;
  total: number;
  fecha: string;
}

export interface ResumenDevolucionesAnulacionesDto {
  totalDevoluciones: number;
  montoTotalDevoluciones: number;
  totalAnuladas: number;
  montoTotalAnuladas: number;
  devoluciones: ItemDevolucionRangoDto[];
  anuladas: ItemFacturaAnuladaRangoDto[];
}

export interface MetricasComparacionSucursalDto {
  sucursalId: number;
  nombreSucursal: string;
  totalVentas: number;
  totalFacturas: number;
  ticketPromedio: number;
  gananciaNeta: number;
  personalTotal: number;
  personalActivo: number;
  personalInactivo: number;
  alertasStockBajo: number;
  productosAgotados: number;
}

export interface ComparacionSucursalesDto {
  sucursalA: MetricasComparacionSucursalDto;
  sucursalB: MetricasComparacionSucursalDto;
  diferencias: {
    diferenciaVentas: number;
    diferenciaFacturas: number;
    diferenciaTicketPromedio: number;
    diferenciaPersonalActivo: number;
    diferenciaAlertasStock: number;
  };
}

