/**
 * pos.errors.ts — Normalización de errores para los hooks de la terminal POS.
 *
 * Homologado con el patrón de manejo de errores de features/admin-sucursal y features/administracion.
 */

/**
 * Extrae un mensaje legible para el usuario a partir de una excepción desconocida.
 */
export function extraerMensajeError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  if (typeof err === 'string' && err.trim().length > 0) {
    return err;
  }
  if (
    typeof err === 'object' &&
    err !== null &&
    'message' in err &&
    typeof (err as { message?: unknown }).message === 'string' &&
    (err as { message: string }).message.trim().length > 0
  ) {
    return (err as { message: string }).message;
  }
  return fallback;
}
