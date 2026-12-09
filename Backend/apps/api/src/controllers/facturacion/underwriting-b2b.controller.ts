import {
  evaluarUnderwritingCreditoSchema,
  firmarPagareElectronicoSchema,
  validarNitColombia,
  validarNitRequestSchema,
} from '@inventa/contracts';
import type { AppContainer } from '@inventa/composition';
import { presentResult } from '../../presenters/result.presenter.ts';
import { leerJson, safeHandler } from '../../utils/handler.ts';
import { obtenerActor } from '../../utils/actor.ts';

export function validarNitColombiaController() {
  return safeHandler(async (c) => {
    const parsed = validarNitRequestSchema.safeParse(await leerJson(c));
    if (!parsed.success) {
      return c.json({ error: 'VALIDATION_ERROR', issues: parsed.error.errors }, 400);
    }
    const resultado = validarNitColombia(parsed.data.nit, {
      exigirGuionDv: true,
    });
    return c.json(resultado, 200);
  });
}

/** Perfil fiscal del emisor y parámetros vigentes: el frontend los usa para la vista previa de impuestos. */
export function obtenerParametrosFiscalesController(container: AppContainer) {
  return safeHandler((c) => {
    return Promise.resolve(c.json(container.facturacion.configuracionFiscal, 200));
  });
}

export function evaluarUnderwritingController(container: AppContainer) {
  return safeHandler(async (c) => {
    const id = c.req.param('id');
    if (!id || id.trim() === '') {
      return c.json({ error: 'VALIDATION_ERROR', message: 'ID de cliente B2B requerido.' }, 400);
    }
    const parsed = evaluarUnderwritingCreditoSchema.safeParse(await leerJson(c));
    if (!parsed.success) {
      return c.json({ error: 'VALIDATION_ERROR', issues: parsed.error.errors }, 400);
    }
    const actor = obtenerActor(c);
    const result = await container.facturacion.evaluarUnderwritingCreditoB2B.execute({
      clienteId: id,
      ...parsed.data,
      actor,
    });
    return presentResult(c, result, 201);
  });
}

export function firmarPagareElectronicoController(container: AppContainer) {
  return safeHandler(async (c) => {
    const id = c.req.param('id');
    if (!id || id.trim() === '') {
      return c.json(
        { error: 'VALIDATION_ERROR', message: 'ID de solicitud de crédito requerido.' },
        400,
      );
    }
    const parsed = firmarPagareElectronicoSchema.safeParse(await leerJson(c));
    if (!parsed.success) {
      return c.json({ error: 'VALIDATION_ERROR', issues: parsed.error.errors }, 400);
    }
    const actor = obtenerActor(c);
    const result = await container.facturacion.firmarPagareElectronico.execute({
      solicitudId: id,
      ...parsed.data,
      actor,
    });
    return presentResult(c, result, 200);
  });
}
