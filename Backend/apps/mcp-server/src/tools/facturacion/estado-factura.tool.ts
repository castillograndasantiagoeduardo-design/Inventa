import { DomainError, Result } from '@inventa/shared-kernel';
import {
  PERMISSIONS,
  TOOL_NAMES,
  estadoFacturaMcpSchema,
  type EstadoFacturaMcpDTO,
  type McpStructuredData,
} from '@inventa/contracts';
import { Factura, FacturaNoEncontradaError } from '@inventa/core';
import type { AppContainer } from '@inventa/composition';
import type { DefinicionToolMcp } from '../../catalog/tool-definition.ts';
import type { McpSessionContext } from '../../session/index.ts';

export interface DetalleFacturaMcp {
  id: string;
  consecutivo: number;
  sucursalId: number;
  sucursalNombre?: string;
  clienteId: string;
  clienteNombre?: string;
  fecha: string;
  estado: 'emitida' | 'anulada';
  subtotal: number;
  iva: number;
  total: number;
  totalItems: number;
  items: {
    productoId: string;
    productoNombre?: string;
    cantidad: number;
    precioUnitario: number;
    subtotal: number;
  }[];
  metodosPago: string[];
}

async function enriquecerDetalleFactura(
  fac: Factura,
  container: AppContainer,
  sessionContext: McpSessionContext,
): Promise<DetalleFacturaMcp> {
  // Si la cabecera vino sin ítems, intentar obtener el detalle completo por ID
  let facturaCompleta = fac;
  if ((!fac.items || fac.items.length === 0) && container.facturacion?.obtenerFacturaPorId) {
    try {
      const detalleRes = await container.facturacion.obtenerFacturaPorId.execute({
        id: fac.id,
        actor: sessionContext.actor,
      });
      if (detalleRes.isSuccess) {
        facturaCompleta = detalleRes.value;
      }
    } catch {
      // Conservar la cabecera original si el caso de uso no está disponible
    }
  }

  let sucursalNombre: string | undefined;
  if (container.administracion?.listarSucursales) {
    try {
      const sucRes = await container.administracion.listarSucursales.execute();
      if (sucRes.isSuccess) {
        sucursalNombre = sucRes.value.find((s) => s.id === facturaCompleta.sucursalId)?.nombre;
      }
    } catch {
      // Silencioso: se conserva sucursalId como respaldo
    }
  }

  let clienteNombre: string | undefined;
  if (container.facturacion?.obtenerClientePorId) {
    try {
      const cliRes = await container.facturacion.obtenerClientePorId.execute({
        id: facturaCompleta.clienteId,
      });
      if (cliRes.isSuccess) {
        clienteNombre = cliRes.value.nombreRazonSocial;
      }
    } catch {
      // Silencioso: se conserva clienteId como respaldo
    }
  }

  const itemsBase = facturaCompleta.items ?? [];
  const nombresProductos = new Map<string, string>();
  if (itemsBase.length > 0 && container.inventario?.obtenerProductoPorId) {
    await Promise.all(
      itemsBase.map(async (it) => {
        if (nombresProductos.has(it.productoId)) return;
        try {
          const prodRes = await container.inventario.obtenerProductoPorId.execute({
            id: it.productoId,
          });
          if (prodRes.isSuccess) {
            nombresProductos.set(it.productoId, prodRes.value.nombre);
          }
        } catch {
          // Silencioso: se conserva productoId como respaldo
        }
      }),
    );
  }

  return {
    id: facturaCompleta.id,
    consecutivo: facturaCompleta.consecutivo,
    sucursalId: facturaCompleta.sucursalId,
    ...(sucursalNombre ? { sucursalNombre } : {}),
    clienteId: facturaCompleta.clienteId,
    ...(clienteNombre ? { clienteNombre } : {}),
    fecha:
      facturaCompleta.fecha instanceof Date
        ? facturaCompleta.fecha.toISOString()
        : String(facturaCompleta.fecha),
    estado: facturaCompleta.estado,
    subtotal: facturaCompleta.subtotal,
    iva: facturaCompleta.iva,
    total: facturaCompleta.total,
    totalItems: itemsBase.length,
    items: itemsBase.map((it) => ({
      productoId: it.productoId,
      ...(nombresProductos.has(it.productoId)
        ? { productoNombre: nombresProductos.get(it.productoId) }
        : {}),
      cantidad: it.cantidad,
      precioUnitario: it.precioUnitario,
      subtotal: it.subtotal,
    })),
    metodosPago: (facturaCompleta.pagos ?? []).map((p) => p.medioPago),
  };
}

/**
 * Tool MCP: 'estado-factura' (RF-MCP-B3).
 *
 * Consulta el estado, cliente, total y desglose de un comprobante de pago
 * usando búsqueda directa por UUID o consecutivo (sin listar 100 facturas en memoria).
 */
export const estadoFacturaTool: DefinicionToolMcp<EstadoFacturaMcpDTO, DetalleFacturaMcp> = {
  name: TOOL_NAMES.ESTADO_FACTURA,
  description:
    'Consulta los detalles de una factura (número, cliente, total, estado emitida/anulada y desglose de productos) por ID o consecutivo.',
  permisoRequerido: PERMISSIONS.FACTURACION_CONSULTAR,
  schema: estadoFacturaMcpSchema,

  handler: async (
    args: EstadoFacturaMcpDTO,
    container: AppContainer,
    sessionContext: McpSessionContext,
  ): Promise<Result<DetalleFacturaMcp, DomainError>> => {
    const numeroTexto = args.numeroFactura?.trim();

    // 1. Si viene un UUID o identificador con guiones, buscar directamente por ID
    if (numeroTexto && numeroTexto.includes('-') && container.facturacion.obtenerFacturaPorId) {
      const resultadoId = await container.facturacion.obtenerFacturaPorId.execute({
        id: numeroTexto,
        actor: sessionContext.actor,
      });

      if (resultadoId.isSuccess) {
        return Result.ok(await enriquecerDetalleFactura(resultadoId.value, container, sessionContext));
      }
    }

    // 2. Búsqueda directa en repositorio por consecutivo o texto (límite acotado)
    const consecutivoBuscado =
      args.facturaId ?? (numeroTexto && /^\d+$/.test(numeroTexto) ? Number(numeroTexto) : NaN);
    const filtroTexto = !Number.isNaN(consecutivoBuscado)
      ? String(consecutivoBuscado)
      : numeroTexto;

    const facturasResult = await container.facturacion.listarFacturas.execute({
      texto: filtroTexto,
      limite: 10,
      offset: 0,
      actor: sessionContext.actor,
      sucursalId: sessionContext.esGlobal ? undefined : sessionContext.sucursalId ?? undefined,
    });

    if (facturasResult.isFailure) {
      return Result.fail(facturasResult.error);
    }

    const listaFacturas: Factura[] = Array.isArray(facturasResult.value)
      ? facturasResult.value
      : facturasResult.value.items;

    const factura = listaFacturas.find((f: Factura) => {
      if (!Number.isNaN(consecutivoBuscado)) {
        return f.consecutivo === consecutivoBuscado;
      }
      return f.id === numeroTexto;
    });

    if (!factura) {
      return Result.fail(new FacturaNoEncontradaError());
    }

    return Result.ok(await enriquecerDetalleFactura(factura, container, sessionContext));
  },

  formateador: (fac: DetalleFacturaMcp): string => {
    const estadoIcon = fac.estado === 'emitida' ? '🟢 EMITIDA / VÁLIDA' : '🔴 ANULADA';
    const sedeTexto = fac.sucursalNombre
      ? `${fac.sucursalNombre} (Sede #${fac.sucursalId})`
      : `Sede #${fac.sucursalId}`;
    const clienteTexto = fac.clienteNombre
      ? `${fac.clienteNombre} (\`${fac.clienteId}\`)`
      : `\`${fac.clienteId}\``;

    const lineas = [
      `### 🧾 Factura Electrónica #${fac.consecutivo}\n`,
      `- **Estado:** ${estadoIcon}`,
      `- **ID Interno:** \`${fac.id}\``,
      `- **Sucursal:** ${sedeTexto}`,
      `- **Cliente:** ${clienteTexto}`,
      `- **Fecha de Emisión:** ${fac.fecha}`,
      `- **Subtotal:** $${fac.subtotal.toFixed(2)}`,
      `- **IVA:** $${fac.iva.toFixed(2)}`,
      `- **TOTAL:** $${fac.total.toFixed(2)}`,
      `- **Método(s) de Pago:** ${fac.metodosPago.length > 0 ? fac.metodosPago.join(', ') : 'Efectivo'}`,
      '',
    ];

    if (fac.items.length > 0) {
      lineas.push('#### Desglose de Artículos:');
      for (const item of fac.items) {
        const nombreProd = item.productoNombre
          ? `${item.productoNombre} (\`${item.productoId}\`)`
          : `Producto (\`${item.productoId}\`)`;
        lineas.push(
          `- ${item.cantidad}x ${nombreProd} a $${item.precioUnitario.toFixed(2)} c/u = **$${item.subtotal.toFixed(2)}**`,
        );
      }
    }

    return lineas.join('\n');
  },

  estructurador: (fac: DetalleFacturaMcp): McpStructuredData => ({
    tipo: 'tabla',
    titulo: `Factura #${fac.consecutivo}`,
    resumen: `${fac.estado === 'emitida' ? 'Emitida' : 'Anulada'} · Total $${fac.total.toLocaleString('es-CO')} · ${fac.clienteNombre ?? fac.clienteId}`,
    columnas: [
      { key: 'productoNombre', label: 'Producto' },
      { key: 'productoId', label: 'ID Producto', format: 'codigo' },
      { key: 'cantidad', label: 'Cant.', align: 'right', format: 'numero' },
      { key: 'precioUnitario', label: 'P. Unitario', align: 'right', format: 'moneda' },
      { key: 'subtotal', label: 'Subtotal', align: 'right', format: 'moneda' },
    ],
    filas: fac.items.map((it) => ({
      productoNombre: it.productoNombre ?? 'Producto',
      productoId: it.productoId,
      cantidad: it.cantidad,
      precioUnitario: it.precioUnitario,
      subtotal: it.subtotal,
    })),
    metadatos: {
      sucursalResuelta: {
        id: fac.sucursalId,
        nombre: fac.sucursalNombre ?? `Sede #${fac.sucursalId}`,
      },
      totalRegistros: fac.items.length,
    },
  }),
};
