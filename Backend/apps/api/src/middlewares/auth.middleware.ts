import { Context, Next } from 'hono';
import { AppContainer } from '@inventa/composition';
import { presentResult } from '../presenters/result.presenter.ts';
import { extraerAccessTokenDeContexto } from '../utils/cookie.ts';
import { CLAVE_IDENTIDAD } from '../utils/identidad.ts';
import { obtenerIp } from '../utils/ip.ts';

export function authMiddleware(container: AppContainer, permisoRequerido?: string | string[]) {
  return async (c: Context, next: Next) => {
    const token = extraerAccessTokenDeContexto(c);

    if (!token) {
      return c.json({ error: 'TOKEN_INVALIDO', message: 'Falta token de autorización' }, 401);
    }

    const result = await container.autenticacion.validarPermiso.execute({
      accessToken: token,
      permisoRequerido,
      ip: obtenerIp(c),
      metodo: c.req.method,
      ruta: c.req.path,
    });

    if (result.isFailure) {
      return presentResult(c, result);
    }

    // Token válido: dejamos la identidad disponible para los controladores
    // (se lee con obtenerIdentidad(c) en utils/identidad.ts).
    c.set(CLAVE_IDENTIDAD, result.value);

    await next();
  };
}