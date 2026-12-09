import { FacturaItem } from './FacturaItem.ts';
import { FacturaPago } from './FacturaPago.ts';
import type { DevolucionVenta } from './DevolucionVenta.ts';
import type { FacturaElectronicaDianDto } from '@inventa/contracts';

export type EstadoFactura = 'emitida' | 'anulada';

export class Factura {
    constructor(
        public readonly id: string,
        public readonly consecutivo: number,
        public readonly clienteId: string,
        public readonly usuarioId: string,
        public readonly sucursalId: number,
        public readonly turnoCajaId: string | null,
        public readonly subtotal: number,
        public readonly iva: number,
        public readonly total: number,
        public readonly estado: EstadoFactura,
        public readonly anuladaPor: string | null,
        public readonly fecha: Date,
        public readonly items: FacturaItem[] = [],
        public readonly pagos: FacturaPago[] = [],
        public readonly clienteNombre?: string | null,
        public readonly clienteDocumento?: string | null,
        public readonly cajeroNombre?: string | null,
        public readonly tipoVenta?: 'POS' | 'B2B' | null,
        public readonly devoluciones?: DevolucionVenta[],
        public readonly reteFuente: number = 0,
        public readonly reteIva: number = 0,
        public readonly reteIca: number = 0,
        public readonly totalRetenciones: number = 0,
        public readonly netoAPagar: number = total,
        public readonly dian: FacturaElectronicaDianDto | null = null,
    ) { }

    /**
     * Suma de reembolsos asociados a devoluciones registradas contra esta factura.
     */
    public get totalDevuelto(): number {
        if (!this.devoluciones || this.devoluciones.length === 0) return 0;
        const total = this.devoluciones.reduce((acc, d) => acc + (d.montoReembolso || 0), 0);
        return Math.round(total * 100) / 100;
    }

    /**
     * Total neto vigente de la factura tras descontar reembolsos por devoluciones.
     */
    public get totalNeto(): number {
        return Math.max(0, Math.round((this.total - this.totalDevuelto) * 100) / 100);
    }

    /**
     * Calcula los totales a partir de los ítems respetando redondeo a 2 decimales.
     * Retrocompatible: si una línea no incluye `tarifaIva` (flujo mostrador POS B2C legacy), su IVA es 0.00;
     * si incluye `tarifaIva` (0, 5 o 19 en B2B), liquida el IVA por renglón.
     */
    public static calcularTotales(
        items: { cantidad: number; precioUnitario: number; descuento?: number; tarifaIva?: number }[],
    ): {
        subtotal: number;
        iva: number;
        total: number;
    } {
        let sumaSubtotales = 0;
        let sumaIva = 0;
        for (const item of items) {
            const desc = item.descuento ?? 0;
            const linea = Math.max(0, Math.round(((item.cantidad * item.precioUnitario) - desc) * 100) / 100);
            const tarifa = item.tarifaIva === 5 || item.tarifaIva === 19 ? item.tarifaIva : 0;
            const ivaLinea = Math.round(linea * (tarifa / 100) * 100) / 100;
            sumaSubtotales += linea;
            sumaIva += ivaLinea;
        }
        const subtotal = Math.round(sumaSubtotales * 100) / 100;
        const iva = Math.round(sumaIva * 100) / 100;
        const total = Math.round((subtotal + iva) * 100) / 100;
        return { subtotal, iva, total };
    }
}
