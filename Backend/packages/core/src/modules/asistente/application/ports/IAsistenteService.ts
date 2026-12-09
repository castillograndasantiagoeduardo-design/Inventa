import { DomainError, Result } from '@inventa/shared-kernel';
import type {
  ConfirmacionPendienteToolDTO,
  ResultadoToolChatDTO,
} from '@inventa/contracts';

export interface MensajeHistorial {
  rol: 'user' | 'model' | 'assistant';
  texto: string;
}

export interface PeticionAsistenteInput {
  mensaje: string;
  tokenJwt: string;
  usuarioId: string;
  sucursalId?: number | null;
  historial?: MensajeHistorial[];
}

export interface RespuestaAsistenteOutput {
  respuesta: string;
  toolsEjecutadas: string[];
  resultados?: ResultadoToolChatDTO[];
  confirmacionPendiente?: ConfirmacionPendienteToolDTO;
}

/**
 * Puerto para el servicio de inteligencia artificial y orquestación MCP.
 * Desacopla el Core de la implementación concreta (Gemini, OpenAI, Claude).
 */
export interface IAsistenteService {
  procesarMensaje(input: PeticionAsistenteInput): Promise<Result<RespuestaAsistenteOutput, DomainError>>;
}
