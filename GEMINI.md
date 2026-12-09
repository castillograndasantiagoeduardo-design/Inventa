# GEMINI.md — Guía de Contexto y Reglas de Desarrollo para Inventa

> **Archivo de Contexto Maestro y Reglas de Proyecto**  
> Este documento centraliza la arquitectura, el mapa de contexto documental y las restricciones obligatorias que todo asistente de IA (y desarrollador) debe seguir al trabajar en este repositorio.

---

## 1. Visión General y Stack Tecnológico

**Inventa** es un sistema ERP / Punto de Venta (POS) multi-sucursal para cadenas comerciales (venta mostrador B2C y venta corporativa B2B a crédito o contado), inventario multi-almacén y activos fijos.

* **Backend:** [Deno 2.x](https://deno.land/) con TypeScript estricto.
* **API Framework:** [Hono](https://hono.dev/) (ultraligero, estándar Web Request/Response).
* **Base de Datos & ORM:** MySQL 8.0 (InnoDB) con [Drizzle ORM](https://orm.drizzle.team/) + `mysql2/promise`.
* **Frontend:** [Next.js 16](https://nextjs.org/) (React, App Router, TypeScript).
* **Contratos y Validación:** [Zod](https://zod.dev/) centralizado en `@inventa/contracts`.
* **Protocolo IA:** Servidor MCP (Model Context Protocol) para ejecución de herramientas de agentes.

---

## 2. Mapa Maestro de Contexto y Documentación

Antes de implementar o modificar código en cualquier módulo, consulta los documentos de referencia correspondientes:

### 🏛️ Arquitectura y Reglas Fundamentales
* **[Docs/context/arquitectura-inventa.md](Docs/context/arquitectura-inventa.md):** Documento técnico integral de arquitectura (Clean Architecture, DDD, dependencias entre paquetes, triggers de base de datos).
* **[Docs/context/multiempresa-y-planes.md](Docs/context/multiempresa-y-planes.md):** Multiempresa (base central + una base por empresa), cuentas, planes, pagos y marca/logo corporativo (`GET/PUT /cuentas/logo`, `GET /empresa/marca`, `GET/PUT /empresa/logo`).
* **[Docs/adr/0001-architecture-rules.md](Docs/adr/0001-architecture-rules.md):** Matriz estricta de dependencias entre paquetes del monorepo.
* **[Docs/adr/0002-auditoria.md](Docs/adr/0002-auditoria.md):** Especificación del sistema unificado de auditoría transversal `IAuditor`.
* **[Docs/context/proyecto-inventa.md](Docs/context/proyecto-inventa.md):** Especificación funcional y de requisitos completa del sistema.

### 📦 Módulos de Negocio (`Docs/modulos/`)
* **[Autenticación](Docs/modulos/autenticacion.md):** Login, JWT, Refresh Token, RBAC, 2FA/TOTP y política de bloqueo.
* **[Administración](Docs/modulos/administracion.md):** Sucursales (Sede Principal id=1), áreas, empleados, salarios, alertas y dashboard.
* **[Inventario](Docs/modulos/inventario.md):** Categorías, proveedores, catálogo de productos, stock sucursal, kardex append-only e importación masiva CSV.
* **[Facturación](Docs/modulos/facturacion.md):** Clientes B2C/B2B, turnos de caja (1 turno por usuario), ventas de mostrador y B2B.
* **[Logística](Docs/modulos/logistica.md):** Activos fijos, asignaciones y mantenimientos preventivos/correctivos.
* **[Auditoría](Docs/modulos/auditoria.md):** Registro de eventos inmutables, catálogo de acciones y sanitización.
* **[MCP Server](Docs/modulos/mcp.md):** Exposición de casos de uso para agentes inteligentes.

### 🔌 Infraestructura y Fontanería (`Docs/infraestructura/`)
* **[Shared Kernel](Docs/infraestructura/shared-kernel.md):** Monada `Result<T,E>`, `DomainError`, entidades y value objects.
* **[Base de Datos](Docs/infraestructura/base-de-datos.md):** Pool de conexiones MySQL2, esquemas Drizzle, repositorios y transacciones.
* **[Platform](Docs/infraestructura/platform.md):** Argon2id, JWT HS256 y configuración de entorno.
* **[Composition Root](Docs/infraestructura/composition.md):** Inyección de dependencias pura en `createContainer`.
* **[API REST](Docs/infraestructura/api.md):** Middlewares Hono, `safeHandler`, `presentResult` y códigos HTTP.
* **[Contratos Zod](Docs/infraestructura/contratos.md):** Esquemas de validación y DTOs en `@inventa/contracts`.

### 🗄️ Esquemas de Base de Datos
* **[Docs/database/INVENTA_FULL_BD.sql](Docs/database/INVENTA_FULL_BD.sql):** Script DDL integral de MySQL 8 con todas las tablas, claves foráneas y triggers.

### 🧪 Pruebas Funcionales (.http)
En el directorio [Http/](Http/) se encuentran escenarios listos para ejecutar con REST Client:
* `13-facturacion.http`: Flujo completo de turno de caja, stock, facturación mostrador y B2B.
* `32-mis-empresas-b2b.http`: Cartera corporativa B2B ("Mis empresas"), "Soltar crédito", mora, avisos de pago y abonos.
* `24-importacion-masiva-productos.http`: Pruebas de importación masiva por CSV.
* `04-auditoria.http`, `07-usuario-sucursales.http`, `01-autenticacion.http`, etc.

---

## 3. Reglas Obligatorias de Arquitectura (No Negociables)

Cualquier cambio de código debe respetar estrictamente estas directrices:

### Regla 1: Inviolabilidad de `core`
* `packages/core` contiene **exclusivamente lógica de negocio y definiciones de puertos**.
* **PROHIBIDO** importar Drizzle, librerías SQL, Hono, JWT, bcrypt, Argon2 o APIs de infraestructura en `core/`.
* Los casos de uso dependen de interfaces (`IProductoRepository`, `IAuditor`, etc.), nunca de implementaciones concretas.

### Regla 2: Manejo de Errores con `Result<T, DomainError>`
* Las reglas de negocio que fallen (ej. saldo insuficiente, SKU duplicado, cliente bloqueado) **NUNCA deben lanzar excepciones (`throw`)**.
* Deben retornar `Result.err(new DomainError('CODIGO_ERROR', 'Mensaje descriptivo'))`.
* Las excepciones quedan reservadas para fallos catastróficos inesperados de infraestructura (ej. corte de red con la base de datos).

### Regla 3: Composition Root (`packages/composition`)
* Ningún controlador HTTP (`apps/api`) ni Tool MCP (`apps/mcp-server`) debe instanciar repositorios ni configurar la base de datos.
* Toda dependencia se ensambla en `packages/composition/src/container.ts` (`createContainer`).
* Los controladores solo invocan casos de uso ya provistos por `AppContainer`.

### Regla 4: Validación en Frontera con Zod (`Shared/contracts`)
* Toda petición externa (HTTP body, query params, headers o MCP params) debe validarse estrictamente con un esquema Zod de `@inventa/contracts`.
* Si la validación falla, se retorna `400 Bad Request` antes de invocar cualquier caso de uso.

### Regla 5: Auditoría Obligatoria (`IAuditor`)
* Todo caso de uso que cree, modifique o inactive registros debe inyectar `IAuditor` y registrar el evento.
* Estructura de auditoría: `{ antes: {...}, despues: {...} }`, registrando solo campos modificados.
* **NUNCA auditar contraseñas, hashes, tokens JWT ni secretos TOTP** (deben ser purgados con `sanitizarDetalles`).

### Regla 6: Triggers y Reglas de Integridad en BD
* El Kardex (`movimientos_inventario`) y los logs de auditoría (`logs_auditoria`) son **append-only**. Tienen triggers que impiden `UPDATE` y `DELETE`.
* No intentar "borrar" o "modificar" movimientos de inventario: siempre se inserta un `ajuste_entrada` o `ajuste_salida`.
* La Sede Principal tiene `id_sucursal: 1` y está reservada para el sistema.

### Regla 7: Mantenimiento Continuo de Contexto (`CLAUDE.md`)
* Al implementar cualquier nuevo módulo, endpoint, migración de BD, variable de entorno, comando en `deno.json`/`package.json` o pantalla en el frontend, **es OBLIGATORIO actualizar `CLAUDE.md`** para mantenerlo siempre sincronizado con el estado real del proyecto antes de finalizar la tarea.

---

## 4. Tareas y Comandos del Proyecto

Todos los comandos se ejecutan desde el directorio [Backend/](Backend/):

```bash
# Iniciar API REST en desarrollo (puerto 8017 por defecto)
deno task dev-api

# Iniciar servidor MCP para agentes inteligentes
deno task dev-mcp

# Ejecutar suite de pruebas unitarias (core/tests)
deno task test

# Verificar tipos de TypeScript
deno task check

# Ejecutar linter del proyecto
deno task lint

# Sembrar super-admin y datos iniciales en desarrollo
deno task seed:dev

# Limpiar datos de negocio conservando al super-admin y permisos
deno task seed:clean
```

---

## 5. Cartera Corporativa B2B, Facturación Electrónica DIAN/RADIAN y Riesgo Colombia

- **Migraciones aditivas (`Docs/database/cambios/`):** `010-creditos-b2b.sql` a `012-avisos-pago-credito-b2b.sql`, más `013-perfil-tributario-y-tarifas-iva.sql`, `014-underwriting-habeas-data-y-pagares.sql`, `015-facturacion-electronica-dian-radian.sql`, `016-cartera-mora-usura-ley2157.sql` y `017-correcciones-b2b-fiscal-radian-underwriting.sql` (todas registradas en `aprovisionador.ts`).
- **Permisos:** `facturacion:avisar-pago-credito` (`vendedor-b2b`, `super-admin`) y `facturacion:registrar-abono-credito` (`admin-sucursal`, `super-admin`).
- **Adaptadores Sandbox (`packages/platform`):** `MockCentralRiesgoAdapter` (NITs semilla `900111111-0`, `900222222-6`, `900333333-1`, con DV real), `MockPagareElectronicoAdapter` (OTP `123456` + firma SHA-256) y `MockDianService` (CUFE/CUDE real en SHA-384 + QR + reglas DIAN `00`/`FAU04`/`FAJ43`).
- **Endpoints (`/ventas`):** `POST /clientes/validar-nit`, `POST /clientes/:id/underwriting`, `POST /solicitudes-credito/:id/firmar-pagare`, `GET /facturas/:id/dian`, `POST /facturas/:id/dian/emitir`, `POST /facturas/:id/radian/eventos`, `GET /empresas-b2b`, `GET /empresas-b2b/:id`, `GET /cartera-b2b`, `GET /mora-b2b`, `POST /clientes/:id/solicitar-credito`, `POST /creditos-b2b/:id/avisar-pago`, `POST /creditos-b2b/:id/aviso-ley2157`, `POST /creditos-b2b/:id/simular-tiempo`, `GET /avisos-pago`, `PUT /avisos-pago/:id/resolver`, `POST /creditos-b2b/:id/abonos`.
- **Pantallas Frontend:** `/vendedor-b2b`, `/vendedor-b2b/cotizaciones`, `/vendedor-b2b/historial`, `/vendedor-b2b/empresas`, `/vendedor-b2b/empresas/[id]`, y bandeja/abono con cruce de retenciones en `/admin-sucursal/clientes`.

---

## 6. Terminal Punto de Venta Unificada (`/pos`, `Frontend/src/features/facturacion`)

- **Sistema de diseño homologado con el panel principal:** Toda la ruta `/pos` (`rolId: 3`) utiliza exclusivamente tokens del sistema (`vidrio-fuerte`, `vidrio`, `superficie-control`, `panel-input`, `btn-3d btn-3d-panel`, `btn-3d btn-3d-neutro`, `text-text`, `text-text-muted`, `border-border`, `brand-*`), respondiendo en vivo al `SelectorPaleta` (8 paletas + slider de transparencia), al modo Claro/Oscuro y a la marca corporativa (`AvatarMarca`, `MarcaDeAgua`). Cero amarillo/dorado/navy hardcodeado (con la única excepción documentada del comprobante térmico `#pos-ticket-print` de 80 mm en `PosTicketModal`).
- **Utilidades y hooks alineados:** `lib/pos.constants.ts`, `lib/pos.format.ts` (`formatoCOP`), `lib/pos.errors.ts` (`extraerMensajeError`), `usePosTurno`, `usePosClientes`, `usePosCobro` y `usePosVenta` con inyección de `IPosService = posService`, `useCallback`, `limpiarError()` y prevención de respuestas obsoletas.
- **Primitivas UI POS:** `PosModalShell`, `PosDrawerShell`, `PosCampo` y `PosEstadoVacio`.
- **Regla de Negocio Clientes en Cajero (`B2C` Mostrador vs. `B2B` Corporativo):** El cajero en `/pos` (`rolId: 3`) registra exclusivamente clientes de mostrador (`tipoCliente: 'B2C'`, con `CC` o `NIT` para factura de contado, sin contaminar la cartera corporativa `B2B`). El permiso `facturacion:vender-b2b` y la creación de empresas `B2B` están reservados a `vendedor-b2b`, `admin-sucursal` y `super-admin` (blindado en `RegistrarClienteUseCase` con `ROL_NO_AUTORIZADO_CREAR_CLIENTE_B2B` → `403 Forbidden`).

