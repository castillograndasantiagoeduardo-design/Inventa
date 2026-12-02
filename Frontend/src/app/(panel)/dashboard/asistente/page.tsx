'use client';

/**
 * /dashboard/asistente — Asistente IA conversacional conectado al servidor MCP (Super Admin).
 */

import { PERMISSIONS } from '@inventa/contracts';
import { RequierePermiso } from '@/components/panel/RequierePermiso';
import { AsistenteView } from '@/features/asistente';

export default function AsistenteDashboardPage() {
  return (
    <RequierePermiso permiso={PERMISSIONS.MCP_CONSULTAR}>
      <AsistenteView />
    </RequierePermiso>
  );
}
