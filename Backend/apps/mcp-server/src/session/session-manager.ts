import type { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import type { McpSessionContext } from './session.types.ts';

export const TTL_SESION_SSE_MS_POR_DEFECTO = 30 * 60 * 1000; // 30 minutos

/**
 * Representa una sesión activa, encapsulando su contexto de seguridad, transporte SSE y expiración.
 */
export interface SesionActiva {
  contexto: McpSessionContext;
  transport: SSEServerTransport;
  creadaEn: number;
  expiraEn: number;
}

/**
 * SessionManager — Registro central de conexiones y sesiones activas en el servidor MCP.
 *
 * Mantiene en memoria el estado de cada transporte SSE abierto con TTL configurable
 * para evitar acumulación indefinida de sesiones huérfanas.
 */
export class SessionManager {
  private readonly sesiones = new Map<string, SesionActiva>();
  private readonly ttlMs: number;

  constructor(ttlMs: number = TTL_SESION_SSE_MS_POR_DEFECTO) {
    this.ttlMs = ttlMs;
  }

  /**
   * Registra una nueva sesión activa asociándola a su ID de transporte.
   */
  public registrar(
    sessionId: string,
    contexto: McpSessionContext,
    transport: SSEServerTransport,
    ahora: number = Date.now(),
  ): void {
    this.purgarExpiradas(ahora);
    this.sesiones.set(sessionId, {
      contexto,
      transport,
      creadaEn: ahora,
      expiraEn: ahora + this.ttlMs,
    });
  }

  /**
   * Obtiene la sesión activa mediante su sessionId (si no ha expirado).
   */
  public obtener(sessionId: string, ahora: number = Date.now()): SesionActiva | undefined {
    const sesion = this.sesiones.get(sessionId);
    if (!sesion) return undefined;
    if (ahora > sesion.expiraEn) {
      this.sesiones.delete(sessionId);
      return undefined;
    }
    return sesion;
  }

  /**
   * Obtiene exclusivamente el contexto de seguridad de la sesión.
   */
  public obtenerContexto(sessionId: string, ahora: number = Date.now()): McpSessionContext | undefined {
    return this.obtener(sessionId, ahora)?.contexto;
  }

  /**
   * Remueve una sesión cuando la conexión SSE se cierra o finaliza.
   */
  public remover(sessionId: string): boolean {
    return this.sesiones.delete(sessionId);
  }

  /**
   * Elimina todas las sesiones cuyo TTL haya vencido.
   */
  public purgarExpiradas(ahora: number = Date.now()): number {
    let removidas = 0;
    for (const [id, sesion] of this.sesiones.entries()) {
      if (ahora > sesion.expiraEn) {
        this.sesiones.delete(id);
        removidas++;
      }
    }
    return removidas;
  }

  /**
   * Retorna la cantidad de sesiones concurrentes activas en el servidor.
   */
  public get cantidadSesionesActivas(): number {
    return this.sesiones.size;
  }
}
