<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Directrices de Desarrollo y Estándares Frontend Inventa

## Módulo Vendedor B2B (`src/features/vendedor-b2b`)

El módulo del Vendedor B2B (`/vendedor-b2b`) se rige bajo el estándar visual de **Glassmorphism Ejecutivo** (Zafiro: Negro `#070d1a`, Azul `#3b6cf2` y Blanco `#f1f5f9`), consistente con `/admin-sucursal`:

### Componentes Transversales Reutilizados
- Reexportados desde `@/components/`:
  - `Tarjeta`: Tarjeta de cristal `.vidrio` con elevación hover.
  - `Insignia`: Badges semánticos de estado (success, warning, danger, info, neutral, brand) con ring y puntos.
  - `FondoAmbiental`: Capa de orbes de luz ambiental difusa, retícula `.trama-malla` y textura de ruido.
  - `SelectorPaleta`: Panel flotante `.vidrio-popover` para personalización de paleta y fondo.

### Componentes del Módulo (`src/features/vendedor-b2b/components/`)
- `VendedorB2BLayout.tsx`: Contenedor maestro con fondo ambiental, sidebar flotante sticky, header y área de contenido responsiva.
- `VendedorB2BSidebar.tsx`: Barra lateral con soporte para colapso en dock (`w-20` / `w-64`), drawer móvil y navegación configurada en `vendedor-b2b.navigation.config.ts`.
- `VendedorB2BHeader.tsx`: Barra superior flotante `.vidrio-fuerte` con selector de paletas, alternador oscuro/claro y cápsula de perfil.
- `CatalogoMultiBodega.tsx`: Catálogo en cuadrícula responsive, filtros en `superficie-control`, badges de stock e insignias semánticas.
- `CotizacionPanel.tsx`: Panel de cotización con selector de cliente corporativo, insignias de estado de crédito y desglose de totales en `tabular-nums`.
- `ModalVidrio.tsx`: Diálogo modal accesible renderizado en Portal con superficie `.vidrio-popover`, tecla Escape y bloqueo de scroll.
- Modales del módulo: `MisCotizacionesB2BModal`, `HistorialVentasB2BModal`, `ComprobanteB2BModal` y `NuevoClienteB2BModal`.

### Vendedor B2B — Mis empresas, Underwriting, Facturación DIAN/RADIAN y Cartera Colombia
- **Rutas:** `/vendedor-b2b` (Terminal y motor tributario RUT), `/vendedor-b2b/cotizaciones` (seguimiento de avales y emisión FE DIAN), `/vendedor-b2b/historial` (facturas electrónicas y eventos RADIAN), `/vendedor-b2b/empresas` (listado, KPIs, edades de cartera, mora y simulador de tiempo) y `/vendedor-b2b/empresas/[id]` (detalle integral).
- **Organización de componentes en `src/features/vendedor-b2b/components/`:**
  - `layout/`: `VendedorB2BLayout`, `VendedorB2BSidebar`, `VendedorB2BHeader`, `vendedor-b2b.navigation.config`.
  - `terminal/`: `CatalogoMultiBodega` (IVA `0/5/19%`), `CotizacionPanel` (desglose RUT + bloqueo día +1), `NuevoClienteB2BModal` (validador NIT Módulo 11 DIAN), `ComprobanteB2BModal`.
  - `riesgo/`: `UnderwritingSolicitudModal` (Habeas Data, Mock Central de Riesgo, matriz `40/25/25/10`, Knock-out y Pagaré Electrónico OTP).
  - `dian/`: `RepresentacionGraficaDianModal` (CUFE SHA-384 de 96 hex, QR SVG y consola RADIAN `030/032/033/034` Título Valor).
  - `demo/`: `SimuladorTiempoB2BPanel` (`+35d` mora, `+5d` RADIAN `034`, Aviso Previo Ley 2157 de 20 días) y `EdadesCarteraBar`.
  - `empresas/`, `cotizaciones/`, `historial/`, `shared/`: vistas y modales de gestión de cartera.
- **Separación de funciones en `/admin-sucursal/clientes`:** `AvisosPagoTab.tsx` y `AbonoCreditoDirectoModal.tsx` (incluye cruce de `ReteFuente`, `ReteIVA` y `ReteICA` practicadas por el adquirente).

## Módulo Admin de Sucursal — Transferencias de Mercancía (`src/features/admin-sucursal`)
- **Ruta:** `/admin-sucursal/transferencias` (acceso desde el ítem **Transferencias** en la categoría `OPERACIONES` del `BranchSidebar`, protegido por `inventario:registrar-movimiento`).
- **Servicio y hooks:** `BranchInventoryService.listarDestinosTransferencia` (`GET /inventario/transferencias/destinos?sucursalOrigenId=N`), `BranchInventoryService.transferirMercancia` (`POST /inventario/transferencias`), `BranchInventoryService.listarMovimientosTransferencia` (`GET /inventario/transferencias`), junto con los hooks `useTransferenciaMercancia` y `useMovimientosTransferencia`.
- **Componentes en `src/features/admin-sucursal/components/transfers/`:**
  - `TransferForm.tsx`: sucursal origen de solo lectura, selector de sucursal destino activa, buscador/selector de productos activos con stock > 0, validación cliente de cantidad entera positiva y motivo opcional (máx. 255 caracteres), más vista previa del saldo resultante en origen.
  - `TransferResultCard.tsx`: tarjeta de confirmación con `stockRestanteOrigen`, `stockResultanteDestino` y enlace directo a `/admin-sucursal/inventario/movimientos?productoId=<id>`.
  - `TransferMovementsSection.tsx`: apartado dedicado de control histórico de transferencias con filtros rápidos (`Todos` | `Enviados` | `Recibidos`), rango de fechas (`Todo`, `Hoy`, `7 días`, `30 días`), búsqueda por producto/SKU, paginación y refresco automático al confirmar una transferencia.

### Reglas de Diseño Obligatorias
- Cero colores hexadecimales sueltos: usar siempre tokens de Tailwind (`bg-bg`, `text-text`, `text-text-muted`, `border-border`, etc.).
- Tipografía: títulos en `font-titulos`, cuerpo en `font-sans`, códigos/SKU/consecutivos en `font-mono`. Pesos limitados a `font-normal`, `font-medium` y `font-semibold` (prohibido `font-bold`).
- Cifras monetarias y cantidades formateadas en `es-CO` con `tabular-nums`.
- Sin scroll horizontal en resoluciones de 1280px y 1440px.

