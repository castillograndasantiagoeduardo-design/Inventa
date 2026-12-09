import {
  emitirFacturaDianOpcionesSchema,
  registrarEventoRadianSchema,
} from '@inventa/contracts';
import type { AppContainer } from '@inventa/composition';
import { presentResult } from '../../presenters/result.presenter.ts';
import { leerJson, safeHandler } from '../../utils/handler.ts';
import { obtenerActor } from '../../utils/actor.ts';

export function obtenerFacturaDianController(container: AppContainer) {
  return safeHandler(async (c) => {
    const id = c.req.param('id');
    if (!id || id.trim() === '') {
      return c.json({ error: 'VALIDATION_ERROR', message: 'ID de factura requerido.' }, 400);
    }
    const result = await container.facturacion.obtenerFacturaElectronicaDian.execute(id);
    return presentResult(c, result, 200);
  });
}

export function emitirFacturaDianController(container: AppContainer) {
  return safeHandler(async (c) => {
    const id = c.req.param('id');
    if (!id || id.trim() === '') {
      return c.json({ error: 'VALIDATION_ERROR', message: 'ID de factura requerido.' }, 400);
    }
    const rawBody = await leerJson(c).catch(() => ({}));
    const parsed = emitirFacturaDianOpcionesSchema.safeParse(rawBody ?? {});
    if (!parsed.success) {
      return c.json({ error: 'VALIDATION_ERROR', issues: parsed.error.errors }, 400);
    }
    const actor = obtenerActor(c);
    const result = await container.facturacion.emitirFacturaElectronicaDian.execute({
      facturaId: id,
      forzarSimulacionErrorCuadre: parsed.data.forzarSimulacionErrorCuadre,
      actor,
    });
    return presentResult(c, result, 201);
  });
}

export function registrarEventoRadianController(container: AppContainer) {
  return safeHandler(async (c) => {
    const id = c.req.param('id');
    if (!id || id.trim() === '') {
      return c.json({ error: 'VALIDATION_ERROR', message: 'ID de factura requerido.' }, 400);
    }
    const parsed = registrarEventoRadianSchema.safeParse(await leerJson(c));
    if (!parsed.success) {
      return c.json({ error: 'VALIDATION_ERROR', issues: parsed.error.errors }, 400);
    }
    const actor = obtenerActor(c);
    const result = await container.facturacion.registrarEventoRadian.execute({
      facturaId: id,
      codigoEvento: parsed.data.codigoEvento,
      observacion: parsed.data.observacion ?? null,
      actor,
    });
    return presentResult(c, result, 201);
  });
}
