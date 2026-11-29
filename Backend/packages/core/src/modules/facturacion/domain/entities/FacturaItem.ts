export class FacturaItem {
    constructor(
        public readonly id: string,
        public readonly facturaId: string,
        public readonly productoId: string,
        public readonly cantidad: number,
        public readonly precioUnitario: number,
        public readonly descuento: number,
        public readonly subtotal: number,
        public readonly productoNombre?: string | null,
        public readonly tarifaIva: number = 0,
        public readonly valorIva: number = 0,
    ) { }

    public static crear(
        id: string,
        facturaId: string,
        productoId: string,
        cantidad: number,
        precioUnitario: number,
        descuento: number = 0,
        productoNombre?: string | null,
        tarifaIva: number = 0,
    ): FacturaItem {
        const subtotal = Math.max(0, Math.round(((cantidad * precioUnitario) - descuento) * 100) / 100);
        const tarifaNormalizada = tarifaIva === 5 || tarifaIva === 19 ? tarifaIva : 0;
        const valorIva = Math.round(subtotal * (tarifaNormalizada / 100) * 100) / 100;
        return new FacturaItem(
            id,
            facturaId,
            productoId,
            cantidad,
            precioUnitario,
            descuento,
            subtotal,
            productoNombre,
            tarifaNormalizada,
            valorIva,
        );
    }
}
