import { Hono } from 'hono';
import { AppContainer } from '@inventa/composition';
import { PERMISSIONS } from '@inventa/contracts';
import { authMiddleware } from '../middlewares/auth.middleware.ts';
import {
  confirmarOperacionAsistenteController,
  conversarConAsistenteController,
  ejecutarConsultaRapidaAsistenteController,
} from '../controllers/asistente/asistente.controller.ts';

export function createAsistenteRoutes(container: AppContainer): Hono {
  const api = new Hono();

  // POST /asistente/chat — Consulta conversacional con el Asistente IA (RF-SA-i1)
  api.post(
    '/chat',
    authMiddleware(container, PERMISSIONS.MCP_CONSULTAR),
    conversarConAsistenteController(container),
  );

  // POST /asistente/consulta-rapida — Ejecución directa de chips de lectura sin pasar por el LLM
  api.post(
    '/consulta-rapida',
    authMiddleware(container, PERMISSIONS.MCP_CONSULTAR),
    ejecutarConsultaRapidaAsistenteController(container),
  );

  // POST /asistente/confirmar — Ejecución explícita de una herramienta MCP que requiere confirmación
  api.post(
    '/confirmar',
    authMiddleware(container, PERMISSIONS.MCP_EJECUTAR_HERRAMIENTAS),
    confirmarOperacionAsistenteController(container),
  );

  return api;
}
