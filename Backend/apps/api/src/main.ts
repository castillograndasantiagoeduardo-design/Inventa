/**
 * main.ts — Punto de entrada de la API REST de Inventa.
 */
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { createContainer } from '@inventa/composition';
import { createAutenticacionRoutes } from './routes/autenticacion.routes.ts';
import { createAdministracionRoutes } from './routes/administracion.routes.ts';
import { createFacturacionRoutes } from './routes/facturacion.routes.ts';
import { createInventarioRoutes } from './routes/inventario.routes.ts';
import { createAsistenteRoutes } from './routes/asistente.routes.ts';
import { createLogisticaRoutes } from './routes/logistica.routes.ts';
import { createSwaggerRoutes } from './docs/swagger.routes.ts';
import { empresaMiddleware } from './middlewares/empresa.middleware.ts';
import { createSuscripcionesRoutes } from './routes/suscripciones.routes.ts';

const app = new Hono();
const container = createContainer();

// Orígenes permitidos para CORS leídos de CORS_ORIGENES (separados por coma)
const corsOrigenesRaw = Deno.env.get('CORS_ORIGENES') || 'http://localhost:3000';
const origenesPermitidos = corsOrigenesRaw
  .split(',')
  .map((o) => o.trim())
  .filter((o) => o.length > 0);

// CORS habilitado con credentials solo para los orígenes en la lista permitida (RF-SA-D3)
app.use(
  '*',
  cors({
    origin: (origin) => {
      if (origin && origenesPermitidos.includes(origin)) {
        return origin;
      }
      return null;
    },
    credentials: true,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  }),
);

// Health check (Render, Docker): se registra antes del middleware multiempresa para que
// responda sin resolver empresa ni tocar la base de datos.
app.get('/health', (c) => c.text('Inventa API - OK'));

// Multiempresa: cada petición corre en el contexto de su empresa (una base de datos por empresa).
app.use('*', empresaMiddleware(container));

// Registro de módulos
const authRoutes = createAutenticacionRoutes(container);
app.route('/auth', authRoutes);
app.route('/', authRoutes); // Alias directos para /forgot-password, /verify-code, /reset-password

const adminRoutes = createAdministracionRoutes(container);
app.route('/administracion', adminRoutes);

const facturacionRoutes = createFacturacionRoutes(container);
app.route('/ventas', facturacionRoutes);

const inventarioRoutes = createInventarioRoutes(container);
app.route('/inventario', inventarioRoutes);

const asistenteRoutes = createAsistenteRoutes(container);
app.route('/asistente', asistenteRoutes);
// Planes y cuentas de la web (base central)
app.route('/', createSuscripcionesRoutes(container));

const logisticaRoutes = createLogisticaRoutes(container);
app.route('/logistica', logisticaRoutes);

// Documentación interactiva Swagger UI y especificación OpenAPI
const swaggerRoutes = createSwaggerRoutes();
app.route('/', swaggerRoutes);

// Puerto y host configurables (Render inyecta PORT); en local sigue siendo localhost:8017.
const port = Number(Deno.env.get('PORT') || 8017);
const hostname = Deno.env.get('HOST') || '0.0.0.0';

console.log(`🚀 Inventa API escuchando en http://${hostname}:${port}`);
console.log(`📖 Swagger UI disponible en http://localhost:${port}/swagger`);
Deno.serve({ port, hostname }, app.fetch);
