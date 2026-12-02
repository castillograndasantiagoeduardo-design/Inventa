# Feature `asistente` — Asistente IA & Consultas Rápidas MCP

Módulo frontend del Asistente IA de Inventa (`/dashboard/asistente`).

## Estructura

- `api/asistente.service.ts` — Cliente HTTP tipado (`apiClient`) hacia `POST /asistente/chat`, `POST /asistente/consulta-rapida` y `POST /asistente/confirmar`.
- `data/chips.config.ts` — Catálogo declarativo de consultas rápidas por categoría (*Ventas*, *Inventario*, *Personal*, *Activos*, *Turnos*, *Comparativos*).
- `hooks/useAsistenteChat.ts` — Estado de conversación, validación con `@inventa/contracts`, consultas rápidas, desambiguación y confirmación modal.
- `components/` — Panel de chat, barra de chips con selectores mínimos, `Modal` de confirmación y renderizadores por `data.tipo` (`tabla`, `metricas`, `ranking`, `comparacion`, `lista`).
