import { DomainError, Result } from '@inventa/shared-kernel';
import {
  RangoExcedeMaximoError,
  RangoFechasInvalidoError,
} from '../errors/AdministracionErrors.ts';

export type PeriodoFlexibleInput =
  | 'hoy'
  | 'ayer'
  | 'semana'
  | 'mes'
  | 'año'
  | 'anio'
  | 'personalizado'
  | string;

export interface OpcionesRangoFlexibleBogota {
  periodo?: PeriodoFlexibleInput;
  ultimosDias?: number;
  fechaInicio?: string;
  fechaFin?: string;
  ahora?: Date;
}

export interface RangoFlexibleBogota {
  desde: Date;
  hasta: Date;
  desdeStr: string;
  hastaStr: string;
  dias: number;
  etiqueta: string;
}

export interface RangoBogotaProcesado {
  desde: Date;
  hasta: Date;
  desdeStr: string;
  hastaStr: string;
  dias: number;
  granularidad: 'hora' | 'dia' | 'semana';
  periodoAnterior: {
    desde: Date;
    hasta: Date;
    desdeStr: string;
    hastaStr: string;
  };
}

export class FechaBogotaUtils {
  private static readonly OFFSET_BOGOTA = '-05:00';
  private static readonly OFFSET_BOGOTA_MS = -5 * 60 * 60 * 1000;
  private static readonly MAX_DIAS_PERMITIDOS = 366;

  /**
   * Formatea un objeto Date en YYYY-MM-DD según la zona horaria America/Bogota (UTC-5),
   * evitando el desfase de día que produce `toISOString().split('T')[0]` en horas nocturnas.
   */
  public static formatearFechaBogota(fecha: Date = new Date()): string {
    const bogotaTime = new Date(fecha.getTime() + this.OFFSET_BOGOTA_MS);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${bogotaTime.getUTCFullYear()}-${pad(bogotaTime.getUTCMonth() + 1)}-${pad(bogotaTime.getUTCDate())}`;
  }

  /**
   * Suma o resta días calendario a una cadena YYYY-MM-DD en zona Bogotá.
   */
  public static desplazarDiasBogota(fechaIsoStr: string, deltaDias: number): string {
    const dStr = fechaIsoStr.slice(0, 10);
    const base = new Date(`${dStr}T12:00:00.000Z`);
    base.setUTCDate(base.getUTCDate() + deltaDias);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${base.getUTCFullYear()}-${pad(base.getUTCMonth() + 1)}-${pad(base.getUTCDate())}`;
  }

  /**
   * Construye los límites exactos de inicio (00:00:00.000) y fin (23:59:59.999) del día en America/Bogota.
   */
  public static limitesDiaBogota(desdeStr: string, hastaStr: string = desdeStr): { desde: Date; hasta: Date } {
    const dStr = desdeStr.slice(0, 10);
    const hStr = hastaStr.slice(0, 10);
    return {
      desde: new Date(`${dStr}T00:00:00.000${this.OFFSET_BOGOTA}`),
      hasta: new Date(`${hStr}T23:59:59.999${this.OFFSET_BOGOTA}`),
    };
  }

  /**
   * Resuelve de forma unificada cualquier período flexible en zona America/Bogota:
   * - 'hoy', 'ayer', 'semana' (últimos 7 días), 'mes' (mes en curso), 'año'/'anio' (año en curso)
   * - 'ultimos_N_dias' / 'últimos N días' / 'Nd' / parámetro `ultimosDias`
   * - 'personalizado' o par `fechaInicio` / `fechaFin` validado.
   */
  public static resolverRangoFlexible(
    opciones: OpcionesRangoFlexibleBogota = {},
  ): Result<RangoFlexibleBogota, DomainError> {
    try {
      const ahora = opciones.ahora ?? new Date();
      const hoyStr = this.formatearFechaBogota(ahora);
      const periodoRaw = (opciones.periodo ?? '').trim().toLowerCase();
      const periodoNorm = periodoRaw.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

      let desdeStr = hoyStr;
      let hastaStr = hoyStr;
      let etiqueta = 'Hoy';

      // 1. Si se indica ultimosDias explícito o patrón "ultimos N dias" / "Nd"
      const matchUltimosDias =
        periodoNorm.match(/(?:ultimos?|pasados?)\s*(\d+)\s*dias?/) ||
        periodoNorm.match(/^ultimos_(\d+)_dias$/) ||
        periodoNorm.match(/^(\d+)\s*d(?:ias?)?$/);

      const diasSolicitados =
        opciones.ultimosDias !== undefined
          ? Number(opciones.ultimosDias)
          : matchUltimosDias
          ? Number(matchUltimosDias[1])
          : undefined;

      if (diasSolicitados !== undefined && periodoNorm !== 'personalizado') {
        if (!Number.isInteger(diasSolicitados) || diasSolicitados <= 0) {
          return Result.fail(new RangoFechasInvalidoError());
        }
        if (diasSolicitados > this.MAX_DIAS_PERMITIDOS) {
          return Result.fail(new RangoExcedeMaximoError(this.MAX_DIAS_PERMITIDOS));
        }
        desdeStr = this.desplazarDiasBogota(hoyStr, -(diasSolicitados - 1));
        hastaStr = hoyStr;
        etiqueta = diasSolicitados === 1 ? 'Hoy' : `Últimos ${diasSolicitados} días`;
      } else if (
        periodoNorm === 'personalizado' ||
        (!periodoNorm && (opciones.fechaInicio || opciones.fechaFin))
      ) {
        if (!opciones.fechaInicio) {
          return Result.fail(new RangoFechasInvalidoError());
        }
        desdeStr = opciones.fechaInicio.trim().slice(0, 10);
        hastaStr = (opciones.fechaFin?.trim() || hoyStr).slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(desdeStr) || !/^\d{4}-\d{2}-\d{2}$/.test(hastaStr)) {
          return Result.fail(new RangoFechasInvalidoError());
        }
        etiqueta = desdeStr === hastaStr ? `Fecha ${desdeStr}` : `${desdeStr} a ${hastaStr}`;
      } else if (periodoNorm === 'ayer') {
        const ayerStr = this.desplazarDiasBogota(hoyStr, -1);
        desdeStr = ayerStr;
        hastaStr = ayerStr;
        etiqueta = 'Ayer';
      } else if (periodoNorm === 'semana') {
        desdeStr = this.desplazarDiasBogota(hoyStr, -6);
        hastaStr = hoyStr;
        etiqueta = 'Últimos 7 días';
      } else if (periodoNorm === 'mes') {
        desdeStr = `${hoyStr.slice(0, 7)}-01`;
        hastaStr = hoyStr;
        etiqueta = 'Mes actual';
      } else if (periodoNorm === 'ano' || periodoNorm === 'anio' || periodoRaw === 'año') {
        desdeStr = `${hoyStr.slice(0, 4)}-01-01`;
        hastaStr = hoyStr;
        etiqueta = 'Año actual';
      } else if (!periodoNorm || periodoNorm === 'hoy') {
        if (opciones.fechaInicio) {
          desdeStr = opciones.fechaInicio.trim().slice(0, 10);
          hastaStr = (opciones.fechaFin?.trim() || desdeStr).slice(0, 10);
          if (!/^\d{4}-\d{2}-\d{2}$/.test(desdeStr) || !/^\d{4}-\d{2}-\d{2}$/.test(hastaStr)) {
            return Result.fail(new RangoFechasInvalidoError());
          }
          etiqueta = desdeStr === hastaStr ? `Fecha ${desdeStr}` : `${desdeStr} a ${hastaStr}`;
        } else {
          desdeStr = hoyStr;
          hastaStr = hoyStr;
          etiqueta = 'Hoy';
        }
      } else if (/^\d{4}-\d{2}-\d{2}$/.test(periodoNorm)) {
        // Si pasan directamente una fecha YYYY-MM-DD como periodo
        desdeStr = periodoNorm;
        hastaStr = (opciones.fechaFin?.trim() || periodoNorm).slice(0, 10);
        etiqueta = desdeStr === hastaStr ? `Fecha ${desdeStr}` : `${desdeStr} a ${hastaStr}`;
      } else {
        return Result.fail(new RangoFechasInvalidoError());
      }

      const procesado = this.procesarRango(desdeStr, hastaStr);
      return Result.ok({
        desde: procesado.desde,
        hasta: procesado.hasta,
        desdeStr: procesado.desdeStr,
        hastaStr: procesado.hastaStr,
        dias: procesado.dias,
        etiqueta,
      });
    } catch (err) {
      if (err instanceof DomainError) {
        return Result.fail(err);
      }
      return Result.fail(new RangoFechasInvalidoError());
    }
  }

  /**
   * Procesa un rango de fechas en zona horaria America/Bogotá (UTC-5),
   * validando consistencia, máximo de días y calculando el período anterior equivalente.
   */
  public static procesarRango(desdeStr: string, hastaStr: string): RangoBogotaProcesado {
    const dStr = desdeStr.slice(0, 10);
    const hStr = hastaStr.slice(0, 10);

    const desde = new Date(`${dStr}T00:00:00.000${this.OFFSET_BOGOTA}`);
    const hasta = new Date(`${hStr}T23:59:59.999${this.OFFSET_BOGOTA}`);

    if (isNaN(desde.getTime()) || isNaN(hasta.getTime())) {
      throw new RangoFechasInvalidoError();
    }

    if (desde > hasta) {
      throw new RangoFechasInvalidoError();
    }

    // Cálculo de días calendario completos inclusivos
    const msPorDia = 24 * 60 * 60 * 1000;
    const dias = Math.round((hasta.getTime() - desde.getTime()) / msPorDia);

    if (dias > this.MAX_DIAS_PERMITIDOS) {
      throw new RangoExcedeMaximoError(this.MAX_DIAS_PERMITIDOS);
    }

    // Granularidad según requerimiento:
    // - 1 día: 'hora'
    // - <= 90 días: 'dia'
    // - > 90 días: 'semana'
    const granularidad: 'hora' | 'dia' | 'semana' =
      dias <= 1 ? 'hora' : dias <= 90 ? 'dia' : 'semana';

    // Período anterior de igual duración:
    // Desde anterior = (días) días antes de la fecha inicial
    // Hasta anterior = 1 día antes de la fecha inicial
    const fDesde = new Date(`${dStr}T12:00:00.000Z`);
    const fHastaAnterior = new Date(fDesde);
    fHastaAnterior.setUTCDate(fHastaAnterior.getUTCDate() - 1);

    const fDesdeAnterior = new Date(fDesde);
    fDesdeAnterior.setUTCDate(fDesdeAnterior.getUTCDate() - dias);

    const pad = (n: number) => String(n).padStart(2, '0');
    const toIsoDate = (d: Date) =>
      `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

    const desdeAnteriorStr = toIsoDate(fDesdeAnterior);
    const hastaAnteriorStr = toIsoDate(fHastaAnterior);

    const desdeAnterior = new Date(`${desdeAnteriorStr}T00:00:00.000${this.OFFSET_BOGOTA}`);
    const hastaAnterior = new Date(`${hastaAnteriorStr}T23:59:59.999${this.OFFSET_BOGOTA}`);

    return {
      desde,
      hasta,
      desdeStr: dStr,
      hastaStr: hStr,
      dias,
      granularidad,
      periodoAnterior: {
        desde: desdeAnterior,
        hasta: hastaAnterior,
        desdeStr: desdeAnteriorStr,
        hastaStr: hastaAnteriorStr,
      },
    };
  }

  /**
   * Formatea un período en etiqueta amigable en español.
   */
  public static formatearEtiquetaPeriodo(
    periodo: string,
    granularidad: 'hora' | 'dia' | 'semana',
  ): string {
    if (granularidad === 'hora') {
      const horaNum = parseInt(periodo.split(':')[0], 10);
      if (isNaN(horaNum)) return periodo;
      const ampm = horaNum >= 12 ? 'PM' : 'AM';
      const h12 = horaNum % 12 === 0 ? 12 : horaNum % 12;
      return `${h12} ${ampm}`;
    }

    if (granularidad === 'dia') {
      // YYYY-MM-DD
      const partes = periodo.split('-');
      if (partes.length === 3) {
        const dia = partes[2];
        const meses = [
          'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
          'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
        ];
        const mesIdx = parseInt(partes[1], 10) - 1;
        return `${dia} ${meses[mesIdx] ?? partes[1]}`;
      }
      return periodo;
    }

    if (granularidad === 'semana') {
      // YYYY-Www
      const partes = periodo.split('-W');
      if (partes.length === 2) {
        return `Sem ${partes[1]}`;
      }
      return periodo;
    }

    return periodo;
  }
}
