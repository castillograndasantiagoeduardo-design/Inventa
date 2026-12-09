import type {
  ConfirmacionPendienteToolDTO,
  ResultadoToolChatDTO,
} from '@inventa/contracts';

export type RolMensajeAsistente = 'user' | 'assistant';

export interface MensajeAsistenteItem {
  id: string;
  rol: RolMensajeAsistente;
  texto: string;
  fecha: string;
  toolsEjecutadas?: string[];
  resultados?: ResultadoToolChatDTO[];
  confirmacionPendiente?: ConfirmacionPendienteToolDTO;
  esConsultaDirecta?: boolean;
  error?: string;
}
