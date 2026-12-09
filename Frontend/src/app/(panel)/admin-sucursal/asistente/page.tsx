'use client';

/**
 * /admin-sucursal/asistente — Asistente IA acotado a la sucursal del administrador.
 *
 * Reutiliza íntegramente `AsistenteView` en `modoSucursalUnica`:
 * - Oculta los chips globales (sucursales activas, ranking entre sedes y comparación).
 * - El servidor MCP fuerza siempre el alcance a la sucursal asignada en el JWT.
 */

import { PERMISSIONS } from '@inventa/contracts';
import { RequierePermiso } from '@/components/panel/RequierePermiso';
import { AsistenteView } from '@/features/asistente';

export default function AdminSucursalAsistentePage() {
  return (
    <RequierePermiso permiso={PERMISSIONS.MCP_CONSULTAR}>
      <AsistenteView
        modoSucursalUnica
        subtitulo="Consultas operativas y análisis en tiempo real acotados a tu sucursal"
      />
    </RequierePermiso>
  );
}
