import type {
  ChatMensajeDTO,
  ChatRespuestaDTO,
  ConfirmarToolMcpDTO,
  ConsultaRapidaMcpDTO,
  EjecucionDirectaToolRespuestaDTO,
} from '@inventa/contracts';
import { apiClient, type IHttpClient } from '@/lib/api';

export interface IAsistenteApiService {
  enviarMensaje(payload: ChatMensajeDTO): Promise<ChatRespuestaDTO>;
  ejecutarConsultaRapida(payload: ConsultaRapidaMcpDTO): Promise<EjecucionDirectaToolRespuestaDTO>;
  confirmarOperacion(payload: ConfirmarToolMcpDTO): Promise<EjecucionDirectaToolRespuestaDTO>;
}

/**
 * Servicio HTTP para interactuar con los endpoints del Asistente IA y MCP en `apps/api`.
 * Reutiliza el cliente centralizado `apiClient` (cookies HttpOnly + silent refresh).
 */
export class AsistenteApiService implements IAsistenteApiService {
  constructor(private readonly http: IHttpClient = apiClient) {}

  public enviarMensaje(payload: ChatMensajeDTO): Promise<ChatRespuestaDTO> {
    return this.http.post<ChatRespuestaDTO>('/asistente/chat', payload);
  }

  public ejecutarConsultaRapida(
    payload: ConsultaRapidaMcpDTO,
  ): Promise<EjecucionDirectaToolRespuestaDTO> {
    return this.http.post<EjecucionDirectaToolRespuestaDTO>('/asistente/consulta-rapida', payload);
  }

  public confirmarOperacion(
    payload: ConfirmarToolMcpDTO,
  ): Promise<EjecucionDirectaToolRespuestaDTO> {
    return this.http.post<EjecucionDirectaToolRespuestaDTO>('/asistente/confirmar', payload);
  }
}

export const asistenteService = new AsistenteApiService();
