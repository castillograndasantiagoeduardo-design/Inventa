import { DomainError, Result } from '@inventa/shared-kernel';
import {
  DESCRIPCION_EVENTO_RADIAN,
  type CodigoEventoRadian,
} from '@inventa/contracts';
import { TransicionRadianInvalidaError } from '../errors/FacturacionErrors.ts';

export interface EventoRadianExistente {
  codigoEvento: CodigoEventoRadian;
  fechaEvento: Date;
}

export interface ResultadoTransicionRadian {
  codigoEvento: CodigoEventoRadian;
  descripcionEvento: string;
  convierteEnTituloValor: boolean;
  esAutomaticoTacito: boolean;
  diasHabilesDesde032: number | null;
}

/** Festivos fijos nacionales de Colombia en formato MM-DD (criterio comercial Código de Comercio). */
const FESTIVOS_FIJOS_COLOMBIA = new Set([
  '01-01',
  '05-01',
  '07-20',
  '08-07',
  '12-08',
  '12-25',
]);

/**
 * Máquina pura de estados para eventos RADIAN de Factura Electrónica de Venta a crédito
 * (Resolución DIAN 000085 de 2022 y Art. 772–774 del Código de Comercio Colombiano).
 *
 * Orden estricto obligatorio:
 *   030 (Acuse de recibo) -> 032 (Recibo del bien/servicio) -> 033 (Aceptación expresa) | 034 (Aceptación tácita >= 3 días hábiles)
 */
export class MaquinaEstadosRadian {
  public static readonly DIAS_HABILES_ACEPTACION_TACITA = 3;

  public static esDiaHabilColombia(fecha: Date): boolean {
    const diaSemana = fecha.getUTCDay();
    if (diaSemana === 0 || diaSemana === 6) return false;
    const mm = String(fecha.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(fecha.getUTCDate()).padStart(2, '0');
    return !FESTIVOS_FIJOS_COLOMBIA.has(`${mm}-${dd}`);
  }

  /**
   * Cuenta los días hábiles completos transcurridos después de `fechaInicio` hasta `fechaFin`.
   */
  public static contarDiasHabilesTranscurridos(fechaInicio: Date, fechaFin: Date): number {
    if (fechaFin.getTime() <= fechaInicio.getTime()) return 0;

    const msDia = 24 * 60 * 60 * 1000;
    const cursor = new Date(Date.UTC(
      fechaInicio.getUTCFullYear(),
      fechaInicio.getUTCMonth(),
      fechaInicio.getUTCDate(),
    ) + msDia);

    const limite = new Date(Date.UTC(
      fechaFin.getUTCFullYear(),
      fechaFin.getUTCMonth(),
      fechaFin.getUTCDate(),
    ));

    let habiles = 0;
    while (cursor.getTime() <= limite.getTime()) {
      if (MaquinaEstadosRadian.esDiaHabilColombia(cursor)) {
        habiles++;
      }
      cursor.setTime(cursor.getTime() + msDia);
    }
    return habiles;
  }

  public static validarTransicion(params: {
    nuevoEvento: CodigoEventoRadian;
    estadoDian: 'validada' | 'rechazada';
    esVentaACredito: boolean;
    eventosPrevios: ReadonlyArray<EventoRadianExistente>;
    fechaReferencia?: Date;
  }): Result<ResultadoTransicionRadian, DomainError> {
    const ahora = params.fechaReferencia ?? new Date();

    if (params.estadoDian !== 'validada') {
      return Result.fail(
        new TransicionRadianInvalidaError(
          'No se pueden registrar eventos RADIAN sobre una factura no validada previamente por la DIAN.',
        ),
      );
    }

    if (!params.esVentaACredito) {
      return Result.fail(
        new TransicionRadianInvalidaError(
          'Los eventos RADIAN para constituir Título Valor aplican exclusivamente a facturas electrónicas de venta a crédito/plazo.',
        ),
      );
    }

    const codigosPrevios = new Set(params.eventosPrevios.map((e) => e.codigoEvento));

    if (codigosPrevios.has(params.nuevoEvento)) {
      return Result.fail(
        new TransicionRadianInvalidaError(
          `El evento RADIAN ${params.nuevoEvento} (${DESCRIPCION_EVENTO_RADIAN[params.nuevoEvento]}) ya fue registrado previamente para esta factura.`,
        ),
      );
    }

    if (codigosPrevios.has('033') || codigosPrevios.has('034')) {
      return Result.fail(
        new TransicionRadianInvalidaError(
          'La factura ya ostenta calidad firme de Título Valor (evento 033 o 034 registrado); su estado RADIAN es definitivo.',
        ),
      );
    }

    if (params.nuevoEvento === '030') {
      return Result.ok({
        codigoEvento: '030',
        descripcionEvento: DESCRIPCION_EVENTO_RADIAN['030'],
        convierteEnTituloValor: false,
        esAutomaticoTacito: false,
        diasHabilesDesde032: null,
      });
    }

    if (params.nuevoEvento === '032') {
      if (!codigosPrevios.has('030')) {
        return Result.fail(
          new TransicionRadianInvalidaError(
            'Prelación RADIAN violada: no se puede registrar 032 (Recibo del bien/servicio) sin haber registrado primero 030 (Acuse de recibo de la factura).',
          ),
        );
      }
      return Result.ok({
        codigoEvento: '032',
        descripcionEvento: DESCRIPCION_EVENTO_RADIAN['032'],
        convierteEnTituloValor: false,
        esAutomaticoTacito: false,
        diasHabilesDesde032: 0,
      });
    }

    // Eventos 033 y 034 requieren obligatoriamente 030 y 032
    const evento032 = params.eventosPrevios.find((e) => e.codigoEvento === '032');
    if (!codigosPrevios.has('030') || !evento032) {
      return Result.fail(
        new TransicionRadianInvalidaError(
          `Prelación RADIAN violada: para registrar ${params.nuevoEvento} deben existir previamente los eventos 030 (Acuse de recibo) y 032 (Recibo de mercancía/servicio).`,
        ),
      );
    }

    const diasHabiles = MaquinaEstadosRadian.contarDiasHabilesTranscurridos(
      evento032.fechaEvento,
      ahora,
    );

    if (params.nuevoEvento === '033') {
      return Result.ok({
        codigoEvento: '033',
        descripcionEvento: DESCRIPCION_EVENTO_RADIAN['033'],
        convierteEnTituloValor: true,
        esAutomaticoTacito: false,
        diasHabilesDesde032: diasHabiles,
      });
    }

    // Evento 034: Aceptación tácita tras 3 días hábiles completos desde 032
    if (diasHabiles < MaquinaEstadosRadian.DIAS_HABILES_ACEPTACION_TACITA) {
      return Result.fail(
        new TransicionRadianInvalidaError(
          `Aún no procede la Aceptación Tácita (034): han transcurrido ${diasHabiles} día(s) hábil(es) desde el recibo de mercancía (032); la ley exige mínimo ${MaquinaEstadosRadian.DIAS_HABILES_ACEPTACION_TACITA} días hábiles sin reclamo.`,
        ),
      );
    }

    return Result.ok({
      codigoEvento: '034',
      descripcionEvento: DESCRIPCION_EVENTO_RADIAN['034'],
      convierteEnTituloValor: true,
      esAutomaticoTacito: true,
      diasHabilesDesde032: diasHabiles,
    });
  }
}
