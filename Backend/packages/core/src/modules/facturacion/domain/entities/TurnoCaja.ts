export class TurnoCaja {
    constructor(
        public readonly id: string,
        public readonly usuarioId: string,
        public readonly sucursalId: number,
        public readonly fondoInicial: number,
        public readonly fechaApertura: Date,
        public readonly fechaCierre: Date | null,
        public readonly fondoFinal: number | null = null,
        public readonly diferencia: number | null = null,
        public readonly tipoCierre: 'normal' | 'administrativo' = 'normal',
        public readonly cerradoPor: string | null = null,
        public readonly motivoCierre: string | null = null,
    ) { }

    /** Un turno está abierto mientras no tenga fecha de cierre. */
    public get estaAbierto(): boolean {
        return this.fechaCierre === null;
    }

    /** Un turno está cerrado cuando tiene fecha de cierre. */
    public get estaCerrado(): boolean {
        return this.fechaCierre !== null;
    }

    /**
     * Calcula la duración de un turno en minutos enteros no negativos
     * desde `fechaApertura` hasta `fechaCierre` (o hasta `ahora` si el turno sigue abierto).
     */
    public static calcularDuracionMinutos(
        fechaApertura: Date | string,
        fechaCierre?: Date | string | null,
        ahora: Date = new Date(),
    ): number {
        const inicio = fechaApertura instanceof Date ? fechaApertura : new Date(fechaApertura);
        const fin =
            fechaCierre !== undefined && fechaCierre !== null && fechaCierre !== ''
                ? (fechaCierre instanceof Date ? fechaCierre : new Date(fechaCierre))
                : ahora;

        if (isNaN(inicio.getTime()) || isNaN(fin.getTime())) {
            return 0;
        }

        return Math.max(0, Math.round((fin.getTime() - inicio.getTime()) / (60 * 1000)));
    }
}