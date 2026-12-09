import { DomainError, Result } from '@inventa/shared-kernel';
import {
  DESCRIPCION_EVENTO_RADIAN,
  type CodigoEventoRadian,
} from '@inventa/contracts';
import { TransicionRadianInvalidaError } from '../errors/FacturacionErrors.ts';
import { CalendarioHabilColombia } from './CalendarioHabilColombia.ts';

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

/** Quién emite cada evento en la vida real (en la demo el vendedor los SIMULA por el comprador). */
export const EMISOR_EVENTO_RADIAN: Record<CodigoEventoRadian, 'comprador' | 'vendedor'> = {
  '030': 'comprador',
  '031': 'comprador',
  '032': 'comprador',
  '033': 'comprador',
  '034': 'vendedor',
};

/**
 * Máquina pura de estados RADIAN para Factura Electrónica de Venta a crédito
 * (Resolución DIAN 000085 de 2022, Arts. 772–774 del Código de Comercio, Decreto 1154 de 2020).
 *
 * Flujo:
 *   030 Acuse de recibo → 032 Recibo del bien/servicio → dentro de 3 días hábiles:
 *     · 031 Reclamo (el comprador rechaza; la factura NO llega a título valor), o
 *     · 033 Aceptación expresa, o
 *     · si pasan 3 días hábiles sin reclamo, el VENDEDOR registra 034 Aceptación tácita.
 *
 * Los días hábiles se cuentan con la hora legal de Bogotá y el calendario completo de festivos.
 */
export class MaquinaEstadosRadian {
  public static readonly DIAS_HABILES_ACEPTACION_TACITA = 3;

  public static contarDiasHabilesTranscurridos(fechaInicio: Date, fechaFin: Date): number {
    return CalendarioHabilColombia.contarDiasHabilesEntre(fechaInicio, fechaFin);
  }

  public static validarTransicion(params: {
    nuevoEvento: CodigoEventoRadian;
    estadoDian: 'validada' | 'rechazada';
    esVentaACredito: boolean;
    eventosPrevios: ReadonlyArray<EventoRadianExistente>;
    fechaReferencia?: Date;
  }): Result<ResultadoTransicionRadian, DomainError> {
    const ahora = params.fechaReferencia ?? new Date();
    const fallo = (mensaje: string) => Result.fail<ResultadoTransicionRadian, DomainError>(
      new TransicionRadianInvalidaError(mensaje),
    );
    const ok = (codigo: CodigoEventoRadian, extra: Partial<ResultadoTransicionRadian> = {}) =>
      Result.ok<ResultadoTransicionRadian, DomainError>({
        codigoEvento: codigo,
        descripcionEvento: DESCRIPCION_EVENTO_RADIAN[codigo],
        convierteEnTituloValor: false,
        esAutomaticoTacito: false,
        diasHabilesDesde032: null,
        ...extra,
      });

    if (params.estadoDian !== 'validada') {
      return fallo('No se pueden registrar eventos RADIAN sobre una factura no validada por la DIAN.');
    }
    if (!params.esVentaACredito) {
      return fallo(
        'Los eventos RADIAN para constituir Título Valor aplican solo a facturas electrónicas de venta a crédito/plazo.',
      );
    }

    const codigosPrevios = new Set(params.eventosPrevios.map((e) => e.codigoEvento));

    if (codigosPrevios.has(params.nuevoEvento)) {
      return fallo(
        `El evento RADIAN ${params.nuevoEvento} (${DESCRIPCION_EVENTO_RADIAN[params.nuevoEvento]}) ya fue registrado para esta factura.`,
      );
    }
    if (codigosPrevios.has('031')) {
      return fallo('La factura tiene un Reclamo (031) registrado: su estado RADIAN es definitivo y no puede volverse Título Valor.');
    }
    if (codigosPrevios.has('033') || codigosPrevios.has('034')) {
      return fallo('La factura ya es Título Valor (evento 033 o 034 registrado): su estado RADIAN es definitivo.');
    }

    if (params.nuevoEvento === '030') {
      return ok('030');
    }

    if (params.nuevoEvento === '032') {
      if (!codigosPrevios.has('030')) {
        return fallo('Orden RADIAN violado: no se puede registrar 032 (Recibo del bien/servicio) sin 030 (Acuse de recibo).');
      }
      return ok('032', { diasHabilesDesde032: 0 });
    }

    // 031, 033 y 034 requieren 030 y 032
    const evento032 = params.eventosPrevios.find((e) => e.codigoEvento === '032');
    if (!codigosPrevios.has('030') || !evento032) {
      return fallo(
        `Orden RADIAN violado: para registrar ${params.nuevoEvento} deben existir antes los eventos 030 (Acuse de recibo) y 032 (Recibo del bien/servicio).`,
      );
    }

    const diasHabiles = MaquinaEstadosRadian.contarDiasHabilesTranscurridos(evento032.fechaEvento, ahora);
    const plazo = MaquinaEstadosRadian.DIAS_HABILES_ACEPTACION_TACITA;

    if (params.nuevoEvento === '031') {
      if (diasHabiles > plazo) {
        return fallo(
          `El plazo para reclamar venció: han pasado ${diasHabiles} días hábiles desde el recibo (032) y la ley da ${plazo}.`,
        );
      }
      return ok('031', { diasHabilesDesde032: diasHabiles });
    }

    if (params.nuevoEvento === '033') {
      return ok('033', { convierteEnTituloValor: true, diasHabilesDesde032: diasHabiles });
    }

    // 034: Aceptación tácita — la registra el vendedor tras 3 días hábiles completos sin reclamo.
    if (diasHabiles < plazo) {
      return fallo(
        `Aún no procede la Aceptación Tácita (034): han pasado ${diasHabiles} día(s) hábil(es) desde el recibo (032); la ley exige ${plazo} días hábiles sin reclamo.`,
      );
    }
    return ok('034', {
      convierteEnTituloValor: true,
      esAutomaticoTacito: true,
      diasHabilesDesde032: diasHabiles,
    });
  }
}
