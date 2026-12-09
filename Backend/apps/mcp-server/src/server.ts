import http from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js';
import type { AppContainer } from '@inventa/composition';
import {
  McpSessionContext,
  SessionManager,
  validarSesionJwtMcp,
} from './session/index.ts';
import { extraerTokenDeRequest } from './session/jwt-session.ts';
import { registrarCatalogoEnMcpServer } from './catalog/index.ts';
import { inicializarCatalogoTools } from './tools/index.ts';
import {
  MAX_BODY_BYTES_MCP_POR_DEFECTO,
  manejarGetTools,
  manejarPostExecute,
} from './routes/rest-tools.routes.ts';

export const CORS_ORIGENES_POR_DEFECTO = [
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

export interface McpServerConfig {
  port: number;
  host: string;
  corsOrigenes?: string;
  maxBodyBytes?: number;
  sseTtlMs?: number;
}

/**
 * Aplica cabeceras CORS estrictas mediante una lista explícita de orígenes permitidos.
 * Nunca combina `Access-Control-Allow-Origin: *` con `Access-Control-Allow-Credentials: true`.
 */
function aplicarCors(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  config: McpServerConfig,
): boolean {
  const origin = req.headers['origin'];
  const origenesPermitidos = config.corsOrigenes
    ? config.corsOrigenes.split(',').map((o) => o.trim()).filter(Boolean)
    : CORS_ORIGENES_POR_DEFECTO;

  if (origin) {
    if (origenesPermitidos.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
    } else if (req.method === 'OPTIONS') {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'ORIGEN_NO_PERMITIDO', message: 'Origen CORS no autorizado.' }));
      return true;
    }
  }

  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return true;
  }

  return false;
}

/**
 * Crea una instancia dedicada de McpServer para la sesión del usuario.
 * Garantiza aislamiento y permite registrar únicamente las Tools autorizadas
 * para su rol y permisos (RF-SA-I1).
 */
export function crearMcpServerParaSesion(
  container: AppContainer,
  sessionContext: McpSessionContext,
): McpServer {
  const server = new McpServer({
    name: 'inventa-mcp-server',
    version: '1.0.0',
  });

  registrarCatalogoEnMcpServer(server, container, sessionContext);

  return server;
}

/**
 * Crea e inicializa el servidor HTTP con soporte para Server-Sent Events (SSE),
 * JSON-RPC del estándar MCP (RF-SA-I2) y endpoints REST (/tools, /execute).
 */
export function createMcpHttpServer(
  container: AppContainer,
  config: McpServerConfig,
): http.Server {
  inicializarCatalogoTools();

  const sessionManager = new SessionManager(config.sseTtlMs);
  const maxBodyBytes = config.maxBodyBytes ?? MAX_BODY_BYTES_MCP_POR_DEFECTO;

  const manejarPeticion = async (req: http.IncomingMessage, res: http.ServerResponse) => {
    if (aplicarCors(req, res, config)) {
      return;
    }

    const host = req.headers['host'] || `localhost:${config.port}`;
    const url = new URL(req.url || '/', `http://${host}`);

    if (url.pathname === '/health' && req.method === 'GET') {
      sessionManager.purgarExpiradas();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          status: 'ok',
          servidor: 'inventa-mcp-server',
          sesionesActivas: sessionManager.cantidadSesionesActivas,
          fecha: new Date().toISOString(),
        }),
      );
      return;
    }

    if (url.pathname === '/sse' && req.method === 'GET') {
      try {
        const sesionResult = await validarSesionJwtMcp(req, '', container);

        if (sesionResult.isFailure) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              error: sesionResult.error.code,
              message: sesionResult.error.message,
            }),
          );
          return;
        }

        const sessionContext = sesionResult.value;
        const transport = new SSEServerTransport('/message', res);
        sessionContext.sessionId = transport.sessionId;

        sessionManager.registrar(transport.sessionId, sessionContext, transport);

        res.on('close', () => {
          sessionManager.remover(transport.sessionId);
        });

        const mcpInstance = crearMcpServerParaSesion(container, sessionContext);
        await mcpInstance.connect(transport);
      } catch (error) {
        console.error('[MCP-SSE-ERROR] Error al inicializar conexión SSE:', error);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'ERROR_CONEXION_SSE', message: 'No se pudo iniciar el canal SSE.' }));
        }
      }
      return;
    }

    if (url.pathname === '/message' && req.method === 'POST') {
      const sessionId = url.searchParams.get('sessionId');

      if (!sessionId) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: 'SESSION_ID_REQUERIDO',
            message: "Debe incluir el parámetro 'sessionId' en la URL.",
          }),
        );
        return;
      }

      const sesionActiva = sessionManager.obtener(sessionId);

      if (!sesionActiva) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: 'SESION_NO_ENCONTRADA',
            message: 'No existe una sesión SSE activa para el ID provisto o ha expirado.',
          }),
        );
        return;
      }

      try {
        await sesionActiva.transport.handlePostMessage(req, res);
      } catch (error) {
        console.error('[MCP-POST-ERROR] Error al procesar mensaje POST:', error);
        if (!res.headersSent) {
          res.writeHead(500, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'ERROR_MENSAJE_MCP', message: 'Fallo al procesar mensaje RPC.' }));
        }
      }
      return;
    }

    if (url.pathname === '/tools' && req.method === 'GET') {
      await manejarGetTools(req, res, container);
      return;
    }

    if (url.pathname === '/execute' && req.method === 'POST') {
      await manejarPostExecute(req, res, container, maxBodyBytes);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        error: 'RUTA_NO_ENCONTRADA',
        message: 'La ruta solicitada no existe en el servidor MCP de Inventa.',
      }),
    );
  };

  const server = http.createServer(async (req, res) => {
    const mt = container.multiempresa;
    if (!mt) return manejarPeticion(req, res);
    const token = extraerTokenDeRequest(req);
    const contexto = (token ? await mt.empresaDesdeToken(token) : null) ?? mt.contextoPorDefecto();
    await mt.ejecutarConEmpresa(contexto, () => manejarPeticion(req, res));
  });

  return server;
}
